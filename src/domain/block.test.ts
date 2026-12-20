import { describe, expect, it } from 'vitest'
import { marathonBlock as t } from '../config/blocks.config'
import { progressionConfig } from '../config/progression.config'
import {
  blockStartFor,
  blockWeekNumber,
  blockWeekPrescription,
  checkpointStatus,
  peakLongRunM,
  phaseOf,
  planBlock,
  recentPaceSecPerKm,
  totalWeeks,
  type ActiveBlock,
} from './block'
import { NO_MODIFIER } from './checkIn'
import { addDays } from './dates'
import type { Session } from './models'
import { session } from './testUtils'

const race = '2027-05-09' // a Sunday
const start = blockStartFor(t, race)
const block: ActiveBlock = { templateId: t.id, startDate: start, raceDate: race, baselineLongRunM: 6000, goalId: 'g1' }
const weeks = planBlock(t, start, 6000)
const run = (date: string, m: number, extra: Partial<Session> = {}) =>
  session(date, [{ exerciseId: 'run', distanceM: m, durationSec: (m / 1000) * 375 }], { windowId: 'running', ...extra })
const week = (sessions: Session[], today: string, modifier = NO_MODIFIER) =>
  blockWeekPrescription({ template: t, block, weeks, sessions, exerciseId: 'run', modifier, running: progressionConfig.running, today })

describe('block template', () => {
  it('lasts 20 weeks, ending in the race week', () => {
    expect(totalWeeks(t)).toBe(20)
    expect(start).toBe('2026-12-21')
    expect(weeks).toHaveLength(20)
    expect(addDays(weeks[19]!.start, 6)).toBe(race)
    expect(weeks[19]!.kind).toBe('race')
  })

  it('has one taper factor per taper week before the race week', () => {
    const taper = t.phases.find((p) => p.kind === 'taper')!
    expect(t.taper.longRunFactors).toHaveLength(taper.weeks - 1)
    expect(t.taper.shortRunFactors).toHaveLength(taper.weeks - 1)
  })

  it('keeps the long-run step under the single-run cap', () => {
    expect(t.longRunStep).toBeLessThan(progressionConfig.running.maxSingleRunIncrease)
  })
})

describe('planBlock', () => {
  it('grows the long run 9% a week from 6 km to 26 km in week 17', () => {
    expect(weeks[0]!.longRunM).toBe(6500)
    expect(weeks[16]!.longRunM).toBe(26000)
    expect(peakLongRunM(t, 6000)).toBe(26000)
    for (let i = 1; i < 17; i++) {
      expect(weeks[i]!.longRunM / weeks[i - 1]!.longRunM, `week ${i + 1}`).toBeLessThanOrEqual(1 + progressionConfig.running.maxSingleRunIncrease)
    }
  })

  it('caps the peak long run at the template maximum', () => {
    expect(peakLongRunM(t, 20000)).toBe(t.maxLongRunM)
    expect(planBlock(t, start, 20000).every((w) => w.kind === 'race' || w.longRunM <= t.maxLongRunM)).toBe(true)
  })

  it('makes every 4th week easier on the shorter runs', () => {
    expect(weeks[3]!.kind).toBe('down')
    expect(weeks[3]!.shortRunM).toBeLessThan(weeks[2]!.shortRunM)
    expect(weeks[7]!.kind).toBe('down')
  })

  it('keeps every easier week lighter than the week before', () => {
    for (const w of weeks.filter((x) => x.kind === 'down')) {
      expect(w.totalM, `week ${w.week}`).toBeLessThan(weeks[w.week - 2]!.totalM)
    }
  })

  it('never raises the weekly total more than 10% over the last full week', () => {
    let last: number | undefined
    for (const w of weeks.filter((x) => x.kind === 'build')) {
      if (last !== undefined) expect(w.totalM, `week ${w.week}`).toBeLessThanOrEqual(last * 1.1 + 1)
      last = w.totalM
    }
  })

  it('peaks at about 40–45 km a week with short runs of about 5 km', () => {
    const peak = weeks[16]!
    expect(peak.totalM).toBeGreaterThanOrEqual(40000)
    expect(peak.totalM).toBeLessThanOrEqual(45000)
    expect(peak.shortRunM).toBeGreaterThanOrEqual(4500)
  })

  it('adds the 4th weekly run in phase 2 without jumping the total', () => {
    expect(weeks[6]!.runs).toBe(4)
    expect(weeks[6]!.totalM).toBeLessThanOrEqual(weeks[5]!.totalM * 1.1 + 1)
  })

  it('tapers below the peak before the race', () => {
    const peakTotal = Math.max(...weeks.map((w) => w.totalM).slice(0, 17))
    expect(weeks[17]!.longRunM).toBeLessThan(weeks[16]!.longRunM)
    expect(weeks[18]!.longRunM).toBeLessThan(weeks[17]!.longRunM)
    expect(weeks[18]!.totalM).toBeLessThan(peakTotal * 0.6)
  })

  it('finds the phase of a week', () => {
    expect(phaseOf(t, 1)?.id).toBe('knee-base')
    expect(phaseOf(t, 7)?.id).toBe('base')
    expect(phaseOf(t, 20)?.id).toBe('taper')
    expect(phaseOf(t, 21)).toBeUndefined()
  })
})

describe('blockWeekPrescription', () => {
  it('previews week 1 before the start', () => {
    const p = week([], '2026-12-20')
    expect(blockWeekNumber(start, '2026-12-20')).toBe(0)
    expect(p.action).toBe('notStarted')
    expect(p.week).toBe(1)
  })

  it('follows the plan when the logged long run keeps up', () => {
    const p = week([run('2026-12-27', 6500)], '2026-12-28')
    expect(p.week).toBe(2)
    expect(p.action).toBe('build')
    expect(p.longRunM).toBe(weeks[1]!.longRunM)
  })

  it('holds the long run back to the logged longest + step when runs were missed', () => {
    const p = week([run('2027-02-01', 8000)], '2027-02-08')
    expect(weeks[7]!.longRunM).toBeGreaterThan(10000)
    expect(p.longRunM).toBe(8700)
    expect(p.longRunM).toBeLessThanOrEqual(p.capM)
  })

  it('measures the cap in kilometres: a slow run does not count as longer', () => {
    const slow = session('2026-12-27', [{ exerciseId: 'run', distanceM: 6000, durationSec: 60 * 60 }], { windowId: 'running' })
    expect(week([slow], '2026-12-28').capM).toBe(6600)
  })

  it('uses the baseline when no distance is logged in the last 30 days', () => {
    const minutesOnly = session('2026-12-27', [{ exerciseId: 'run', durationSec: 40 * 60 }], { windowId: 'running' })
    expect(week([minutesOnly], '2026-12-28').longest30M).toBe(6000)
  })

  it('regresses to short easy runs after pain', () => {
    const p = week([run('2026-12-27', 6500)], '2026-12-28', { ...NO_MODIFIER, paused: true })
    expect(p.action).toBe('regress')
    expect(p.longRunM).toBeLessThanOrEqual(weeks[1]!.shortRunM)
  })

  it('repeats instead of building after "too hard"', () => {
    const p = week([run('2026-12-27', 6500)], '2026-12-28', { ...NO_MODIFIER, lighterLoad: true })
    expect(p.action).toBe('repeat')
    expect(p.longRunM).toBe(6500)
  })

  it('prescribes the race in race week and nothing after', () => {
    expect(week([], '2027-05-05').action).toBe('race')
    expect(week([], '2027-05-05').longRunM).toBe(42195)
    expect(week([], '2027-05-10').action).toBe('finished')
  })
})

describe('checkpointStatus', () => {
  const status = (sessions: Session[], today: string) => checkpointStatus(t, block, sessions, sessions, 'run', today)

  it('is upcoming before week 12 without a long enough run', () => {
    const s = status([run('2027-02-14', 12000)], '2027-02-15')
    expect(s.state).toBe('upcoming')
    expect(s.bestM).toBe(12000)
    expect(s.due).toBe('2027-03-14')
  })

  it('waits for the recovery days after the qualifying run', () => {
    expect(status([run('2027-03-07', 16200)], '2027-03-08').state).toBe('waiting')
  })

  it('passes when the knee stayed quiet for the recovery days', () => {
    const s = status([run('2027-03-07', 16200)], '2027-03-10')
    expect(s.state).toBe('passed')
    expect(s.passedOn).toBe('2027-03-07')
  })

  it('does not pass when pain was reported within the recovery days', () => {
    const sessions = [run('2027-03-07', 16200), session('2027-03-08', [], { painFlag: true })]
    expect(checkpointStatus(t, block, sessions.slice(0, 1), sessions, 'run', '2027-03-12').state).toBe('upcoming')
    expect(checkpointStatus(t, block, sessions.slice(0, 1), sessions, 'run', '2027-03-15').state).toBe('missed')
  })

  it('is missed after week 12 without a qualifying run', () => {
    expect(status([run('2027-03-07', 14000)], '2027-03-15').state).toBe('missed')
  })
})

describe('recentPaceSecPerKm', () => {
  it('takes the latest run with both distance and time', () => {
    const sessions = [run('2026-12-20', 6000), session('2026-12-22', [{ exerciseId: 'run', durationSec: 1800 }], { windowId: 'running' })]
    expect(recentPaceSecPerKm(sessions, 'run')).toBe(375)
    expect(recentPaceSecPerKm([], 'run')).toBeUndefined()
  })
})
