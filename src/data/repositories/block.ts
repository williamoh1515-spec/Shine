import { blockTemplatesById } from '../../config/blocks.config'
import { progressionConfig } from '../../config/progression.config'
import { exercisesById } from '../../config/windows.config'
import { blockStartFor, peakLongRunM, type ActiveBlock } from '../../domain/block'
import { createGoal } from '../../domain/goals'
import type { IsoDate } from '../../domain/models'
import { db, newId, type ShineDb } from '../db'

const ACTIVE_BLOCK_KEY = 'activeBlock'
const ACTIVE_PLAN_KEY = 'activePlan'
/** The running exercise the block's long runs are logged on. */
export const BLOCK_RUN_EXERCISE = 'run'
const RUNNING_WINDOW = 'running'

export async function getActiveBlock(database: ShineDb = db): Promise<ActiveBlock | null> {
  const value = (await database.meta.get(ACTIVE_BLOCK_KEY))?.value
  if (typeof value !== 'object' || value === null) return null
  const v = value as Record<string, unknown>
  const ok =
    typeof v.templateId === 'string' &&
    typeof v.startDate === 'string' &&
    typeof v.raceDate === 'string' &&
    typeof v.goalId === 'string' &&
    typeof v.baselineLongRunM === 'number' &&
    Number.isFinite(v.baselineLongRunM) &&
    v.baselineLongRunM > 0
  if (!ok || blockTemplatesById[v.templateId as string] === undefined) return null
  return {
    templateId: v.templateId as string,
    startDate: v.startDate as string,
    raceDate: v.raceDate as string,
    goalId: v.goalId as string,
    baselineLongRunM: v.baselineLongRunM as number,
  }
}

export interface StartBlockInput {
  templateId: string
  raceDate: IsoDate
  /** Longest run of the last few weeks, metres. */
  baselineLongRunM: number
  today: IsoDate
}

/**
 * Starts a block: a running goal for the peak long run (milestone dates on the block's weekly
 * ladder), the block itself, and the first phase's strength plan if no plan is being followed.
 */
export async function startBlock(input: StartBlockInput, database: ShineDb = db): Promise<ActiveBlock> {
  const template = blockTemplatesById[input.templateId]
  const exercise = exercisesById[BLOCK_RUN_EXERCISE]
  if (template === undefined || exercise === undefined) throw new Error(`Unknown block ${input.templateId}`)
  if (!(input.baselineLongRunM > 0)) throw new Error('The longest recent run must be above 0')
  const startDate = blockStartFor(template, input.raceDate)
  const peak = peakLongRunM(template, input.baselineLongRunM)
  const goal = createGoal(
    {
      id: newId('goal'),
      windowId: RUNNING_WINDOW,
      exercise,
      title: `Long run ${peak / 1000} km (${template.name})`,
      metric: 'distanceM',
      baseline: input.baselineLongRunM,
      baselineSource: 'manual',
      target: peak,
      startDate,
      sessionsPerWeek: template.phases[0]?.runsPerWeek ?? 3,
      compoundStep: template.longRunStep,
    },
    progressionConfig,
  )
  const active: ActiveBlock = {
    templateId: template.id,
    startDate,
    raceDate: input.raceDate,
    baselineLongRunM: input.baselineLongRunM,
    goalId: goal.id,
  }
  const planId = template.phases[0]?.planId
  await database.transaction('rw', database.meta, database.goals, async () => {
    await database.goals.put(goal)
    await database.meta.put({ key: ACTIVE_BLOCK_KEY, value: active })
    if (planId !== undefined && !(await database.meta.get(ACTIVE_PLAN_KEY))) {
      await database.meta.put({ key: ACTIVE_PLAN_KEY, value: { planId, startedOn: input.today } })
    }
  })
  return active
}

/** Stops following the block. Its goal and logged runs stay as history. */
export async function stopBlock(database: ShineDb = db): Promise<void> {
  await database.meta.delete(ACTIVE_BLOCK_KEY)
}
