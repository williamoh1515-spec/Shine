import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ShineDb, V1_SCHEMA, V2_SCHEMA, V3_SCHEMA, V4_SCHEMA } from '../db'
import { exportAll, importAll, parseBackup } from './backup'
import { deleteKneeCheck, listKneeChecks, saveKneeCheck, setKneeSettled } from './knee'

let n = 0
let database: ShineDb
beforeEach(() => {
  database = new ShineDb(`knee-${++n}`)
})
afterEach(async () => {
  await database.delete()
})

describe('knee checks', () => {
  it('keeps one score per morning; a new answer clears "settled"', async () => {
    await saveKneeCheck('2026-12-22', 4, database)
    await setKneeSettled('2026-12-22', false, database)
    expect(await listKneeChecks(database)).toEqual([{ id: '2026-12-22', date: '2026-12-22', score: 4, settled: false }])
    await saveKneeCheck('2026-12-22', 1, database)
    expect(await listKneeChecks(database)).toEqual([{ id: '2026-12-22', date: '2026-12-22', score: 1 }])
    await deleteKneeCheck('2026-12-22', database)
    expect(await listKneeChecks(database)).toEqual([])
  })

  it('rejects scores outside 0–10', async () => {
    await expect(saveKneeCheck('2026-12-22', 11, database)).rejects.toThrow()
    await expect(saveKneeCheck('2026-12-22', 2.5, database)).rejects.toThrow()
  })

  it('is part of backups; older backups still import', async () => {
    await saveKneeCheck('2026-12-22', 2, database)
    const backup = parseBackup(JSON.parse(JSON.stringify(await exportAll('now', database))))
    const other = new ShineDb(`knee-${++n}`)
    await importAll(backup, other)
    expect(await listKneeChecks(other)).toHaveLength(1)
    await other.delete()
    expect(parseBackup({ format: 'shine-backup', version: 4, goals: [], sessions: [], checkIns: [], meta: [] }).kneeChecks).toEqual([])
  })

  it('upgrades a v4 database without losing data', async () => {
    const name = `knee-v4-${++n}`
    const v4 = new Dexie(name)
    ;[V1_SCHEMA, V2_SCHEMA, V3_SCHEMA, V4_SCHEMA].forEach((schema, i) => v4.version(i + 1).stores(schema))
    await v4.open()
    await v4.table('mealNotes').add({ id: 'm1', date: '2026-12-21', time: '08:00', text: 'eggs' })
    await v4.table('sessions').add({ id: 's1', date: '2026-12-21', windowId: 'strength', kind: 'training', setLogs: [] })
    v4.close()
    const upgraded = new ShineDb(name)
    await upgraded.open()
    expect(upgraded.verno).toBe(5)
    expect(await upgraded.mealNotes.get('m1')).toBeDefined()
    expect(await upgraded.sessions.get('s1')).toBeDefined()
    expect(await upgraded.kneeChecks.count()).toBe(0)
    await upgraded.delete()
  })
})
