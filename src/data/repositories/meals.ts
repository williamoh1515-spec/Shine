import { addDays } from '../../domain/dates'
import type { IsoDate, MealNote } from '../../domain/models'
import { db, newId, type ShineDb } from '../db'

// The only place that reads/writes meal notes.

export async function addMealNote(note: Omit<MealNote, 'id'>, database: ShineDb = db): Promise<MealNote> {
  const text = note.text.trim()
  if (text === '') throw new Error('Say or type what you ate first.')
  const saved = { ...note, text, id: newId('meal') }
  await database.mealNotes.add(saved)
  return saved
}

export async function updateMealNote(id: string, text: string, database: ShineDb = db): Promise<void> {
  const trimmed = text.trim()
  if (trimmed === '') await database.mealNotes.delete(id)
  else await database.mealNotes.update(id, { text: trimmed })
}

export async function deleteMealNote(id: string, database: ShineDb = db): Promise<void> {
  await database.mealNotes.delete(id)
}

/** Notes of the last `days` days up to and including `today`, oldest first. */
export async function recentMealNotes(today: IsoDate, days: number, database: ShineDb = db): Promise<MealNote[]> {
  const notes = await database.mealNotes.where('date').between(addDays(today, -(days - 1)), today, true, true).toArray()
  return notes.sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1))
}
