import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ShineDb } from '../db'
import { exportAll, importAll, parseBackup } from './backup'
import { addMealNote, deleteMealNote, recentMealNotes, updateMealNote } from './meals'

let database: ShineDb
let n = 0

beforeEach(() => {
  database = new ShineDb(`meals-test-${++n}`)
})
afterEach(async () => {
  database.close()
  await database.delete()
})

describe('meal notes', () => {
  it('adds, edits and deletes notes, trimming the text', async () => {
    const a = await addMealNote({ date: '2026-12-21', time: '08:00', text: '  2 eggs, toast ' }, database)
    expect(a.text).toBe('2 eggs, toast')
    await updateMealNote(a.id, '3 eggs, toast', database)
    expect((await recentMealNotes('2026-12-21', 1, database))[0]?.text).toBe('3 eggs, toast')
    await deleteMealNote(a.id, database)
    expect(await recentMealNotes('2026-12-21', 1, database)).toEqual([])
  })

  it('refuses an empty note and deletes a note edited to empty', async () => {
    await expect(addMealNote({ date: '2026-12-21', time: '08:00', text: '  ' }, database)).rejects.toThrow()
    const a = await addMealNote({ date: '2026-12-21', time: '08:00', text: 'banana' }, database)
    await updateMealNote(a.id, ' ', database)
    expect(await database.mealNotes.count()).toBe(0)
  })

  it('lists the last days in time order, not older ones', async () => {
    await addMealNote({ date: '2026-12-21', time: '19:00', text: 'rice' }, database)
    await addMealNote({ date: '2026-12-21', time: '07:30', text: 'oats' }, database)
    await addMealNote({ date: '2026-12-15', time: '12:00', text: 'pasta' }, database)
    await addMealNote({ date: '2026-12-14', time: '12:00', text: 'too old' }, database)
    const notes = await recentMealNotes('2026-12-21', 7, database)
    expect(notes.map((m) => m.text)).toEqual(['pasta', 'oats', 'rice'])
  })

  it('is backed up and restored; older backups import with no notes', async () => {
    await addMealNote({ date: '2026-12-21', time: '08:00', text: 'skyr' }, database)
    const backup = parseBackup(JSON.parse(JSON.stringify(await exportAll('now', database))))
    expect(backup.mealNotes).toHaveLength(1)
    const other = new ShineDb(`meals-test-${++n}`)
    await importAll(backup, other)
    expect((await recentMealNotes('2026-12-21', 1, other))[0]?.text).toBe('skyr')
    other.close()
    await other.delete()
    expect(parseBackup({ format: 'shine-backup', version: 3, goals: [], sessions: [], checkIns: [], meta: [] }).mealNotes).toEqual([])
  })
})
