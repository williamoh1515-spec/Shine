import { describe, expect, it } from 'vitest'
import { marathonBlock } from '../config/blocks.config'
import { kneeConfig as config } from '../config/knee.config'
import { plansById } from '../config/plans.config'
import { progressionConfig } from '../config/progression.config'
import { exercisesById } from '../config/windows.config'
import { checkpointStatus } from './block'
import { NO_MODIFIER } from './checkIn'
import { kneeStatus, kneeTrend, loadsKnee, usualMorning, withKnee } from './knee'
import type { KneeCheck, Session } from './models'
import { prescribeItem } from './plans'
import { session, sets } from './testUtils'

const check = (date: string, score: number, settled?: boolean): KneeCheck => ({ id: date, date, score, ...(settled === undefined ? {} : { settled }) })
const scored = (date: string, kneePain?: number) => session(date, [], { kneePain })
const run = (date: string, km: number, kneePain = 0) =>
  session(date, [{ exerciseId: 'run', distanceM: km * 1000 }], { windowId: 'running', kneePain })
const status = (sessions: Session[], checks: KneeCheck[] = [], today = '2026-12-22') => kneeStatus(sessions, checks, today, config)

describe('kneeStatus', () => {
  it('is green without any score, and for sessions without one', () => {
    expect(status([])).toMatchObject({ level: 'green', reason: 'noData', due: false })
    expect(status([scored('2026-12-20')])).toMatchObject({ level: 'green', reason: 'noData' })
  })

  it.each([
    [0, 'green'], [3, 'green'], [4, 'amber'], [5, 'amber'], [6, 'red'], [10, 'red'],
  ] as const)('pain %i during a session is %s', (pain, level) => {
    expect(status([scored('2026-12-21', pain)]).level).toBe(level)
  })

  it('uses the worst score of a day and clears with the next calm session', () => {
    expect(status([scored('2026-12-21', 6), scored('2026-12-21', 1)]).level).toBe('red')
    expect(status([scored('2026-12-20', 6), scored('2026-12-21', 1)]).level).toBe('green')
    expect(status([scored('2026-12-20', 6), scored('2026-12-21')]).level).toBe('red')
  })

  it('compares the morning with the usual one', () => {
    const usualTwo = ['2026-12-15', '2026-12-17', '2026-12-19'].map((d) => check(d, 2))
    expect(status([], [...usualTwo, check('2026-12-22', 3)]).level).toBe('green')
    expect(status([], [...usualTwo, check('2026-12-22', 4)])).toMatchObject({ level: 'amber', reason: 'morningWorse', usual: 2, askSettled: true })
    expect(status([], [...usualTwo, check('2026-12-22', 4, true)]).level).toBe('amber')
    expect(status([], [...usualTwo, check('2026-12-22', 4, false)])).toMatchObject({ level: 'red', reason: 'notSettled' })
  })

  it('steps back when pain rises three sessions in a row, even at low scores', () => {
    const rising = [0, 1, 2, 3].map((p, i) => scored(`2026-12-1${i}`, p))
    expect(status(rising)).toMatchObject({ level: 'red', reason: 'rising' })
    expect(status(rising.slice(1)).level).toBe('green')
    expect(status([...rising, scored('2026-12-15', 3)]).level).toBe('green')
  })

  it('asks the morning after a session, twice after a long run, and while it is worse', () => {
    expect(status([scored('2026-12-21')]).due).toBe(true)
    expect(status([scored('2026-12-20')]).due).toBe(false)
    expect(status([run('2026-12-20', 12)]).due).toBe(true)
    expect(status([run('2026-12-20', 6)]).due).toBe(false)
    expect(status([], [check('2026-12-18', 4)]).due).toBe(true)
    expect(status([scored('2026-12-21')], [check('2026-12-22', 0)]).due).toBe(false)
  })

  it('ignores scores after today', () => {
    expect(status([scored('2026-12-23', 9)], [check('2026-12-23', 9)]).level).toBe('green')
  })
})

describe('usualMorning', () => {
  it('is careful with few scores and forgets old ones', () => {
    expect(usualMorning([], '2026-12-22', config)).toBe(0)
    expect(usualMorning([check('2026-12-20', 3), check('2026-12-21', 1)], '2026-12-22', config)).toBe(1)
    expect(usualMorning([1, 2, 4, 5].map((s, i) => check(`2026-12-1${i}`, s)), '2026-12-22', config)).toBe(3)
    expect(usualMorning([check('2026-10-01', 5)], '2026-12-22', config)).toBe(0)
  })
})

describe('the signal in training', () => {
  const day = plansById['knee-base']!.days[0]!
  const item = (id: string) => ({ ...day.items[0]!, exerciseId: id, sets: 3, reps: [5, 8] as [number, number], holdSec: undefined })
  const prescribe = (id: string, load: number, knee: 'green' | 'amber' | 'red') =>
    prescribeItem({
      item: item(id), exercise: exercisesById[id]!, sessions: [session('2026-12-20', sets(id, load, [8, 8, 8], 2))], checkIns: [],
      profile: {}, exercises: exercisesById, windowId: 'strength', knee, today: '2026-12-22', config: progressionConfig,
    })

  it('progresses, holds or steps back a leg exercise', () => {
    expect(prescribe('box-squat', 60, 'green').loadKg).toBeGreaterThan(60)
    expect(prescribe('box-squat', 60, 'amber')).toMatchObject({ action: 'hold', loadKg: 60 })
    const red = prescribe('box-squat', 60, 'red')
    expect(red.action).toBe('regress')
    expect(red.loadKg).toBeLessThan(60)
    expect(red.regression).toBe('Box squat to a higher box')
  })

  it('leaves upper-body work alone', () => {
    expect(loadsKnee(exercisesById['bench-press']!)).toBe(false)
    expect(prescribe('bench-press', 40, 'red')).toEqual(prescribe('bench-press', 40, 'green'))
  })

  it('never lets "too easy" win over the knee', () => {
    const eager = { ...NO_MODIFIER, forceProgress: true }
    expect(withKnee(eager, 'amber', exercisesById['run']!)).toMatchObject({ hold: true, forceProgress: false })
    expect(withKnee(eager, 'red', exercisesById['run']!)).toMatchObject({ paused: true, forceProgress: false })
    expect(withKnee(eager, undefined, exercisesById['run']!)).toBe(eager)
  })
})

describe('checkpoint with morning scores', () => {
  const block = { templateId: marathonBlock.id, startDate: '2026-12-21', raceDate: '2027-05-09', baselineLongRunM: 6000, goalId: 'g' }
  const state = (kneePain: number, checks: KneeCheck[], today: string) => {
    const runs = [run('2027-03-07', 16.2, kneePain)]
    return checkpointStatus(marathonBlock, block, runs, runs, 'run', today, { checks, config }).state
  }

  it('passes once the knee is back to usual', () => {
    expect(state(2, [check('2027-03-08', 3), check('2027-03-09', 1)], '2027-03-09')).toBe('passed')
  })
  it('waits for the second morning, then says when no score was given', () => {
    expect(state(0, [], '2027-03-09')).toBe('waiting')
    expect(state(0, [], '2027-03-10')).toBe('unscored')
  })
  it('does not count when the knee reacted', () => {
    expect(state(0, [check('2027-03-09', 4)], '2027-03-10')).toBe('upcoming')
    expect(state(5, [check('2027-03-09', 0)], '2027-03-10')).toBe('upcoming')
  })
})

describe('kneeTrend', () => {
  it('collects the worst scores, longest run and the main leg lift per week', () => {
    const sessions = [
      session('2026-12-15', [...sets('box-squat', 60, [5]), ...sets('bench-press', 40, [5])], { kneePain: 2 }),
      session('2026-12-21', sets('box-squat', 65, [5]), { kneePain: 1 }),
      run('2026-12-20', 6.5, 3),
    ]
    const t = kneeTrend(sessions, [check('2026-12-16', 1)], exercisesById, '2026-12-22', config)
    expect(t.weeks).toHaveLength(config.trendWeeks)
    expect(t.legExerciseId).toBe('box-squat')
    expect(t.weeks.at(-2)).toMatchObject({ week: '2026-12-14', during: 3, morning: 1, longRunKm: 6.5 })
    expect(t.weeks.at(-1)).toMatchObject({ during: 1, morning: undefined, longRunKm: undefined })
    expect(t.weeks.at(-1)!.legKg).toBeGreaterThan(t.weeks.at(-2)!.legKg!)
  })
  it('is empty without data', () => {
    const t = kneeTrend([], [], exercisesById, '2026-12-22', config)
    expect(t.legExerciseId).toBeUndefined()
    expect(t.weeks.every((w) => w.during === undefined)).toBe(true)
  })
})
