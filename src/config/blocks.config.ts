import type { BlockTemplate } from '../domain/block'

// Dated training blocks towards a race. Distances in metres.
//
// Sources and how sure we are:
// - Long-run step 9%/week: the single-run study in progression.config.ts (running) found injury risk
//   rose when one run was >10% longer than the longest of the previous 30 days; its authors call ~5%
//   safer. 9% keeps every week under the 10% line and fits a first marathon into 20 weeks — a
//   deliberate trade-off chosen for this block (2026-12-20), not a new general default.
// - Weekly total ≤ +10% over the last full week: the classic "10% rule", a conservative heuristic
//   rather than hard science, used as a cap.
// - Easier week every 4th (shorter runs −25%): common periodisation practice, not trial evidence.
//   The long run keeps stepping, because the single-run cap already limits it.
// - Taper: ~2 weeks of reduced volume (−40–60%) with intensity kept (Bosquet et al. 2007 meta-analysis).
// - Checkpoint: own heuristic. A ~16 km long run with the knee settled two days later suggests the
//   full distance is realistic; otherwise the half marathon of the same race weekend is the target.
// - Peak long run capped at 32 km (~3 h), a usual ceiling in first-marathon plans.

export const marathonBlock: BlockTemplate = {
  id: 'marathon-20',
  name: 'Marathon · 20 weeks, knee first',
  raceDistanceM: 42195,
  longRunStep: 0.09,
  maxLongRunM: 32000,
  weeklyIncreaseCap: 0.1,
  downWeekEvery: 4,
  downWeekShortFactor: 0.75,
  phases: [
    {
      id: 'knee-base',
      title: 'Knee and tendon base',
      weeks: 6,
      kind: 'build',
      runsPerWeek: 3,
      shortRunM: 5000,
      planId: 'knee-base',
      note: 'Three leg-strength days a week; every run at chat pace.',
    },
    {
      id: 'base',
      title: 'Base',
      weeks: 6,
      kind: 'build',
      runsPerWeek: 4,
      shortRunM: 5000,
      planId: 'knee-base',
      note: 'Strength twice a week (days A and B). Six relaxed strides at the end of one run. Pogo hops start if the knee has been calm.',
    },
    {
      id: 'specific',
      title: 'Marathon-specific',
      weeks: 5,
      kind: 'build',
      runsPerWeek: 4,
      shortRunM: 6500,
      planId: 'knee-base',
      note: 'One run a week with blocks at goal race pace. Strength 1–2 times a week, fewer sets, still heavy.',
    },
    {
      id: 'taper',
      title: 'Taper',
      weeks: 3,
      kind: 'taper',
      runsPerWeek: 4,
      shortRunM: 5000,
      note: 'Less running, keep a little pace. Last heavy leg session 10 days before the race. Race plan: run-walk from the start.',
    },
  ],
  taper: { longRunFactors: [0.7, 0.45], shortRunFactors: [0.8, 0.6] },
  raceWeek: { easyRuns: 2, shortRunM: 4000 },
  checkpoint: { week: 12, longRunM: 16000, recoveryDays: 2, fallback: 'half marathon' },
}

export const blockTemplates: BlockTemplate[] = [marathonBlock]
export const blockTemplatesById: Record<string, BlockTemplate> = Object.fromEntries(blockTemplates.map((t) => [t.id, t]))
