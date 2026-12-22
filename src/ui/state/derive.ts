import { gamificationConfig, progressionConfig } from '../../config/progression.config'
import { balanceConfig, balancePairs } from '../../config/balance.config'
import { habits as habitList } from '../../config/habits.config'
import { kneeConfig } from '../../config/knee.config'
import { blockTemplatesById } from '../../config/blocks.config'
import { plansById } from '../../config/plans.config'
import type { KneeCheck, MealNote } from '../../domain/models'
import { nutritionView, type NutritionView } from './nutritionView'
import { dailyStreak, lastSevenDays, type DailyStreak, type WeekDot } from '../../domain/habits'
import { BLOCK_RUN_EXERCISE } from '../../data/repositories/block'
import type { ActivePlan } from '../../data/repositories/catalog'
import { nextDay, type Plan, type PlanDay } from '../../domain/plans'
import {
  blockWeekPrescription,
  checkpointStatus,
  planBlock,
  recentPaceSecPerKm,
  type ActiveBlock,
  type BlockTemplate,
  type BlockWeek,
  type BlockWeekPrescription,
  type CheckpointStatus,
} from '../../domain/block'
import { activeModifier } from '../../domain/checkIn'
import { kneeStatus, kneeTrend, withKnee, type KneeLevel, type KneeStatus, type KneeTrend } from '../../domain/knee'
import { evaluateBalance, type BalanceResult } from '../../domain/balance'
import type { Catalog } from '../../domain/catalog'
import {
  computeXp,
  levelFromXp,
  personalRecords,
  weeklyStreak,
  type LevelInfo,
  type PersonalRecord,
  type StreakSummary,
} from '../../domain/gamification'
import { currentGoalValue, goalHistory, goalProgress, type ValuePoint } from '../../domain/metrics'
import { projectionFor } from '../../domain/goals'
import { earnedMilestoneDates, milestoneStatuses, type MilestoneStatus } from '../../domain/milestones'
import { fastProgressSuggestion, observedRate, personalPace, type RaiseSuggestion } from '../../domain/personalPace'
import { priorRate, type PriorRate } from '../../domain/priors'
import type { CheckIn, Goal, Habit, HabitCheck, IsoDate, Profile, Session, TrainingWindow, WindowId } from '../../domain/models'
import { suggestNextGoal, type GoalSuggestion } from '../../domain/naturalPace'
import { buildWeekProgram, type WeekProgram } from '../../domain/program'

/** Planned sessions/week for a window with no goals yet. Assumption for the prototype. */
const DEFAULT_PLANNED_PER_WEEK = 2

export interface GoalView {
  goal: Goal
  currentValue: number
  progress: number
  history: ValuePoint[]
  milestones: MilestoneStatus[]
  program: WeekProgram
  /** Present once the goal is reached: the next, higher goal to take on. */
  suggestion?: GoalSuggestion
  /**
   * Expected pace (research prior for this exercise and lifter), the pace actually logged, and the
   * pace to plan dates with when the goal is changed (your own, once there is enough data).
   */
  pace?: { prior: PriorRate; observedPerWeek?: number; planningPerWeek?: number }
  /** Present when progress is clearly faster than expected: a more ambitious target. */
  raise?: RaiseSuggestion
}

export interface HabitView {
  habit: Habit
  streak: DailyStreak
  week: WeekDot[]
}

export interface WindowView {
  window: TrainingWindow
  /** Open goals. */
  goals: GoalView[]
  /** Reached goals that were replaced by a new one; kept as history. */
  completedGoals: GoalView[]
  sessions: Session[]
  level: LevelInfo
  xp: number
  plannedPerWeek: number
}

export interface KneeView {
  status: KneeStatus
  trend: KneeTrend
}

export interface AppState {
  windows: WindowView[]
  /** Windows that are hidden until a goal is set (can be started from the landing page). */
  dormantWindows: TrainingWindow[]
  xp: number
  level: LevelInfo
  streak: StreakSummary
  prs: PersonalRecord[]
  milestonesHit: number
  catalog: Catalog
  profile: Profile
  /** Opposite-muscle balance across all logged training. */
  balance: BalanceResult[]
  /** Daily habits (e.g. morning routine) with their streaks. */
  habits: HabitView[]
  /** The plan being followed and its next day. */
  activePlan?: { plan: Plan; startedOn: IsoDate; next?: PlanDay }
  /** The training block being followed (e.g. a marathon), with this week's runs. */
  activeBlock?: BlockView
  nutrition: NutritionView
  /** Knee check; present while following a race block or a plan that asks for it. */
  knee?: KneeView
  sessions: Session[]
  goals: Goal[]
  checkIns: CheckIn[]
}

export function deriveAppState(
  goals: Goal[],
  sessions: Session[],
  checkIns: CheckIn[],
  today: IsoDate,
  catalog: Catalog,
  profile: Profile,
  active: ActivePlan | null = null,
  habitChecks: HabitCheck[] = [],
  activeBlock: ActiveBlock | null = null,
  mealNotes: MealNote[] = [],
  kneeChecks: KneeCheck[] = [],
): AppState {
  const { windows, exercisesById } = catalog
  const blockCtx = blockContext(activeBlock)
  const kneeOn = blockCtx !== undefined || (active !== null && plansById[active.planId]?.kneeCheck === true)
  const knee: KneeView | undefined = kneeOn
    ? { status: kneeStatus(sessions, kneeChecks, today, kneeConfig), trend: kneeTrend(sessions, kneeChecks, exercisesById, today, kneeConfig) }
    : undefined
  const goalViewsFor = (windowId: WindowId): GoalView[] => {
    const windowSessions = sessions.filter((s) => s.windowId === windowId)
    return goals
      .filter((g) => g.windowId === windowId)
      .map((goal) => {
        const history = goalHistory(goal, windowSessions)
        const currentValue = currentGoalValue(goal, windowSessions)
        const exercise = exercisesById[goal.exerciseId]
        const recent = { points: history, today }
        const prior = exercise && priorRate(goal.metric, exercise, currentValue, profile.bodyMassKg, progressionConfig)
        const observed = observedRate(history, today, progressionConfig.personalPace)
        return {
          goal,
          currentValue,
          progress: goalProgress(goal, currentValue),
          history,
          milestones: milestoneStatuses(goal, history),
          program: buildWeekProgram({
            goal, exercises: exercisesById, windowSessions, checkIns, today, config: progressionConfig, profile, block: blockCtx, knee: knee?.status.level,
          }),
          suggestion:
            exercise === undefined
              ? undefined
              : suggestNextGoal(goal, currentValue, exercise, profile.bodyMassKg, progressionConfig, recent),
          pace:
            prior === undefined
              ? undefined
              : {
                  prior,
                  observedPerWeek: observed?.perWeek,
                  planningPerWeek:
                    observed === undefined ? undefined : personalPace(prior.perWeek, observed, progressionConfig.personalPace),
                },
          // A block goal's target is the block's peak: "raise your goal" would fight the plan.
          raise:
            exercise === undefined || prior === undefined || goal.compoundStep !== undefined
              ? undefined
              : fastProgressSuggestion(
                  goal,
                  history,
                  currentValue,
                  prior.perWeek,
                  projectionFor(goal.metric, exercise, progressionConfig).roundTo,
                  today,
                  progressionConfig,
                ),
        }
      })
  }

  const visible = windows.filter((w) => w.enabled || goals.some((g) => g.windowId === w.id))
  const dormantWindows = windows.filter((w) => !visible.includes(w))

  const plannedPerWeek: Record<WindowId, number> = {}
  for (const w of visible) {
    const own = goals
      .filter((g) => g.windowId === w.id && g.completedOn === undefined)
      .map((g) => g.sessionsPerWeek)
    plannedPerWeek[w.id] = own.length > 0 ? Math.max(...own) : DEFAULT_PLANNED_PER_WEEK
  }

  const habitViews: HabitView[] = habitList.map((habit) => {
    const dates = habitChecks.filter((c) => c.habitId === habit.id).map((c) => c.date)
    const streak = dailyStreak(dates, today, gamificationConfig.habit.freePassesPerWeek)
    return { habit, streak, week: lastSevenDays(streak, today) }
  })

  const xp = computeXp(sessions, checkIns, plannedPerWeek, gamificationConfig, habitChecks.map((c) => c.date))
  const windowViews: WindowView[] = visible.map((w) => {
    const windowXp = xp.byWindow[w.id] ?? 0
    const all = goalViewsFor(w.id)
    return {
      window: w,
      goals: all.filter((g) => g.goal.completedOn === undefined),
      completedGoals: all.filter((g) => g.goal.completedOn !== undefined),
      sessions: sessions.filter((s) => s.windowId === w.id),
      xp: windowXp,
      level: levelFromXp(windowXp, gamificationConfig),
      plannedPerWeek: plannedPerWeek[w.id] ?? DEFAULT_PLANNED_PER_WEEK,
    }
  })

  const streakTarget = Math.max(1, Object.values(plannedPerWeek).reduce((a, b) => a + b, 0))
  const streak = weeklyStreak(sessions, checkIns, streakTarget, today, gamificationConfig)
  const prs = personalRecords(sessions)
  // Completed goals and milestones planned before a target change still count: they were earned.
  const milestoneHitDates = windowViews.flatMap((w) =>
    [...w.goals, ...w.completedGoals].flatMap((g) => earnedMilestoneDates(g.goal, g.history)),
  )

  const block = blockCtx && blockView(blockCtx, sessions, checkIns, today, catalog, kneeChecks, knee?.status.level)
  return {
    windows: windowViews,
    dormantWindows,
    xp: xp.total,
    level: levelFromXp(xp.total, gamificationConfig),
    streak,
    prs,
    milestonesHit: milestoneHitDates.length,
    catalog,
    profile,
    balance: evaluateBalance(balancePairs, sessions, exercisesById, today, balanceConfig),
    habits: habitViews,
    activePlan: activePlanView(active, sessions),
    activeBlock: block,
    nutrition: nutritionView({
      sessions, mealNotes, today, exercisesById, bodyMassKg: profile.bodyMassKg,
      raceDate: block?.active.raceDate, paceSecPerKm: block?.paceSecPerKm,
    }),
    knee,
    sessions,
    goals,
    checkIns,
  }
}

function activePlanView(active: ActivePlan | null, sessions: Session[]): AppState['activePlan'] {
  const plan = active ? plansById[active.planId] : undefined
  if (!active || !plan) return undefined
  return { plan, startedOn: active.startedOn, next: nextDay(plan, sessions) }
}

export interface BlockView {
  active: ActiveBlock
  template: BlockTemplate
  weeks: BlockWeek[]
  week: BlockWeekPrescription
  checkpoint: CheckpointStatus
  /** Pace of the latest run with distance and time, to turn kilometres into minutes. */
  paceSecPerKm?: number
}

type BlockContext = { template: BlockTemplate; active: ActiveBlock; weeks: BlockWeek[] }

function blockContext(active: ActiveBlock | null): BlockContext | undefined {
  const template = active ? blockTemplatesById[active.templateId] : undefined
  if (active === null || template === undefined) return undefined
  return { template, active, weeks: planBlock(template, active.startDate, active.baselineLongRunM) }
}

function blockView(
  ctx: BlockContext,
  sessions: Session[],
  checkIns: CheckIn[],
  today: IsoDate,
  catalog: Catalog,
  kneeChecks: KneeCheck[],
  kneeLevel: KneeLevel | undefined,
): BlockView {
  const runs = sessions.filter((s) => s.windowId === 'running')
  const reported = activeModifier('running', ctx.active.goalId, runs, checkIns)
  const run = catalog.exercisesById[BLOCK_RUN_EXERCISE]
  const modifier = run ? withKnee(reported, kneeLevel, run) : reported
  return {
    ...ctx,
    week: blockWeekPrescription({
      template: ctx.template, block: ctx.active, weeks: ctx.weeks, sessions: runs, exerciseId: BLOCK_RUN_EXERCISE, modifier, running: progressionConfig.running, today,
    }),
    checkpoint: checkpointStatus(ctx.template, ctx.active, runs, sessions, BLOCK_RUN_EXERCISE, today, { checks: kneeChecks, config: kneeConfig }),
    paceSecPerKm: recentPaceSecPerKm(runs, BLOCK_RUN_EXERCISE),
  }
}
