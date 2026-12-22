import { useMemo } from 'react'
import { getActiveBlock } from '../../data/repositories/block'
import { getActivePlan, getCatalog, getProfile } from '../../data/repositories/catalog'
import { listHabitChecks } from '../../data/repositories/habits'
import { listKneeChecks } from '../../data/repositories/knee'
import { recentMealNotes } from '../../data/repositories/meals'
import { listCheckIns, listGoals, listSessions } from '../../data/repositories/training'
import type { IsoDate } from '../../domain/models'
import { deriveAppState, type AppState } from '../state/derive'
import { NUTRITION_DAYS } from '../state/nutritionView'
import { useLiveQuery } from './useLiveQuery'

export function useAppState(today: IsoDate): AppState | undefined {
  const goals = useLiveQuery(() => listGoals())
  const sessions = useLiveQuery(() => listSessions())
  const checkIns = useLiveQuery(() => listCheckIns())
  const catalog = useLiveQuery(() => getCatalog())
  const profile = useLiveQuery(() => getProfile())
  // null = no active plan (undefined means still loading).
  const activePlan = useLiveQuery(() => getActivePlan())
  const habitChecks = useLiveQuery(() => listHabitChecks())
  const activeBlock = useLiveQuery(() => getActiveBlock())
  // Last 7 days of meal notes. The query re-runs on every change to the notes (e.g. the first note
  // of a new day), so the window follows `today` when it matters.
  const mealNotes = useLiveQuery(() => recentMealNotes(today, NUTRITION_DAYS))
  const kneeChecks = useLiveQuery(() => listKneeChecks())
  return useMemo(() => {
    if (
      goals === undefined ||
      sessions === undefined ||
      checkIns === undefined ||
      catalog === undefined ||
      profile === undefined ||
      activePlan === undefined ||
      habitChecks === undefined ||
      activeBlock === undefined ||
      mealNotes === undefined ||
      kneeChecks === undefined
    ) {
      return undefined
    }
    return deriveAppState(goals, sessions, checkIns, today, catalog, profile, activePlan, habitChecks, activeBlock, mealNotes, kneeChecks)
  }, [goals, sessions, checkIns, catalog, profile, activePlan, habitChecks, activeBlock, mealNotes, kneeChecks, today])
}
