import { useMemo, useState, type ReactNode } from 'react'
import { plansById, planTimeConfig, restConfig } from '../../config/plans.config'
import { progressionConfig } from '../../config/progression.config'
import { getPlanPlace, getRestSound, setPlanPlace, setRestSound } from '../../data/repositories/catalog'
import { addSession, saveGoal } from '../../data/repositories/training'
import type { SetLog } from '../../domain/models'
import { dayAt, estimateMinutes, hasHomeVersion, prescribeItem, type Place } from '../../domain/plans'
import { nextStep } from '../../domain/rest'
import { GoalEditor } from '../components/GoalEditor'
import { ScorePicker } from '../components/ScorePicker'
import { kneeLevelText } from '../format'
import { RestBar } from '../components/RestBar'
import { useBeep } from '../hooks/useBeep'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { emptyRow, toSetLog, type Row } from '../components/setRows'
import type { AppState } from '../state/derive'
import { PlanItemCard } from './PlanItemCard'

interface Props {
  state: AppState
  planId: string
  dayId: string
  today: string
  navigate: (hash: string) => void
}

/**
 * Log a whole plan day. Plans with home versions get a Gym / Home switch (remembered on this
 * device); switching swaps each exercise for its home version and starts the form afresh.
 */
export function PlanDayLogger(props: Props) {
  const stored = useLiveQuery(getPlanPlace)
  const plan = plansById[props.planId]
  if (stored === undefined) return null
  const homeOffered = plan !== undefined && hasHomeVersion(plan)
  const place: Place = homeOffered ? stored : 'gym'
  const switcher = homeOffered && (
    <div className="row place-switch" role="group" aria-label="Where are you training?">
      {(['gym', 'home'] as const).map((p) => (
        <button key={p} className="grow" aria-pressed={place === p} onClick={() => void setPlanPlace(p)}>
          {p === 'gym' ? '🏋️ Gym' : '🏠 Home'}
        </button>
      ))}
    </div>
  )
  return <PlanDayWorkout key={place} {...props} place={place} switcher={switcher} />
}

/** Each exercise with today's prescription, then save one session. */
function PlanDayWorkout({ state, planId, dayId, today, navigate, place, switcher }: Props & { place: Place; switcher: ReactNode }) {
  const plan = plansById[planId]
  const gymDay = plan?.days.find((d) => d.id === dayId)
  const day = useMemo(() => gymDay && dayAt(gymDay, place), [gymDay, place])
  const exercises = state.catalog.exercisesById
  const windowView = state.windows.find((w) => w.window.id === plan?.windowId)

  const kneeLevel = state.knee?.status.level
  const kneeCheck = state.knee !== undefined

  const items = useMemo(() => {
    if (!plan || !day) return []
    return day.items.flatMap((item) => {
      const exercise = exercises[item.exerciseId]
      if (!exercise) return []
      const goalView = windowView?.goals.find((g) => g.goal.exerciseId === item.exerciseId)
      const prescription = prescribeItem({
        item, exercise, goal: goalView?.goal, sessions: state.sessions, checkIns: state.checkIns,
        profile: state.profile, exercises, windowId: plan.windowId, knee: kneeLevel, today, config: progressionConfig,
      })
      return [{ item, exercise, goalView, prescription }]
    })
  }, [plan, day, exercises, windowView, state.sessions, state.checkIns, state.profile, kneeLevel, today])

  const [rows, setRows] = useState<Record<number, Row[]>>(() =>
    Object.fromEntries(
      items.map(({ item, prescription }, i) => [
        i,
        Array.from({ length: prescription.sets }, () =>
          emptyRow(item.exerciseId, { loadKg: prescription.loadKg, reps: prescription.reps, seconds: prescription.seconds, technique: prescription.technique }),
        ),
      ]),
    ),
  )
  const [done, setDone] = useState<Record<number, boolean>>({})
  const [setsDone, setSetsDone] = useState<Record<number, number>>({})
  const [rest, setRest] = useState<{ id: number; seconds: number; next: string }>()
  const sound = useLiveQuery(getRestSound) ?? true
  const beep = useBeep()
  const [feeling, setFeeling] = useState<number>()
  const [pain, setPain] = useState(false)
  const [kneePain, setKneePain] = useState(0)
  const [goalFor, setGoalFor] = useState<string>()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (!plan || !day) return <p>That plan day doesn't exist.</p>

  /** One set finished: tick it, tick the exercise after its last set, and start the rest. */
  const finishSet = (i: number, filled?: Row[]) => {
    beep.unlock()
    if (filled) setRows((all) => ({ ...all, [i]: filled }))
    const count = (setsDone[i] ?? 0) + 1
    setSetsDone((all) => ({ ...all, [i]: count }))
    if (count >= (rows[i]?.length ?? 0)) setDone((all) => ({ ...all, [i]: true }))
    const progress = items.map(({ item, exercise }, k) => {
      const sets = rows[k]?.length ?? 0
      return { item, exercise, sets, setsDone: k === i ? count : done[k] ? sets : (setsDone[k] ?? 0) }
    })
    const next = nextStep(progress, i, restConfig)
    const nextExercise = next && items[next.index]?.exercise
    setRest((r) => next && nextExercise && { id: (r?.id ?? 0) + 1, seconds: next.restSec, next: `${nextExercise.name} · set ${next.set}` })
  }

  const undoSet = (i: number) => {
    setSetsDone((all) => ({ ...all, [i]: Math.max(0, (all[i] ?? 0) - 1) }))
    setDone((all) => ({ ...all, [i]: false }))
    setRest(undefined)
  }

  const finish = async () => {
    const setLogs = items.flatMap((_, i) => (done[i] ? (rows[i] ?? []).map(toSetLog).filter((l): l is SetLog => l !== undefined) : []))
    if (setLogs.length === 0) {
      setError('Mark at least one exercise as done (with its sets filled in).')
      return
    }
    setSaving(true)
    try {
      await addSession(
        { date: today, windowId: plan.windowId, kind: 'training', setLogs, planId: plan.id, planDayId: day.id, feeling, painFlag: pain || undefined, ...(kneeCheck ? { kneePain } : {}), ...(place === 'home' ? { place } : {}) },
        today,
      )
      navigate('#/')
    } finally {
      setSaving(false)
    }
  }

  const goalExercise = goalFor ? exercises[goalFor] : undefined
  const doneCount = items.filter((_, i) => done[i]).length

  return (
    <div className="stack">
      <header className="topbar">
        <button className="ghost" aria-label="Back" onClick={() => navigate(`#/plans/${plan.id}`)}>
          ←
        </button>
        <h1 className="grow">{day.title}</h1>
      </header>
      {switcher}
      <p className="small muted">
        {plan.name} · ≈ {estimateMinutes(day, exercises, planTimeConfig)} min. Same letter = superset: alternate A1 and A2, rest after
        the pair. Numbers are prefilled from your history or goals; change them to what you actually did.
        Tap Set done after each set: the rest starts, and the exercise is ticked after its last set.
      </p>

      {kneeLevel !== undefined && kneeLevel !== 'green' && (
        <p className={`notice small ${kneeLevel === 'red' ? 'pain' : ''}`}>
          <strong>{kneeLevelText[kneeLevel].title}</strong> {kneeLevelText[kneeLevel].effect} Upper body as normal.
        </p>
      )}

      {items.map(({ item, exercise, goalView, prescription }, i) => (
        <PlanItemCard
          key={`${item.exerciseId}-${i}`}
          item={item}
          exercise={exercise}
          names={exercises}
          prescription={prescription}
          goal={goalView}
          rows={rows[i] ?? []}
          done={done[i] === true}
          setsDone={setsDone[i] ?? 0}
          onSetDone={(filled) => finishSet(i, filled)}
          onUndoSet={() => undoSet(i)}
          onRows={(r) => setRows((all) => ({ ...all, [i]: r }))}
          onDone={(d) => setDone((all) => ({ ...all, [i]: d }))}
          onSetGoal={() => setGoalFor(item.exerciseId)}
        />
      ))}

      <section className="card" aria-label="Finish workout">
        <div className="row feeling" role="group" aria-label="Feeling from 1 to 5">
          {[1, 2, 3, 4, 5].map((f) => (
            <button key={f} aria-pressed={feeling === f} onClick={() => setFeeling(feeling === f ? undefined : f)}>
              {['😫', '😕', '😐', '🙂', '🤩'][f - 1]}
            </button>
          ))}
        </div>
        {kneeCheck && (
          <div>
            <p className="small">🦵 Knee pain during the workout (worst moment)</p>
            <ScorePicker label="Knee pain during the workout" value={kneePain} onPick={setKneePain} />
          </div>
        )}
        <label className="row" style={{ color: 'var(--text)' }}>
          <input type="checkbox" checked={pain} onChange={(e) => setPain(e.target.checked)} />
          {kneeCheck ? 'Something else hurt' : 'Something hurt'} (pauses progression, no XP lost)
        </label>
        {error && (
          <p className="notice pain small" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={saving} onClick={() => void finish()}>
          {saving ? 'Saving…' : `Finish workout (${doneCount}/${items.length} done)`}
        </button>
      </section>

      {rest && (
        <>
          <div className="rest-space" aria-hidden="true" />
          <RestBar
            key={rest.id}
            seconds={rest.seconds}
            next={rest.next}
            sound={sound}
            onSound={(on) => {
              void setRestSound(on)
              if (on) beep.play()
            }}
            onBeep={beep.play}
            onClose={() => setRest(undefined)}
          />
        </>
      )}

      {goalExercise && (
        <GoalEditor
          windowId={plan.windowId}
          exercise={goalExercise}
          today={today}
          bodyMassKg={state.profile.bodyMassKg}
          onSave={saveGoal}
          onClose={() => setGoalFor(undefined)}
        />
      )}
    </div>
  )
}
