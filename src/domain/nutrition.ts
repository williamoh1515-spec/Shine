import type { DayType, NutritionConfig } from '../config/nutrition.config'
import { diffDays } from './dates'
import type { Exercise, IsoDate, MealNote, Session } from './models'

// Daily protein and carbohydrate targets from body mass and the day's training, and the text
// shared with Claude to estimate what was eaten. Pure: dates are passed in.

export type { DayType } from '../config/nutrition.config'

const RANK: Record<DayType, number> = { rest: 0, strength: 1, easyRun: 2, longRun: 3, carbLoad: 4 }

export interface DayTypeInput {
  sessions: Session[]
  date: IsoDate
  /** Race day of the active training block, if any. */
  raceDate?: IsoDate
  /** Recent easy pace, to turn logged km into minutes. */
  paceSecPerKm?: number
  exercisesById: Record<string, Exercise>
  config: NutritionConfig
}

/** Minutes of one run or ride: logged time, else km × pace (runs only). */
function enduranceMinutes(log: Session['setLogs'][number], exercise: Exercise, paceSecPerKm: number): number {
  if (log.durationSec !== undefined) return log.durationSec / 60
  if (exercise.progressionModel === 'running' && log.distanceM !== undefined) return ((log.distanceM / 1000) * paceSecPerKm) / 60
  return 0
}

/** What kind of day it is, from the sessions logged that day (or the race calendar). */
export function guessDayType(input: DayTypeInput): DayType {
  const { sessions, date, raceDate, exercisesById, config } = input
  if (raceDate !== undefined) {
    const before = diffDays(raceDate, date)
    if (before >= 1 && before <= config.carbLoadDaysBeforeRace) return 'carbLoad'
  }
  const pace = input.paceSecPerKm ?? config.fallbackPaceSecPerKm
  let best: DayType = 'rest'
  const raise = (t: DayType) => {
    if (RANK[t] > RANK[best]) best = t
  }
  for (const s of sessions) {
    if (s.date !== date) continue
    let endurance = false
    for (const log of s.setLogs) {
      const exercise = exercisesById[log.exerciseId]
      if (exercise?.progressionModel !== 'running' && exercise?.progressionModel !== 'cycling') continue
      endurance = true
      raise(enduranceMinutes(log, exercise, pace) >= config.longRunMinutes ? 'longRun' : 'easyRun')
    }
    if (!endurance && s.setLogs.length > 0) raise('strength')
  }
  return best
}

export interface DailyTargets {
  dayType: DayType
  /** Grams a day; per kg when body mass is unknown (see perKg). */
  proteinG: [number, number]
  proteinPerMealG: [number, number]
  carbsG: [number, number]
  /** Carbs per hour during runs over the long-run threshold. */
  fuelDuringGPerHour?: [number, number]
  /** True when no body mass is known: the numbers are g/kg. */
  perKg: boolean
}

export function dailyTargets(bodyMassKg: number | undefined, dayType: DayType, config: NutritionConfig): DailyTargets {
  const perKg = bodyMassKg === undefined || bodyMassKg <= 0
  const round = (g: number) => (perKg ? Math.round(g * 10) / 10 : Math.round(g / config.roundToG) * config.roundToG)
  const scale = ([lo, hi]: [number, number]): [number, number] => (perKg ? [lo, hi] : [round(lo * bodyMassKg!), round(hi * bodyMassKg!)])
  const proteinG = scale(config.proteinGPerKg)
  const [fewest, most] = config.proteinMeals
  return {
    dayType,
    proteinG,
    proteinPerMealG: [round(proteinG[0] / most), round(proteinG[0] / fewest)],
    carbsG: scale(config.carbsGPerKg[dayType]),
    ...(dayType === 'longRun' || dayType === 'carbLoad' ? { fuelDuringGPerHour: config.fuelDuringGPerHour } : {}),
    perKg,
  }
}

export interface ShareDay {
  date: IsoDate
  targets: DailyTargets
  meals: MealNote[]
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const range = ([lo, hi]: [number, number], unit: string) => `${lo}–${hi} ${unit}`

/** Plain text to paste into Claude: the request, then each day's training, targets and meals. */
export function mealsShareText(
  days: ShareDay[],
  bodyMassKg: number | undefined,
  dayLabel: (t: DayType) => string,
  config: NutritionConfig,
): string {
  const unit = (t: DailyTargets) => (t.perKg ? 'g/kg' : 'g')
  const lines = [
    'Please estimate roughly (±20% is fine) the protein and carbohydrate in each meal below, give each day\'s total, ' +
      "compare it with that day's target, and suggest what to add or swap. I eat everything.",
    `Me: ${bodyMassKg !== undefined ? `${bodyMassKg} kg, ` : ''}strength training and running.`,
  ]
  for (const d of [...days].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const t = d.targets
    const weekday = WEEKDAYS[new Date(`${d.date}T00:00:00Z`).getUTCDay()]
    lines.push('', `${weekday} ${d.date} · ${dayLabel(t.dayType)}`)
    lines.push(
      `Target: protein ${range(t.proteinG, unit(t))} · carbs ${range(t.carbsG, unit(t))}` +
        (t.fuelDuringGPerHour ? ` (+ ${range(t.fuelDuringGPerHour, 'g/h')} during runs over ${config.longRunMinutes} min)` : ''),
    )
    const meals = [...d.meals].sort((a, b) => (a.time < b.time ? -1 : 1))
    if (meals.length === 0) lines.push('- (no meals noted)')
    for (const m of meals) lines.push(`- ${m.time} ${m.text}`)
  }
  return lines.join('\n')
}
