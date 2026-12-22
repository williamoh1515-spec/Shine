import type { Exercise } from './models'
import type { PlanItem } from './plans'

// Rest between sets of a plan day: what comes next, and how long to rest before it.

export interface RestConfig {
  /** Heavy main lifts, seconds. */
  mainSec: number
  /** Other loaded strength work. */
  loadedSec: number
  /** Holds and bodyweight work. */
  lightSec: number
  /** After a superset round. */
  supersetSec: number
  /** Walking from one superset exercise to the other. */
  changeoverSec: number
}

/** One exercise of the day: its plan item, exercise, and progress in sets. */
export interface RestItem {
  item: PlanItem
  exercise: Exercise
  sets: number
  setsDone: number
}

export interface NextStep {
  index: number
  /** 1-based. */
  set: number
  restSec: number
}

const group = (item: PlanItem) => item.superset?.slice(0, -1)
const open = (i: RestItem) => i.setsDone < i.sets

function restSec(items: RestItem[], index: number, config: RestConfig): number {
  const { item, exercise } = items[index]!
  if (item.main) return config.mainSec
  const letter = group(item)
  if (letter !== undefined && items.filter((i) => group(i.item) === letter).length > 1) return config.supersetSec
  return exercise.progressionModel === 'strength' && exercise.loadType !== 'bodyweight' ? config.loadedSec : config.lightSec
}

/**
 * The next set after one of exercise `index` (already counted in `setsDone`). Supersets alternate;
 * a finished exercise leads to the next unfinished one, wrapping round to any that were skipped.
 * Undefined when every set is done.
 */
export function nextStep(items: RestItem[], index: number, config: RestConfig): NextStep | undefined {
  const current = items[index]
  if (current === undefined) return undefined
  const letter = group(current.item)
  const rest = restSec(items, index, config)

  const partners = items.flatMap((x, i) => ((letter === undefined ? i === index : group(x.item) === letter) && open(x) ? [i] : []))
  if (partners.length > 0) {
    const next = partners.reduce((a, b) => (items[b]!.setsDone < items[a]!.setsDone ? b : a))
    const behind = items[next]!.setsDone < current.setsDone
    return { index: next, set: items[next]!.setsDone + 1, restSec: next !== index && behind ? config.changeoverSec : rest }
  }

  const order = items.map((_, k) => (index + 1 + k) % items.length)
  const next = order.find((i) => open(items[i]!))
  return next === undefined ? undefined : { index: next, set: items[next]!.setsDone + 1, restSec: rest }
}
