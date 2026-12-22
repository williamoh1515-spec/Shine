import type { KneeConfig } from '../config/knee.config'
import type { ProgressionModifier } from './checkIn'
import { addDays, weekStart } from './dates'
import type { Exercise, IsoDate, KneeCheck, MuscleGroup, Session } from './models'
import { bestEstimatedOneRepMax } from './oneRepMax'

// Knee pain scores → one signal that steers every exercise loading the knee, in any window.

/** green: progress as planned; amber: hold (repeat); red: step back. */
export type KneeLevel = 'green' | 'amber' | 'red'

export type KneeReason =
  | 'noData'
  | 'calm'
  | 'sessionModerate'
  | 'sessionHigh'
  | 'morningWorse'
  | 'notSettled'
  | 'rising'

export interface KneeStatus {
  level: KneeLevel
  reason: KneeReason
  /** Usual morning score, for the latest check (or today when there is none). */
  usual: number
  /** Ask for this morning's score. */
  due: boolean
  /** This morning's score, when given. */
  todayCheck?: KneeCheck
  /** This morning is worse than usual: ask whether it settled during the day. */
  askSettled: boolean
}

export interface DayScore {
  date: IsoDate
  score: number
}

const byDate = (a: { date: IsoDate }, b: { date: IsoDate }) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)

/** Worst knee score during sessions, per day, oldest first. */
export function sessionScores(sessions: Session[]): DayScore[] {
  const days = new Map<IsoDate, number>()
  for (const s of sessions) if (s.kneePain !== undefined) days.set(s.date, Math.max(days.get(s.date) ?? 0, s.kneePain))
  return [...days].map(([date, score]) => ({ date, score })).sort(byDate)
}

/** Usual morning score before `date`: the median of the recent ones. */
export function usualMorning(checks: KneeCheck[], date: IsoDate, config: KneeConfig): number {
  const from = addDays(date, -config.usualDays)
  const scores = checks.filter((c) => c.date >= from && c.date < date).map((c) => c.score).sort((a, b) => a - b)
  if (scores.length < config.usualMinScores) return scores[0] ?? 0
  const mid = Math.floor(scores.length / 2)
  return scores.length % 2 === 1 ? (scores[mid] ?? 0) : ((scores[mid - 1] ?? 0) + (scores[mid] ?? 0)) / 2
}

export function isWorseMorning(check: KneeCheck, checks: KneeCheck[], config: KneeConfig): boolean {
  return check.score >= usualMorning(checks, check.date, config) + config.worseBy
}

function isRising(scores: DayScore[], times: number): boolean {
  const last = scores.slice(-(times + 1))
  return last.length === times + 1 && last.every((s, i) => i === 0 || s.score > (last[i - 1]?.score ?? s.score))
}

function askToday(sessions: Session[], latestWorse: boolean, today: IsoDate, config: KneeConfig): boolean {
  if (latestWorse) return true
  const yesterday = addDays(today, -1)
  const twoDaysAgo = addDays(today, -2)
  return sessions.some(
    (s) =>
      s.date === yesterday ||
      (s.date === twoDaysAgo && s.setLogs.some((l) => (l.distanceM ?? 0) >= config.secondMorningRunM)),
  )
}

/**
 * The knee signal now. A session score counts until the next scored session, a morning score until
 * the next one (a bad morning keeps being asked about), so nothing clears just by waiting.
 */
export function kneeStatus(sessions: Session[], checks: KneeCheck[], today: IsoDate, config: KneeConfig): KneeStatus {
  const during = sessionScores(sessions.filter((s) => s.date <= today))
  const mornings = checks.filter((c) => c.date <= today).sort(byDate)
  const lastDuring = during.at(-1)
  const lastMorning = mornings.at(-1)
  const worse = lastMorning !== undefined && isWorseMorning(lastMorning, mornings, config)
  const todayCheck = lastMorning?.date === today ? lastMorning : undefined

  const decide = (): [KneeLevel, KneeReason] => {
    if (lastDuring !== undefined && lastDuring.score > config.amberMax) return ['red', 'sessionHigh']
    if (worse && lastMorning.settled === false) return ['red', 'notSettled']
    if (isRising(during, config.risingSessions)) return ['red', 'rising']
    if (worse) return ['amber', 'morningWorse']
    if (lastDuring !== undefined && lastDuring.score > config.greenMax) return ['amber', 'sessionModerate']
    return ['green', lastDuring === undefined && lastMorning === undefined ? 'noData' : 'calm']
  }
  const [level, reason] = decide()
  return {
    level,
    reason,
    usual: usualMorning(mornings, lastMorning?.date ?? today, config),
    due: todayCheck === undefined && askToday(sessions, worse, today, config),
    todayCheck,
    askSettled: todayCheck !== undefined && worse,
  }
}

const LEG_MUSCLES: readonly MuscleGroup[] = ['quads', 'hamstrings', 'glutes', 'calves', 'hipAbductors', 'hipAdductors', 'hipFlexors', 'tibialis']

/** Running, cycling and leg work react to the knee signal; upper-body and trunk work doesn't. */
export function loadsKnee(exercise: Exercise): boolean {
  if (exercise.progressionModel === 'running' || exercise.progressionModel === 'cycling') return true
  return exercise.region === 'lower' || (exercise.muscles ?? []).some((m) => LEG_MUSCLES.includes(m))
}

/** Adds the knee signal to what was reported in the window itself. */
export function withKnee(modifier: ProgressionModifier, level: KneeLevel | undefined, exercise: Exercise): ProgressionModifier {
  if (level === undefined || level === 'green' || !loadsKnee(exercise)) return modifier
  return level === 'red' ? { ...modifier, paused: true, kneeStepBack: true, forceProgress: false } : { ...modifier, hold: true, forceProgress: false }
}

/**
 * How the knee took one run: the scores of that day's session and of the mornings after it.
 * 'unscored' = no morning score in those days.
 */
export function kneeAfterRun(
  run: { date: IsoDate; kneePain?: number },
  checks: KneeCheck[],
  days: number,
  config: KneeConfig,
): 'fine' | 'reacted' | 'unscored' {
  if ((run.kneePain ?? 0) > config.greenMax) return 'reacted'
  const last = checks.filter((c) => c.date > run.date && c.date <= addDays(run.date, days)).sort(byDate).at(-1)
  if (last === undefined) return 'unscored'
  return isWorseMorning(last, checks, config) ? 'reacted' : 'fine'
}

export interface KneeTrendWeek {
  week: IsoDate
  /** Worst scores of the week. */
  during?: number
  morning?: number
  longRunKm?: number
  /** Best estimated 1RM of the leg exercise trained in most weeks. */
  legKg?: number
}

export interface KneeTrend {
  weeks: KneeTrendWeek[]
  legExerciseId?: string
}

/** Knee pain, long run and leg strength week by week, oldest first, ending this week. */
export function kneeTrend(
  sessions: Session[],
  checks: KneeCheck[],
  exercises: Record<string, Exercise>,
  today: IsoDate,
  config: KneeConfig,
): KneeTrend {
  const thisWeek = weekStart(today)
  const starts = Array.from({ length: config.trendWeeks }, (_, i) => addDays(thisWeek, -7 * (config.trendWeeks - 1 - i)))
  const max = (values: number[]) => (values.length > 0 ? Math.max(...values) : undefined)
  const inWeek = <T extends { date: IsoDate }>(list: T[], start: IsoDate) => list.filter((x) => x.date <= today && weekStart(x.date) === start)
  const best = (id: string, start: IsoDate) =>
    bestEstimatedOneRepMax(inWeek(sessions, start).flatMap((s) => s.setLogs.filter((l) => l.exerciseId === id)))

  const legIds = Object.values(exercises)
    .filter((e) => e.progressionModel === 'strength' && loadsKnee(e))
    .map((e) => ({ id: e.id, weeks: starts.filter((w) => best(e.id, w) !== undefined).length }))
    .filter((e) => e.weeks > 0)
    .sort((a, b) => b.weeks - a.weeks || (a.id < b.id ? -1 : 1))
  const legExerciseId = legIds[0]?.id

  return {
    legExerciseId,
    weeks: starts.map((week) => {
      const own = inWeek(sessions, week)
      const longest = max(own.flatMap((s) => (s.windowId === 'running' ? s.setLogs.flatMap((l) => l.distanceM ?? []) : [])))
      return {
        week,
        during: max(own.flatMap((s) => s.kneePain ?? [])),
        morning: max(inWeek(checks, week).map((c) => c.score)),
        longRunKm: longest === undefined ? undefined : longest / 1000,
        legKg: legExerciseId === undefined ? undefined : best(legExerciseId, week),
      }
    }),
  }
}
