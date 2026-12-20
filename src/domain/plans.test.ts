import { describe, expect, it } from 'vitest'
import { balancePairs } from '../config/balance.config'
import { plans, plansById, planTimeConfig } from '../config/plans.config'
import { progressionConfig } from '../config/progression.config'
import { exercisesById } from '../config/windows.config'
import { createGoal } from './goals'
import { dayAt, estimateMinutes, hasHomeVersion, itemAt, nextDay, planBalance, prescribeItem, type PlanItem } from './plans'
import { session, sets } from './testUtils'

const plan = plansById['legs-push-pull']!

describe('suggested plans', () => {
  // Every check runs on the gym version and, where a plan has one, on the home version.
  const versions = plans.flatMap((p) =>
    (hasHomeVersion(p) ? (['gym', 'home'] as const) : (['gym'] as const)).map((place) => [`${p.id} (${place})`, p, place] as const),
  )

  it.each(versions)('%s only uses exercises from the catalog', (_, p, place) => {
    for (const day of p.days) for (const item of dayAt(day, place).items) expect(exercisesById[item.exerciseId], item.exerciseId).toBeDefined()
  })

  it.each(versions)('%s is balanced on every opposite-muscle pair', (_, p, place) => {
    const result = planBalance(p, exercisesById, balancePairs, place)
    expect(result.length).toBeGreaterThan(0)
    for (const r of result) expect(r.ok || r.exempt, `${r.pairId}: ${r.a} vs ${r.b} sets`).toBe(true)
  })

  it('has a home version of the knee plan without gym machines or barbells', () => {
    const gymOnly = ['box-squat', 'back-squat', 'romanian-deadlift', 'trap-bar-deadlift', 'deadlift', 'leg-press', 'leg-extension', 'seated-calf-raise', 'bench-press', 'barbell-row']
    const knee = plansById['knee-base']!
    expect(hasHomeVersion(knee)).toBe(true)
    for (const day of knee.days) for (const item of dayAt(day, 'home').items) expect(gymOnly, item.exerciseId).not.toContain(item.exerciseId)
  })

  it.each(plans.filter((p) => p.balanceExempt).map((p) => [p.id, p] as const))(
    '%s only exempts real pairs that it really leaves unbalanced, with a reason',
    (_, p) => {
      const exempt = p.balanceExempt!
      expect(exempt.reason.length).toBeGreaterThan(20)
      const result = planBalance(p, exercisesById, balancePairs)
      for (const id of exempt.pairIds) {
        const r = result.find((x) => x.pairId === id)
        expect(r, id).toBeDefined()
        // A stale exemption would hide a real imbalance later on.
        expect(r!.ok, `${id} is balanced now: drop the exemption`).toBe(false)
      }
    },
  )

  it('marks a pair as exempt only for the plan that exempts it', () => {
    const exempting = planBalance(plansById['knee-base']!, exercisesById, balancePairs)
    expect(exempting.find((r) => r.pairId === 'hamstrings-quads')?.exempt).toBe(true)
    expect(exempting.find((r) => r.pairId === 'pull-push')?.exempt).toBe(false)
    const other = planBalance(plan, exercisesById, balancePairs)
    expect(other.every((r) => !r.exempt)).toBe(true)
  })

  it('gives knee ranges as [least, most] bend within 0–180°', () => {
    for (const p of plans)
      for (const day of [...p.days, ...p.days.map((d) => dayAt(d, 'home'))])
        for (const item of day.items)
          if (item.kneeRangeDeg) {
            const [lo, hi] = item.kneeRangeDeg
            expect(lo, item.exerciseId).toBeGreaterThanOrEqual(0)
            expect(hi, item.exerciseId).toBeGreaterThan(lo)
            expect(hi, item.exerciseId).toBeLessThanOrEqual(180)
          }
  })

  it('writes tempo as seconds down-pause-up', () => {
    for (const p of plans)
      for (const day of [...p.days, ...p.days.map((d) => dayAt(d, 'home'))])
        for (const item of day.items) if (item.tempo) expect(item.tempo, item.exerciseId).toMatch(/^\d+-\d+-\d+$/)
  })

  it.each(versions)('%s fits in about an hour per session', (_, p, place) => {
    for (const day of p.days) {
      const min = estimateMinutes(dayAt(day, place), exercisesById, planTimeConfig)
      expect(min, day.id).toBeGreaterThanOrEqual(45)
      expect(min, day.id).toBeLessThanOrEqual(65)
    }
  })

  it('has three days per plan (max three sessions a week)', () => {
    for (const p of plans) expect(p.days).toHaveLength(3)
  })
})

describe('itemAt', () => {
  const gym: PlanItem = { exerciseId: 'box-squat', sets: 4, reps: [5, 6], main: true, superset: 'A1', tempo: '2-1-1', note: 'gym' }

  it('keeps the gym item at the gym, without its home version', () => {
    const item = itemAt({ ...gym, home: { exerciseId: 'single-leg-box-squat', sets: 3 } }, 'gym')
    expect(item).toEqual(gym)
  })

  it('uses the gym item at home when there is no home version', () => {
    expect(itemAt(gym, 'home')).toEqual(gym)
  })

  it('replaces the whole dose with another exercise, keeping superset and main', () => {
    const item = itemAt({ ...gym, home: { exerciseId: 'single-leg-box-squat', sets: 3, reps: [6, 12] } }, 'home')
    expect(item).toEqual({ exerciseId: 'single-leg-box-squat', sets: 3, reps: [6, 12], superset: 'A1', main: true })
  })

  it('keeps the gym number of sets when the home version gives none', () => {
    expect(itemAt({ ...gym, home: { exerciseId: 'single-leg-box-squat' } }, 'home').sets).toBe(4)
  })

  it('overrides only the given fields for the same exercise', () => {
    const item = itemAt({ ...gym, home: { exerciseId: 'box-squat', note: 'home' } }, 'home')
    expect(item).toEqual({ ...gym, note: 'home' })
  })
})

describe('nextDay', () => {
  it('starts with the first day and cycles through the plan', () => {
    expect(nextDay(plan, [])?.id).toBe('legs')
    const legs = session('2026-10-05', sets('back-squat', 80, [5]), { planId: plan.id, planDayId: 'legs' })
    expect(nextDay(plan, [legs])?.id).toBe('push')
    const pull = session('2026-10-09', sets('deadlift', 100, [5]), { planId: plan.id, planDayId: 'pull' })
    expect(nextDay(plan, [legs, pull])?.id).toBe('legs')
  })

  it('ignores sessions from other plans or without a plan', () => {
    const other = session('2026-10-05', sets('back-squat', 80, [5]), { planId: 'full-body-3', planDayId: 'b' })
    const loose = session('2026-10-06', sets('back-squat', 80, [5]))
    expect(nextDay(plan, [other, loose])?.id).toBe('legs')
  })
})

describe('prescribeItem', () => {
  const base = { checkIns: [], profile: { bodyMassKg: 80 }, exercises: exercisesById, windowId: 'strength', today: '2026-10-10', config: progressionConfig }
  const squatItem: PlanItem = { exerciseId: 'back-squat', sets: 3, reps: [5, 8], main: true }

  it('asks to find a starting weight without history', () => {
    const p = prescribeItem({ ...base, item: squatItem, exercise: exercisesById['back-squat']!, sessions: [] })
    expect(p).toMatchObject({ source: 'start', sets: 3, repRange: [5, 8] })
    expect(p.loadKg).toBeUndefined()
  })

  it('progresses from history with the plan rep range', () => {
    const history = [session('2026-10-07', sets('back-squat', 80, [8, 8, 8], 2))]
    const p = prescribeItem({ ...base, item: squatItem, exercise: exercisesById['back-squat']!, sessions: history })
    expect(p).toMatchObject({ source: 'history', action: 'increaseLoad', loadKg: 85, repRange: [5, 8] })
  })

  it("follows the exercise's goal when there is one", () => {
    const goal = createGoal(
      { id: 'g', windowId: 'strength', exercise: exercisesById['back-squat']!, title: 'Squat', baseline: 93, baselineSource: 'manual', target: 105, startDate: '2026-10-01', sessionsPerWeek: 2, bodyMassKg: 80 },
      progressionConfig,
    )
    const p = prescribeItem({ ...base, item: squatItem, exercise: exercisesById['back-squat']!, goal, sessions: [] })
    expect(p.source).toBe('goal')
    expect(p.loadKg).toBe(65) // 75% of 93 rounded down to 5 kg
  })

  it('prescribes holds for timed exercises', () => {
    const item: PlanItem = { exerciseId: 'copenhagen-plank', sets: 2, holdSec: [20, 30] }
    expect(prescribeItem({ ...base, item, exercise: exercisesById['copenhagen-plank']!, sessions: [] })).toMatchObject({ sets: 2, seconds: 20, source: 'start' })
    const history = [session('2026-10-07', [{ exerciseId: 'copenhagen-plank', durationSec: 22 }, { exerciseId: 'copenhagen-plank', durationSec: 22 }])]
    expect(prescribeItem({ ...base, item, exercise: exercisesById['copenhagen-plank']!, sessions: history })).toMatchObject({ seconds: 27, source: 'history' })
  })

  it('prefills bodyweight reps from last time', () => {
    const item: PlanItem = { exerciseId: 'hanging-knee-raise', sets: 3, reps: [8, 12] }
    expect(prescribeItem({ ...base, item, exercise: exercisesById['hanging-knee-raise']!, sessions: [] }).reps).toBe(8)
    const history = [session('2026-10-07', [{ exerciseId: 'hanging-knee-raise', reps: 11 }])]
    expect(prescribeItem({ ...base, item, exercise: exercisesById['hanging-knee-raise']!, sessions: history }).reps).toBe(11)
  })
})
