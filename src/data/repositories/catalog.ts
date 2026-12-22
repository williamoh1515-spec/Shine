import { exercises as builtInExercises, windows as builtInWindows } from '../../config/windows.config'
import { mergeCatalog, type Catalog } from '../../domain/catalog'
import type { Exercise, Profile, TrainingWindow } from '../../domain/models'
import type { Place } from '../../domain/plans'
import { toProfile } from '../../domain/profileLink'
import { db, type ShineDb } from '../db'

const PROFILE_KEY = 'profile'

export async function listStoredExercises(database: ShineDb = db): Promise<Exercise[]> {
  return database.catalogExercises.toArray()
}

export async function listStoredWindows(database: ShineDb = db): Promise<TrainingWindow[]> {
  return database.catalogWindows.toArray()
}

export async function getCatalog(database: ShineDb = db): Promise<Catalog> {
  const [windows, exercises] = await Promise.all([listStoredWindows(database), listStoredExercises(database)])
  return mergeCatalog(builtInWindows, builtInExercises, windows, exercises)
}

export async function saveExercise(exercise: Exercise, database: ShineDb = db): Promise<void> {
  await database.catalogExercises.put(exercise)
}

export async function saveWindow(window: TrainingWindow, database: ShineDb = db): Promise<void> {
  await database.catalogWindows.put(window)
}

/** Adds an exercise and lists it under a body part of a window, in one transaction. */
export async function addExerciseToWindow(
  exercise: Exercise,
  window: TrainingWindow,
  bodyPartId: string,
  database: ShineDb = db,
): Promise<void> {
  await database.transaction('rw', database.catalogExercises, database.catalogWindows, async () => {
    await database.catalogExercises.put(exercise)
    await database.catalogWindows.put({
      ...window,
      bodyParts: window.bodyParts.map((b) =>
        b.id === bodyPartId && !b.exerciseIds.includes(exercise.id)
          ? { ...b, exerciseIds: [...b.exerciseIds, exercise.id] }
          : b,
      ),
    })
  })
}

export async function getProfile(database: ShineDb = db): Promise<Profile> {
  const entry = await database.meta.get(PROFILE_KEY)
  return toProfile(entry?.value)
}

export async function saveProfile(profile: Profile, database: ShineDb = db): Promise<void> {
  await database.meta.put({ key: PROFILE_KEY, value: profile })
}

const ACTIVE_PLAN_KEY = 'activePlan'

export interface ActivePlan {
  planId: string
  startedOn: string
}

export async function getActivePlan(database: ShineDb = db): Promise<ActivePlan | null> {
  const value = (await database.meta.get(ACTIVE_PLAN_KEY))?.value
  if (typeof value !== 'object' || value === null) return null
  const { planId, startedOn } = value as Record<string, unknown>
  return typeof planId === 'string' && typeof startedOn === 'string' ? { planId, startedOn } : null
}

/** Follow a plan (or stop following with null). */
export async function setActivePlan(plan: ActivePlan | null, database: ShineDb = db): Promise<void> {
  if (plan === null) await database.meta.delete(ACTIVE_PLAN_KEY)
  else await database.meta.put({ key: ACTIVE_PLAN_KEY, value: plan })
}

const PLAN_PLACE_KEY = 'planPlace'

/** Where plan days are done on this device (last choice); gym unless home was picked. */
export async function getPlanPlace(database: ShineDb = db): Promise<Place> {
  return (await database.meta.get(PLAN_PLACE_KEY))?.value === 'home' ? 'home' : 'gym'
}

export async function setPlanPlace(place: Place, database: ShineDb = db): Promise<void> {
  await database.meta.put({ key: PLAN_PLACE_KEY, value: place })
}

const REST_SOUND_KEY = 'restSound'

/** Beep at the end of a rest; on unless switched off. */
export async function getRestSound(database: ShineDb = db): Promise<boolean> {
  return (await database.meta.get(REST_SOUND_KEY))?.value !== false
}

export async function setRestSound(on: boolean, database: ShineDb = db): Promise<void> {
  await database.meta.put({ key: REST_SOUND_KEY, value: on })
}
