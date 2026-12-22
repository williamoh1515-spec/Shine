import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ShineDb } from '../db'
import { getPlanPlace, getRestSound, setPlanPlace, setRestSound } from './catalog'

let database: ShineDb
let n = 0

beforeEach(() => {
  database = new ShineDb(`catalog-test-${++n}`)
})
afterEach(async () => {
  database.close()
  await database.delete()
})

describe('rest sound', () => {
  it('is on until switched off, and remembers it', async () => {
    expect(await getRestSound(database)).toBe(true)
    await setRestSound(false, database)
    expect(await getRestSound(database)).toBe(false)
  })
})

describe('plan place', () => {
  it('is the gym until home is picked, then remembers the last choice', async () => {
    expect(await getPlanPlace(database)).toBe('gym')
    await setPlanPlace('home', database)
    expect(await getPlanPlace(database)).toBe('home')
    await setPlanPlace('gym', database)
    expect(await getPlanPlace(database)).toBe('gym')
  })

  it('reads anything unexpected as the gym', async () => {
    await database.meta.put({ key: 'planPlace', value: 42 })
    expect(await getPlanPlace(database)).toBe('gym')
  })
})
