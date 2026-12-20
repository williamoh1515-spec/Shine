import { addDays, diffDays } from './dates'
import type { Goal, IsoDate, Milestone, MilestonePlan } from './models'
import type { ValuePoint } from './metrics'

export interface MilestoneInput {
  baseline: number
  target: number
  startDate: IsoDate
  /** Conservative expected gain per week, in the goal's unit. */
  weeklyRate: number
  /** Milestone values are rounded to this step (e.g. a 2.5 kg plate jump, 1 rep). */
  roundTo: number
  fractions: readonly number[]
  /** Value grows by this share per week instead of `weeklyRate` (see Goal.compoundStep). */
  compoundStep?: number
}

function daysToGain(gain: number, weeklyRate: number): number {
  if (weeklyRate <= 0) throw new Error('weeklyRate must be positive')
  return Math.ceil((Math.max(0, gain) / weeklyRate) * 7)
}

/** Days to go from one value to another: linear at `weeklyRate`, or compounding by `compoundStep`. */
export function daysBetweenValues(from: number, to: number, weeklyRate: number, compoundStep?: number): number {
  if (compoundStep !== undefined && compoundStep > 0 && from > 0) {
    const weeks = Math.log(Math.max(to, from) / from) / Math.log(1 + compoundStep)
    return Math.ceil(weeks * 7)
  }
  return daysToGain(to - from, weeklyRate)
}

/** How many weeks `current` is ahead (+) or behind (−) `projected` at the given pace. */
function weeksAhead(current: number, projected: number, weeklyRate: number, compoundStep?: number): number {
  if (compoundStep !== undefined && compoundStep > 0 && current > 0 && projected > 0) {
    return Math.log(current / projected) / Math.log(1 + compoundStep)
  }
  return (current - projected) / weeklyRate
}

function roundToStep(value: number, step: number): number {
  return step > 0 ? Math.round(value / step) * step : value
}

/** Splits the baseline→target gap into milestones with conservative projected dates. */
export function buildMilestones(input: MilestoneInput): Milestone[] {
  const { baseline, target, startDate, weeklyRate, roundTo, fractions, compoundStep } = input
  if (target <= baseline) {
    return [{ index: 0, fraction: 1, targetValue: target, targetDate: startDate }]
  }
  const gap = target - baseline
  const milestones: Milestone[] = []
  let previous = baseline
  for (const fraction of fractions) {
    const raw = fraction >= 1 ? target : roundToStep(baseline + gap * fraction, roundTo)
    const value = Math.min(target, raw)
    if (value <= previous) continue
    milestones.push({
      index: milestones.length,
      fraction,
      targetValue: value,
      targetDate: addDays(startDate, daysBetweenValues(baseline, value, weeklyRate, compoundStep)),
    })
    previous = value
  }
  return milestones
}

export function initialPlan(input: MilestoneInput): MilestonePlan {
  return {
    createdOn: input.startDate,
    reason: 'initial',
    fromValue: input.baseline,
    milestones: buildMilestones(input),
  }
}

export function activePlan(goal: Goal): MilestonePlan | undefined {
  return goal.plans[goal.plans.length - 1]
}

/** Value the plan expects on `date`, interpolated linearly between milestones. */
export function projectedValueOn(plan: MilestonePlan, date: IsoDate): number {
  const points: ValuePoint[] = [
    { date: plan.createdOn, value: plan.fromValue },
    ...plan.milestones.map((m) => ({ date: m.targetDate, value: m.targetValue })),
  ]
  const first = points[0]
  if (first === undefined || date <= first.date) return plan.fromValue
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    if (a === undefined || b === undefined) continue
    if (date <= b.date) {
      const span = diffDays(b.date, a.date)
      if (span <= 0) return b.value
      return a.value + ((b.value - a.value) * diffDays(date, a.date)) / span
    }
  }
  return points[points.length - 1]?.value ?? plan.fromValue
}

/** Remaining milestones re-dated from `today`, starting at the current value. */
export function replan(
  plan: MilestonePlan,
  currentValue: number,
  today: IsoDate,
  weeklyRate: number,
  reason: MilestonePlan['reason'],
  compoundStep?: number,
): MilestonePlan {
  return {
    createdOn: today,
    reason,
    fromValue: currentValue,
    milestones: plan.milestones
      .filter((m) => m.targetValue > currentValue)
      .map((m) => ({
        ...m,
        targetDate: addDays(today, daysBetweenValues(currentValue, m.targetValue, weeklyRate, compoundStep)),
      })),
  }
}

/**
 * Returns a new plan when actual progress is ≥ thresholdWeeks ahead of or behind the projection,
 * otherwise undefined. Never re-plans a finished goal.
 */
export function evaluateReplan(
  plan: MilestonePlan,
  currentValue: number,
  today: IsoDate,
  weeklyRate: number,
  thresholdWeeks: number,
  compoundStep?: number,
): MilestonePlan | undefined {
  const remaining = plan.milestones.filter((m) => m.targetValue > currentValue)
  if (remaining.length === 0 || weeklyRate <= 0) return undefined
  const weeksDiff = weeksAhead(currentValue, projectedValueOn(plan, today), weeklyRate, compoundStep)
  if (weeksDiff >= thresholdWeeks) return replan(plan, currentValue, today, weeklyRate, 'ahead', compoundStep)
  if (weeksDiff <= -thresholdWeeks) return replan(plan, currentValue, today, weeklyRate, 'behind', compoundStep)
  return undefined
}

export interface MilestoneStatus {
  milestone: Milestone
  /** Date of the first session that reached the milestone value. */
  hitOn?: IsoDate
}

/** Plans that set milestone values: the first one and every manual target change. */
const setsTargets = (p: MilestonePlan) => p.reason === 'initial' || p.reason === 'manual'

function statusesFor(basis: MilestonePlan, latest: MilestonePlan | undefined, history: ValuePoint[]): MilestoneStatus[] {
  return basis.milestones.map((m) => {
    const hit = history.find((p) => p.value >= m.targetValue)
    // Later re-plans (ahead/behind/missed) only move dates; match by index.
    const redated = latest?.milestones.find((pm) => pm.index === m.index)
    return { milestone: redated ?? m, hitOn: hit?.date }
  })
}

/**
 * Milestones toward the current target (from the latest plan that set targets), with dates from
 * the newest plan and the date each was first reached.
 */
export function milestoneStatuses(goal: Goal, history: ValuePoint[]): MilestoneStatus[] {
  const basisIndex = goal.plans.findLastIndex(setsTargets)
  const basis = goal.plans[basisIndex]
  if (basis === undefined) return []
  const latest = goal.plans.at(-1)
  return statusesFor(basis, latest, history)
}

/** Every milestone ever reached for this goal, including ones planned before a target change. */
export function earnedMilestoneDates(goal: Goal, history: ValuePoint[]): IsoDate[] {
  const byValue = new Map<number, IsoDate>()
  for (const plan of goal.plans.filter(setsTargets)) {
    for (const s of statusesFor(plan, undefined, history)) {
      if (s.hitOn !== undefined && !byValue.has(s.milestone.targetValue)) byValue.set(s.milestone.targetValue, s.hitOn)
    }
  }
  return [...byValue.values()]
}
