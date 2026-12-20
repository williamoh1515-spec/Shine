import { nutritionConfig } from '../../config/nutrition.config'
import { addDays } from '../../domain/dates'
import type { Exercise, IsoDate, MealNote, Session } from '../../domain/models'
import { dailyTargets, guessDayType, type DayType, type ShareDay } from '../../domain/nutrition'

/** Days shown and shared: today and the 6 before. */
export const NUTRITION_DAYS = 7

export interface NutritionView {
  bodyMassKg?: number
  /** Oldest first; the last one is today. Day types are guessed from what was logged. */
  days: ShareDay[]
}

export function nutritionView(input: {
  sessions: Session[]
  mealNotes: MealNote[]
  today: IsoDate
  exercisesById: Record<string, Exercise>
  bodyMassKg?: number
  raceDate?: IsoDate
  paceSecPerKm?: number
}): NutritionView {
  const { sessions, mealNotes, today, exercisesById, bodyMassKg, raceDate, paceSecPerKm } = input
  const days = Array.from({ length: NUTRITION_DAYS }, (_, i) => addDays(today, i - (NUTRITION_DAYS - 1))).map((date) => {
    const dayType: DayType = guessDayType({ sessions, date, raceDate, paceSecPerKm, exercisesById, config: nutritionConfig })
    return { date, targets: dailyTargets(bodyMassKg, dayType, nutritionConfig), meals: mealNotes.filter((m) => m.date === date) }
  })
  return { ...(bodyMassKg !== undefined ? { bodyMassKg } : {}), days }
}
