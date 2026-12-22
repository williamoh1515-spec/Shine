import type { KneeConfig } from '../config/knee.config'
import type { ProgressionConfig } from '../config/progression.config'
import type { ProgressionModifier } from './checkIn'
import { addDays, diffDays, weekStart } from './dates'
import { kneeAfterRun } from './knee'
import type { IsoDate, KneeCheck, Session } from './models'
import { longestRunDistanceSince } from './progression/running'

// A dated training block towards a race: phases of weeks, a long-run ladder, easier weeks,
// a taper and a checkpoint. Distances in metres. Week numbers are 1-based.

export interface BlockPhase {
  id: string
  title: string
  weeks: number
  /** build: the long run steps up each week; taper: volume comes down before the race week. */
  kind: 'build' | 'taper'
  runsPerWeek: number
  /** Planned length of each run that isn't the long run. */
  shortRunM: number
  /** Strength plan to follow during this phase. */
  planId?: string
  note: string
}

export interface BlockTemplate {
  id: string
  name: string
  raceDistanceM: number
  /** Long run grows by this share per week (kept under the single-run cap). */
  longRunStep: number
  /** Upper bound for the peak long run. */
  maxLongRunM: number
  /** Planned weekly total grows by at most this share over the last full week. */
  weeklyIncreaseCap: number
  /** Every Nth week is easier. */
  downWeekEvery: number
  /** Shorter runs in an easier week, as a share of normal. */
  downWeekShortFactor: number
  phases: BlockPhase[]
  /** Taper weeks before the race week: shares of the peak long run and of the last short run. */
  taper: { longRunFactors: number[]; shortRunFactors: number[] }
  raceWeek: { easyRuns: number; shortRunM: number }
  checkpoint: { week: number; longRunM: number; recoveryDays: number; fallback: string }
}

/** The block a person is following (stored in meta). */
export interface ActiveBlock {
  templateId: string
  startDate: IsoDate
  raceDate: IsoDate
  /** Longest recent run when the block started: the base of the long-run ladder. */
  baselineLongRunM: number
  goalId: string
}

export type BlockWeekKind = 'build' | 'down' | 'taper' | 'race'

export interface BlockWeek {
  week: number
  start: IsoDate
  phaseId: string
  kind: BlockWeekKind
  runs: number
  longRunM: number
  shortRunM: number
  totalM: number
}

const round100 = (m: number) => Math.round(m / 100) * 100
const floor100 = (m: number) => Math.floor(m / 100) * 100

export const totalWeeks = (t: BlockTemplate) => t.phases.reduce((n, p) => n + p.weeks, 0)
const buildWeeks = (t: BlockTemplate) => t.phases.filter((p) => p.kind === 'build').reduce((n, p) => n + p.weeks, 0)

/** Monday of week 1, so that the last week ends on the race day's week. */
export function blockStartFor(t: BlockTemplate, raceDate: IsoDate): IsoDate {
  return addDays(weekStart(raceDate), -7 * (totalWeeks(t) - 1))
}

/** Longest long run the ladder reaches from this baseline by the end of the build phases. */
export function peakLongRunM(t: BlockTemplate, baselineM: number): number {
  return round100(Math.min(t.maxLongRunM, baselineM * (1 + t.longRunStep) ** buildWeeks(t)))
}

/** The whole block as planned from the baseline long run. */
export function planBlock(t: BlockTemplate, startDate: IsoDate, baselineM: number): BlockWeek[] {
  const peak = peakLongRunM(t, baselineM)
  const weeks: BlockWeek[] = []
  let week = 0
  let lastFullTotal: number | undefined
  let lastShort = 0
  for (const phase of t.phases) {
    for (let i = 0; i < phase.weeks; i++) {
      week++
      const start = addDays(startDate, 7 * (week - 1))
      const others = Math.max(0, phase.runsPerWeek - 1)
      if (phase.kind === 'build') {
        const longRunM = round100(Math.min(peak, baselineM * (1 + t.longRunStep) ** week))
        const down = week % t.downWeekEvery === 0
        // An easier week shortens what was actually planned the week before (which the weekly cap may
        // already have cut), so it is always lighter than that week.
        let short = down ? Math.min(phase.shortRunM, lastShort || phase.shortRunM) * t.downWeekShortFactor : phase.shortRunM
        if (!down && lastFullTotal !== undefined && others > 0) {
          const cap = lastFullTotal * (1 + t.weeklyIncreaseCap)
          if (longRunM + others * short > cap) short = Math.max(0, (cap - longRunM) / others)
        }
        const shortRunM = floor100(short)
        const totalM = longRunM + others * shortRunM
        if (!down) lastFullTotal = totalM
        lastShort = shortRunM
        weeks.push({ week, start, phaseId: phase.id, kind: down ? 'down' : 'build', runs: phase.runsPerWeek, longRunM, shortRunM, totalM })
      } else if (i === phase.weeks - 1) {
        const runs = t.raceWeek.easyRuns + 1
        const totalM = t.raceDistanceM + t.raceWeek.easyRuns * t.raceWeek.shortRunM
        weeks.push({ week, start, phaseId: phase.id, kind: 'race', runs, longRunM: t.raceDistanceM, shortRunM: t.raceWeek.shortRunM, totalM })
      } else {
        const longRunM = round100(peak * (t.taper.longRunFactors[i] ?? 1))
        const shortRunM = floor100(lastShort * (t.taper.shortRunFactors[i] ?? 1))
        weeks.push({ week, start, phaseId: phase.id, kind: 'taper', runs: phase.runsPerWeek, longRunM, shortRunM, totalM: longRunM + others * shortRunM })
      }
    }
  }
  return weeks
}

/** 1-based week of the block that contains `today` (0 or less: not started; > length: finished). */
export function blockWeekNumber(startDate: IsoDate, today: IsoDate): number {
  return Math.floor(diffDays(today, startDate) / 7) + 1
}

export function phaseOf(t: BlockTemplate, week: number): BlockPhase | undefined {
  let end = 0
  for (const p of t.phases) {
    end += p.weeks
    if (week <= end) return p
  }
  return undefined
}

export type BlockAction = 'notStarted' | BlockWeekKind | 'repeat' | 'regress' | 'finished'

export interface BlockWeekPrescription {
  /** Week shown: this week, or week 1 before the start. */
  week: number
  planned?: BlockWeek
  phase?: BlockPhase
  action: BlockAction
  runs: number
  longRunM: number
  shortRunM: number
  /** Longest logged run of the lookback window (or the block's baseline when none has a distance). */
  longest30M: number
  /** No single run above this (longest of the lookback window + the single-run cap). */
  capM: number
}

export interface BlockWeekInput {
  template: BlockTemplate
  block: ActiveBlock
  weeks: BlockWeek[]
  /** Sessions of the running window. */
  sessions: Session[]
  exerciseId: string
  modifier: ProgressionModifier
  running: ProgressionConfig['running']
  today: IsoDate
}

/**
 * This week's runs: the planned week, held back by what was actually run. The long run never goes
 * past the longest logged run of the last 30 days + the block's step, nor past the single-run cap.
 */
export function blockWeekPrescription(input: BlockWeekInput): BlockWeekPrescription {
  const { template: t, block, weeks, modifier, running, today } = input
  const number = blockWeekNumber(block.startDate, today)
  const logged = longestRunDistanceSince(input.sessions, input.exerciseId, addDays(today, -running.lookbackDays), today)
  const longest30M = logged ?? block.baselineLongRunM
  const capM = floor100(longest30M * (1 + running.maxSingleRunIncrease))
  const base = { longest30M, capM }

  if (number > weeks.length) return { ...base, week: number, action: 'finished', runs: 0, longRunM: 0, shortRunM: 0 }
  const planned = weeks[Math.max(1, number) - 1]
  if (planned === undefined) return { ...base, week: number, action: 'finished', runs: 0, longRunM: 0, shortRunM: 0 }
  const common = { ...base, week: planned.week, planned, phase: phaseOf(t, planned.week), runs: planned.runs }

  if (number < 1) return { ...common, action: 'notStarted', longRunM: planned.longRunM, shortRunM: planned.shortRunM }
  if (planned.kind === 'race') return { ...common, action: 'race', longRunM: planned.longRunM, shortRunM: planned.shortRunM }
  if (modifier.paused) {
    // Pain: only short easy runs until a pain-free session.
    const easy = Math.min(planned.shortRunM, longest30M)
    return { ...common, action: 'regress', longRunM: easy, shortRunM: easy }
  }
  if (modifier.lighterLoad || modifier.hold || modifier.suggestDeload) {
    return { ...common, action: 'repeat', longRunM: Math.min(planned.longRunM, longest30M), shortRunM: planned.shortRunM }
  }
  const ladder = round100(longest30M * (1 + t.longRunStep))
  return { ...common, action: planned.kind, longRunM: Math.min(planned.longRunM, ladder, capM), shortRunM: planned.shortRunM }
}

export interface CheckpointStatus {
  week: number
  longRunM: number
  /** Last day of the checkpoint week. */
  due: IsoDate
  state: 'upcoming' | 'waiting' | 'unscored' | 'passed' | 'missed'
  /** Longest run logged since the block started. */
  bestM: number
  passedOn?: IsoDate
  fallback: string
}

/**
 * The go / no-go check: a long run of at least the checkpoint distance, with no pain reported in
 * the recovery days after it (any window) and, when the knee is tracked, a morning score in those
 * days back at the usual level. Until then the state is "waiting"; without a score, "unscored".
 */
export function checkpointStatus(
  t: BlockTemplate,
  block: ActiveBlock,
  runningSessions: Session[],
  allSessions: Session[],
  exerciseId: string,
  today: IsoDate,
  knee?: { checks: KneeCheck[]; config: KneeConfig },
): CheckpointStatus {
  const cp = t.checkpoint
  const due = addDays(block.startDate, 7 * cp.week - 1)
  const runs = runningSessions
    .filter((s) => s.date >= block.startDate && s.date <= today)
    .flatMap((s) => s.setLogs.filter((l) => l.exerciseId === exerciseId && l.distanceM !== undefined).map((l) => ({ date: s.date, kneePain: s.kneePain, m: l.distanceM ?? 0 })))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const bestM = runs.reduce((best, r) => Math.max(best, r.m), 0)
  const base = { week: cp.week, longRunM: cp.longRunM, due, bestM, fallback: cp.fallback }
  let waiting = false
  let unscored = false
  for (const run of runs.filter((r) => r.m >= cp.longRunM)) {
    const pain = allSessions.some((s) => s.painFlag === true && s.date >= run.date && diffDays(s.date, run.date) <= cp.recoveryDays)
    if (pain) continue
    const reaction = knee === undefined ? 'fine' : kneeAfterRun(run, knee.checks, cp.recoveryDays, knee.config)
    const since = diffDays(today, run.date)
    if (reaction === 'reacted') continue
    if (since < cp.recoveryDays || (reaction === 'unscored' && since === cp.recoveryDays)) waiting = true
    else if (reaction === 'unscored') unscored = true
    else return { ...base, state: 'passed', passedOn: run.date }
  }
  if (waiting) return { ...base, state: 'waiting' }
  if (unscored) return { ...base, state: 'unscored' }
  return { ...base, state: today > due ? 'missed' : 'upcoming' }
}

/** Pace (seconds per km) of the most recent run logged with both distance and time. */
export function recentPaceSecPerKm(sessions: Session[], exerciseId: string): number | undefined {
  const latest = [...sessions]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .flatMap((s) => s.setLogs)
    .find((l) => l.exerciseId === exerciseId && (l.distanceM ?? 0) > 0 && (l.durationSec ?? 0) > 0)
  return latest === undefined ? undefined : (latest.durationSec ?? 0) / ((latest.distanceM ?? 1) / 1000)
}
