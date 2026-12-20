import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ShineDb } from '../db'
import { getActiveBlock, startBlock, stopBlock } from './block'
import { getActivePlan, setActivePlan } from './catalog'

let database: ShineDb
let n = 0

beforeEach(() => {
  database = new ShineDb(`block-test-${++n}`)
})
afterEach(async () => {
  database.close()
  await database.delete()
})

const input = { templateId: 'marathon-20', raceDate: '2027-05-09', baselineLongRunM: 6000, today: '2026-12-20' }

describe('training block storage', () => {
  it('starts a block with a running goal on the weekly ladder and the first phase plan', async () => {
    const active = await startBlock(input, database)
    expect(active.startDate).toBe('2026-12-21')
    expect(await getActiveBlock(database)).toEqual(active)
    const goal = await database.goals.get(active.goalId)
    expect(goal?.windowId).toBe('running')
    expect(goal?.metric).toBe('distanceM')
    expect(goal?.target).toBe(26000)
    expect(goal?.compoundStep).toBe(0.09)
    expect(goal?.plans[0]?.milestones.at(-1)?.targetDate).toBe('2027-04-20')
    expect((await getActivePlan(database))?.planId).toBe('knee-base')
  })

  it('keeps a plan that is already being followed', async () => {
    await setActivePlan({ planId: 'full-body-3', startedOn: '2026-12-01' }, database)
    await startBlock(input, database)
    expect((await getActivePlan(database))?.planId).toBe('full-body-3')
  })

  it('stops the block but keeps its goal as history', async () => {
    const active = await startBlock(input, database)
    await stopBlock(database)
    expect(await getActiveBlock(database)).toBeNull()
    expect(await database.goals.get(active.goalId)).toBeDefined()
  })

  it('ignores a malformed stored block', async () => {
    await database.meta.put({ key: 'activeBlock', value: { templateId: 'marathon-20', startDate: 5 } })
    expect(await getActiveBlock(database)).toBeNull()
    await database.meta.put({ key: 'activeBlock', value: { ...input, templateId: 'nope', startDate: '2026-12-21', goalId: 'g' } })
    expect(await getActiveBlock(database)).toBeNull()
  })

  it('refuses a zero baseline', async () => {
    await expect(startBlock({ ...input, baselineLongRunM: 0 }, database)).rejects.toThrow()
  })
})
