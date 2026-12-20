import { describe, expect, it } from 'vitest'
import { nutritionConfig as config } from '../config/nutrition.config'
import { exercisesById } from '../config/windows.config'
import type { DayType } from '../config/nutrition.config'
import type { MealNote, SetLog } from './models'
import { dailyTargets, guessDayType, mealsShareText } from './nutrition'
import { session, sets } from './testUtils'

const run = (km: number, minutes?: number): SetLog[] => [
  { exerciseId: 'run', distanceM: km * 1000, ...(minutes !== undefined ? { durationSec: minutes * 60 } : {}) },
]
const guess = (sessions = [session('2026-12-21', run(5))], extra: { raceDate?: string; paceSecPerKm?: number } = {}) =>
  guessDayType({ sessions, date: '2026-12-21', exercisesById, config, ...extra })

describe('guessDayType', () => {
  it('is a rest day with nothing logged', () => {
    expect(guess([])).toBe('rest')
    expect(guess([session('2026-12-20', run(20, 120))])).toBe('rest')
  })

  it('is a strength day after a gym session', () => {
    expect(guess([session('2026-12-21', sets('box-squat', 60, [5, 5]))])).toBe('strength')
  })

  it('tells easy from long runs by logged time', () => {
    expect(guess([session('2026-12-21', run(8, 50), { windowId: 'running' })])).toBe('easyRun')
    expect(guess([session('2026-12-21', run(12, 80), { windowId: 'running' })])).toBe('longRun')
  })

  it('uses km × pace when no time is logged', () => {
    // 12 km at 6:30/km = 78 min ≥ 75; at 5:00/km = 60 min.
    expect(guess([session('2026-12-21', run(12))])).toBe('longRun')
    expect(guess([session('2026-12-21', run(12))], { paceSecPerKm: 300 })).toBe('easyRun')
  })

  it('takes the hardest kind when there are several sessions', () => {
    expect(guess([session('2026-12-21', sets('box-squat', 60, [5])), session('2026-12-21', run(5, 30))])).toBe('easyRun')
  })

  it('makes the 2 days before the race carb-loading days, whatever was logged', () => {
    expect(guess([], { raceDate: '2026-12-23' })).toBe('carbLoad')
    expect(guess([], { raceDate: '2026-12-22' })).toBe('carbLoad')
    expect(guess([], { raceDate: '2026-12-24' })).toBe('rest')
    expect(guess([], { raceDate: '2026-12-21' })).toBe('rest') // race day itself
  })
})

describe('dailyTargets', () => {
  it('scales protein and carbs to body mass, rounded to 5 g', () => {
    const t = dailyTargets(79, 'rest', config)
    expect(t.proteinG).toEqual([125, 175])
    expect(t.carbsG).toEqual([235, 395])
    expect(t.proteinPerMealG).toEqual([30, 40])
    expect(t.fuelDuringGPerHour).toBeUndefined()
    expect(t.perKg).toBe(false)
  })

  it('raises carbs with training and adds fuel during long runs', () => {
    const order: DayType[] = ['rest', 'strength', 'longRun', 'carbLoad']
    const carbs = order.map((d) => dailyTargets(79, d, config).carbsG[0])
    expect(carbs).toEqual([...carbs].sort((a, b) => a - b))
    expect(dailyTargets(79, 'longRun', config).fuelDuringGPerHour).toEqual([30, 60])
    expect(dailyTargets(79, 'carbLoad', config).carbsG).toEqual([790, 950])
  })

  it('gives g/kg when body mass is unknown', () => {
    const t = dailyTargets(undefined, 'easyRun', config)
    expect(t.perKg).toBe(true)
    expect(t.proteinG).toEqual([1.6, 2.2])
    expect(t.carbsG).toEqual([5, 7])
  })
})

describe('mealsShareText', () => {
  const meal = (time: string, text: string): MealNote => ({ id: time, date: '2026-12-21', time, text })
  const label = (t: DayType) => t

  it('lists each day with its training, targets and meals in time order', () => {
    const text = mealsShareText(
      [
        { date: '2026-12-21', targets: dailyTargets(79, 'longRun', config), meals: [meal('12:30', 'pasta, chicken'), meal('08:00', '2 eggs, toast')] },
        { date: '2026-12-20', targets: dailyTargets(79, 'rest', config), meals: [] },
      ],
      79,
      label,
      config,
    )
    expect(text).toContain('estimate roughly')
    expect(text).toContain('79 kg')
    expect(text.indexOf('Sun 2026-12-20')).toBeLessThan(text.indexOf('Mon 2026-12-21 · longRun'))
    expect(text).toContain('protein 125–175 g')
    expect(text).toContain('30–60 g/h during runs over 75 min')
    expect(text.indexOf('08:00 2 eggs')).toBeLessThan(text.indexOf('12:30 pasta'))
    expect(text).toContain('- (no meals noted)')
  })

  it('works without a body mass', () => {
    const text = mealsShareText([{ date: '2026-12-21', targets: dailyTargets(undefined, 'rest', config), meals: [] }], undefined, label, config)
    expect(text).toContain('protein 1.6–2.2 g/kg')
    expect(text).not.toContain('undefined')
  })
})
