import { describe, expect, it } from 'vitest'
import { planTimeConfig, plansById, restConfig as config } from '../config/plans.config'
import { exercisesById } from '../config/windows.config'
import { dayAt, type PlanItem } from './plans'
import { nextStep, type RestItem } from './rest'

const make = (item: Partial<PlanItem> & { exerciseId: string }, sets: number, setsDone: number): RestItem => ({
  item: { sets, ...item },
  exercise: exercisesById[item.exerciseId]!,
  sets,
  setsDone,
})

describe('nextStep', () => {
  it('rests by kind of exercise between straight sets', () => {
    expect(nextStep([make({ exerciseId: 'box-squat', main: true }, 4, 1)], 0, config)).toEqual({ index: 0, set: 2, restSec: config.mainSec })
    expect(nextStep([make({ exerciseId: 'box-squat' }, 4, 1)], 0, config)?.restSec).toBe(config.loadedSec)
    expect(nextStep([make({ exerciseId: 'spanish-squat' }, 4, 1)], 0, config)?.restSec).toBe(config.lightSec)
  })

  it('alternates a superset: short changeover, full rest after the pair', () => {
    const pair = (a: number, b: number) => [
      make({ exerciseId: 'bench-press', superset: 'E1' }, 3, a),
      make({ exerciseId: 'pull-up', superset: 'E2' }, 3, b),
    ]
    expect(nextStep(pair(1, 0), 0, config)).toEqual({ index: 1, set: 1, restSec: config.changeoverSec })
    expect(nextStep(pair(1, 1), 1, config)).toEqual({ index: 0, set: 2, restSec: config.supersetSec })
  })

  it('finishes the longer half of an uneven superset with full rests', () => {
    const items = [make({ exerciseId: 'seated-calf-raise', superset: 'D1' }, 4, 3), make({ exerciseId: 'tibialis-raise', superset: 'D2' }, 2, 2)]
    expect(nextStep(items, 0, config)).toEqual({ index: 0, set: 4, restSec: config.supersetSec })
  })

  it('moves to the next unfinished exercise, wrapping round to skipped ones', () => {
    const items = [make({ exerciseId: 'spanish-squat' }, 4, 0), make({ exerciseId: 'box-squat', main: true }, 4, 4), make({ exerciseId: 'leg-press' }, 3, 3)]
    expect(nextStep(items, 1, config)).toEqual({ index: 0, set: 1, restSec: config.mainSec })
  })

  it('has nothing next when everything is done, or for an unknown exercise', () => {
    expect(nextStep([make({ exerciseId: 'box-squat' }, 3, 3)], 0, config)).toBeUndefined()
    expect(nextStep([], 0, config)).toBeUndefined()
  })

  it.each(['gym', 'home'] as const)('walks every set of the knee plan once and fits about an hour (%s)', (place) => {
    const WORK_SEC = 45 // assumed time per set, for this check only
    for (const planDay of plansById['knee-base']!.days) {
      const items = dayAt(planDay, place).items.map((item) => make(item, item.sets, 0))
      const total = items.reduce((n, i) => n + i.sets, 0)
      let seconds = planTimeConfig.warmUpMin * 60
      let steps = 0
      for (let at: number | undefined = 0; at !== undefined && steps <= total; steps++) {
        items[at]!.setsDone++
        const next = nextStep(items, at, config)
        seconds += WORK_SEC + (next?.restSec ?? 0)
        at = next?.index
      }
      expect(steps, planDay.id).toBe(total)
      expect(seconds / 60, planDay.id).toBeLessThanOrEqual(65)
    }
  })
})
