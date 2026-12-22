import type { IsoDate, KneeCheck } from '../../domain/models'
import { db, type ShineDb } from '../db'

// The only place that reads/writes morning knee scores. Scores during a session live on the session.

export async function listKneeChecks(database: ShineDb = db): Promise<KneeCheck[]> {
  return database.kneeChecks.orderBy('date').toArray()
}

/** Saves this morning's score, replacing an earlier answer for the same day. */
export async function saveKneeCheck(date: IsoDate, score: number, database: ShineDb = db): Promise<void> {
  if (!Number.isInteger(score) || score < 0 || score > 10) throw new Error('The score must be 0 to 10.')
  await database.kneeChecks.put({ id: date, date, score })
}

export async function setKneeSettled(date: IsoDate, settled: boolean, database: ShineDb = db): Promise<void> {
  await database.kneeChecks.update(date, { settled })
}

export async function deleteKneeCheck(date: IsoDate, database: ShineDb = db): Promise<void> {
  await database.kneeChecks.delete(date)
}
