import type { DayType, EvidenceLevel } from '../config/nutrition.config'
import type { BlockAction, CheckpointStatus } from '../domain/block'
import type { ProgressionModifier } from '../domain/checkIn'
import type { KneeLevel, KneeReason } from '../domain/knee'
import type { Exercise, FatigueTag, GoalMetric, IssueType, LoadType, MilestonePlan, ProgressionModel, Technique } from '../domain/models'
import type { GoalSuggestion } from '../domain/naturalPace'
import type { PriorBasis } from '../domain/priors'
import type { StrengthAction, StrengthNote } from '../domain/progression/strength'

// Display formatting lives in the UI layer. Storage stays kg / metres / seconds.

const oneDecimal = (n: number) => (Math.round(n * 10) / 10).toString()

/** 95 → "1:35", 1800 → "30 min", 1830 → "30:30". */
export function formatDuration(sec: number): string {
  const s = Math.round(sec)
  if (s < 600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  if (s % 60 === 0) return `${s / 60} min`
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function formatMetric(metric: GoalMetric, value: number): string {
  switch (metric) {
    case 'oneRepMaxKg':
    case 'workingLoadKg':
      return `${oneDecimal(value)} kg`
    case 'maxReps':
      return `${Math.round(value)} reps`
    case 'maxDurationSec':
      return value < 600 ? `${Math.round(value)} s` : formatDuration(value)
    case 'distanceM':
      return `${oneDecimal(value / 1000)} km`
  }
}

export function metricLabel(metric: GoalMetric): string {
  switch (metric) {
    case 'oneRepMaxKg':
      return 'Estimated 1RM'
    case 'workingLoadKg':
      return 'Working load'
    case 'maxReps':
      return 'Best set (reps)'
    case 'maxDurationSec':
      return 'Longest (time)'
    case 'distanceM':
      return 'Distance'
  }
}

/** Unit the user types for a metric; duration is seconds for holds, minutes for runs. */
export function metricInputUnit(metric: GoalMetric, model: ProgressionModel | undefined): { label: string; factor: number } {
  switch (metric) {
    case 'distanceM':
      return { label: 'km', factor: 1000 }
    case 'maxDurationSec':
      return model === 'running' ? { label: 'min', factor: 60 } : { label: 'seconds', factor: 1 }
    case 'maxReps':
      return { label: 'reps', factor: 1 }
    case 'oneRepMaxKg':
      return { label: 'kg (est. 1RM)', factor: 1 }
    case 'workingLoadKg':
      return { label: 'kg', factor: 1 }
  }
}

/** "+0.8 kg/week", "+0.5 reps/week", "+1 min/week", "+5 s/week", "+2 km/week". */
export function formatPerWeek(metric: GoalMetric, perWeek: number, model: ProgressionModel | undefined): string {
  const sign = perWeek < 0 ? '−' : '+'
  const v = Math.abs(perWeek)
  switch (metric) {
    case 'oneRepMaxKg':
    case 'workingLoadKg':
      return `${sign}${oneDecimal(v)} kg/week`
    case 'maxReps':
      return `${sign}${oneDecimal(v)} reps/week`
    case 'maxDurationSec':
      return model === 'running' ? `${sign}${oneDecimal(v / 60)} min/week` : `${sign}${oneDecimal(v)} s/week`
    case 'distanceM':
      return `${sign}${oneDecimal(v / 1000)} km/week`
  }
}

const levelText = { novice: 'newer', intermediate: 'intermediate', advanced: 'advanced' } as const

export const priorBasisText: Record<PriorBasis, string> = {
  research: 'research-based',
  extrapolated: 'estimated from related lifts',
  heuristic: 'rule of thumb',
}

/** One line explaining where a suggested target comes from. */
export function paceNote(metric: GoalMetric, s: GoalSuggestion): string {
  const gain = `+${formatMetric(metric, s.expectedGain)} in ${s.horizonWeeks} weeks`
  const who = s.level ? ` for a ${levelText[s.level]} lifter` : ''
  const mine = s.personal ? ', adjusted to your own logged pace' : ''
  return `Expected pace${who}: about ${gain} (${priorBasisText[s.basis]}${mine}). The goal is set at that pace: a push, but reachable.`
}

export const metricOptionText: Record<GoalMetric, string> = {
  oneRepMaxKg: 'Estimated 1RM (kg)',
  workingLoadKg: 'Load for N reps (kg)',
  maxReps: 'Max reps in a set',
  maxDurationSec: 'Longest time',
  distanceM: 'Longest distance',
}

export const modelText: Record<ProgressionModel, string> = {
  strength: 'Strength (sets × reps with load)',
  repsEndurance: 'Max reps (bodyweight)',
  timed: 'Timed hold / carry',
  running: 'Running (easy, by time)',
  cycling: 'Cycling',
  custom: 'Other',
}

export const loadTypeText: Record<LoadType, string> = {
  plates: 'Barbell / plates',
  kettlebell: 'One kettlebell',
  kettlebellPair: 'Two kettlebells',
  addedLoad: 'Bodyweight + added kg',
  bodyweight: 'Bodyweight only',
}

export const fatigueTagText: Record<FatigueTag, string> = {
  pull: 'Pulling',
  push: 'Pushing',
  grip: 'Grip / fingers',
  shoulder: 'Shoulders',
  legs: 'Legs',
  posteriorChain: 'Posterior chain',
  core: 'Core',
}

export const techniqueText: Record<Technique, string> = {
  tempo: '3 s lowering (slow eccentric)',
  pause: '2 s pause at the bottom',
  range: 'bigger range (e.g. deficit)',
}

/** '3-0-3' → 'Tempo 3 s down · 0 s pause · 3 s up'. Anything else is shown as given. */
export function tempoText(tempo: string): string {
  const parts = tempo.split('-')
  if (parts.length !== 3) return `Tempo ${tempo}`
  const [down, pause, up] = parts
  return `Tempo: ${down} s down · ${pause} s pause · ${up} s up`
}

/** Knee bend to stay within (0° = straight). */
export function kneeRangeText([least, most]: [number, number]): string {
  return least === 0 ? `Knee bend up to ${most}°` : `Knee bend between ${least}° and ${most}° only`
}

export function formatKg(kg: number): string {
  return `${oneDecimal(kg)} kg`
}

export const blockActionText: Record<BlockAction, string> = {
  notStarted: 'Starts next Monday. Week 1 will look like this:',
  build: 'Build week: the long run steps up a little',
  down: 'Easier week: shorter runs, the long run still steps up',
  taper: 'Taper: less running so you start the race fresh',
  race: 'Race week: two short easy runs, then the race',
  repeat: 'Repeat week: no step up this time',
  regress: 'Pain reported → only short easy runs until it settles',
  finished: 'Block finished',
}

export const checkpointText: Record<CheckpointStatus['state'], string> = {
  upcoming: 'Still to do',
  waiting: 'Done, now waiting two days to see how the knee reacts',
  unscored: 'Distance done, but no knee score in the two mornings after. It only counts if the knee really was back to normal',
  passed: 'Passed: go for the full distance',
  missed: 'Not reached in time',
}

/** Stopwatch display: 65 400 ms → "01:05", 3 725 000 ms → "1:02:05". */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

/** 375 s/km → "6:15/km". */
export function formatPace(secPerKm: number): string {
  const s = Math.round(secPerKm)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}/km`
}

export function formatKm(m: number): string {
  return `${oneDecimal(m / 1000)} km`
}

export function formatDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  if (y === undefined || m === undefined || d === undefined) return date
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export function exerciseName(id: string, exercisesById: Record<string, Exercise>): string {
  return exercisesById[id]?.name ?? id
}

export const strengthActionText: Record<StrengthAction, string> = {
  start: 'Starting load: find your groove',
  increaseLoad: 'All sets hit the top of the range → add weight',
  addReps: 'Same weight, aim for one more rep per set',
  ladder: 'Top of the range reached, but the next weight is too big a jump → make it harder another way',
  deload: 'Deload: same weight, fewer sets, let your body catch up',
  stallReset: 'Stalled 3 sessions → drop ~10% and build back',
  lighter: 'Felt too hard → lighter this time',
  hold: 'Knee signal is amber → repeat last time, no step up',
  regress: 'Pain reported → progression paused, easier variation',
}

export const strengthNoteText: Record<StrengthNote, string> = {
  rirMissing: 'Tip: log RIR (reps in reserve) so the advice can be more precise.',
  lowFeeling: 'Your recent sessions felt rough. Recovery first.',
  plannedDeload: 'Planned deload: it has been a while since the last one.',
  zeroBaseline: 'No baseline yet: do a test session to calibrate loads.',
  bigJump: 'Big jump to the next weight: start at the bottom of the rep range.',
  heavierEquipment: 'You have outgrown your heaviest weight here: a heavier kettlebell (or a harder variation) is next.',
}

export const issueLabels: Record<IssueType, { title: string; icon: string; effect: string }> = {
  pain: {
    icon: '🩹',
    title: 'Pain or discomfort',
    effect: 'Progression is paused for this window and an easier variation is suggested. No XP or streak lost.',
  },
  tooHard: {
    icon: '🥵',
    title: 'Too hard',
    effect: 'Next session uses a lighter load (about −10%) or steps back in the cycle.',
  },
  tooEasy: {
    icon: '😎',
    title: 'Too easy',
    effect: 'The next progression step is unlocked.',
  },
  missedSessions: {
    icon: '📆',
    title: 'Missed sessions',
    effect: 'Milestone dates are re-planned from today. No guilt.',
  },
  plateau: {
    icon: '🧱',
    title: 'Stuck / plateau',
    effect: 'A deload is suggested, then build back up (or swap the variation).',
  },
}

export const kneeLevelText: Record<KneeLevel, { title: string; effect: string }> = {
  green: { title: '🟢 Knee fine.', effect: 'Train as planned.' },
  amber: { title: '🟠 Hold.', effect: 'Repeat your last runs and leg weights, no step up.' },
  red: { title: '🔴 Step back.', effect: 'Short easy runs, lighter and easier leg exercises (higher box, smaller knee bend). If it lasts, ask your physio.' },
}

export const kneeReasonText: Record<KneeReason, string> = {
  noData: '',
  calm: '',
  sessionModerate: 'Your last session hurt a bit more than the green limit.',
  sessionHigh: 'Your last session hurt too much.',
  morningWorse: 'The knee was worse than usual in the morning.',
  notSettled: 'The knee was worse in the morning and did not settle.',
  rising: 'Pain has gone up three sessions in a row.',
}

export function activeAdjustments(m: ProgressionModifier): string[] {
  const out: string[] = []
  if (m.kneeStepBack) out.push(`${kneeLevelText.red.title} ${kneeLevelText.red.effect}`)
  else if (m.paused) out.push(issueLabels.pain.effect)
  if (m.hold) out.push(`${kneeLevelText.amber.title} ${kneeLevelText.amber.effect}`)
  if (m.lighterLoad) out.push(issueLabels.tooHard.effect)
  if (m.forceProgress) out.push(issueLabels.tooEasy.effect)
  if (m.suggestDeload) out.push(issueLabels.plateau.effect)
  return out
}

export const replanReasonText: Record<MilestonePlan['reason'], string> = {
  initial: 'Initial plan',
  ahead: 'Re-planned: you were ahead of schedule 🚀',
  behind: 'Re-planned: dates moved to stay realistic',
  missedSessions: 'Re-planned after missed sessions',
  manual: 'Re-planned manually',
}

/** Kind of training day, for nutrition targets. */
export const dayTypeText: Record<DayType, string> = {
  rest: 'Rest day',
  strength: 'Strength day',
  easyRun: 'Easy run day',
  longRun: 'Long run day',
  carbLoad: 'Carb loading (race in 1–2 days)',
}

export const evidenceLevelText: Record<EvidenceLevel, string> = {
  strong: '✅ Strong',
  moderate: '🟡 Moderate',
  weak: '⚪ Weak',
}
