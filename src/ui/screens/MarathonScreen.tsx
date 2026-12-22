import { useState } from 'react'
import { marathonBlock } from '../../config/blocks.config'
import { plansById } from '../../config/plans.config'
import { startBlock, stopBlock } from '../../data/repositories/block'
import { blockStartFor, blockWeekNumber, peakLongRunM, phaseOf, totalWeeks } from '../../domain/block'
import { addDays, diffDays } from '../../domain/dates'
import { BlockWeekView } from '../components/BlockWeekView'
import { checkpointText, formatDate, formatKm, kneeLevelText } from '../format'
import type { AppState } from '../state/derive'

interface Props {
  state: AppState
  today: string
  navigate: (hash: string) => void
}

/** Start a race block, or follow it: countdown, phase, this week's runs, checkpoint, all weeks. */
export function MarathonScreen({ state, today, navigate }: Props) {
  const view = state.activeBlock
  return (
    <div className="stack">
      <header className="topbar">
        <button className="ghost" aria-label="Back" onClick={() => navigate('#/')}>
          ←
        </button>
        <h1 className="grow">🏁 Marathon</h1>
      </header>
      {view ? <BlockOverview state={state} today={today} navigate={navigate} /> : <StartForm state={state} today={today} />}
    </div>
  )
}

function StartForm({ state, today }: { state: AppState; today: string }) {
  const t = marathonBlock
  const [raceDate, setRaceDate] = useState('')
  const recent = state.sessions
    .filter((s) => s.windowId === 'running' && s.date >= addDays(today, -30))
    .flatMap((s) => s.setLogs.map((l) => l.distanceM ?? 0))
  const [km, setKm] = useState(recent.length > 0 ? String(Math.max(...recent) / 1000) : '')
  const [error, setError] = useState('')
  const baselineM = Math.round(Number(km.replace(',', '.')) * 1000)
  const validRace = /^\d{4}-\d{2}-\d{2}$/.test(raceDate) && raceDate > today
  const start = validRace ? blockStartFor(t, raceDate) : undefined
  const late = start !== undefined && start < today

  const submit = async () => {
    if (!validRace) return setError('Pick the race date (in the future).')
    if (!(baselineM > 0)) return setError('Enter your longest run of the last few weeks, in km.')
    await startBlock({ templateId: t.id, raceDate, baselineLongRunM: baselineM, today })
  }

  return (
    <section className="card stack" aria-label="Start a marathon block">
      <h2>{t.name}</h2>
      <p className="small">
        {totalWeeks(t)} weeks in four phases: {t.phases.map((p) => `${p.title} (${p.weeks})`).join(' · ')}. The long run grows by {Math.round(t.longRunStep * 100)}% a week, never more than 10% past your longest run of the last 30 days.
      </p>
      <label>
        Race date
        <input type="date" value={raceDate} onChange={(e) => setRaceDate(e.target.value)} />
      </label>
      <label>
        Longest run of the last few weeks (km)
        <input inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} placeholder="e.g. 6" />
      </label>
      {start && baselineM > 0 && (
        <p className="small">
          Week 1 starts {formatDate(start)} · peak long run <strong>{formatKm(peakLongRunM(t, baselineM))}</strong>
          {late && ' · The race is less than 20 weeks away: the block starts part-way through, and the long run still only steps up from what you have run.'}
        </p>
      )}
      {error && <p className="small" role="alert">{error}</p>}
      <button className="primary" onClick={() => void submit()}>
        Start the block
      </button>
    </section>
  )
}

function BlockOverview({ state, today, navigate }: Props) {
  const view = state.activeBlock
  if (view === undefined) return null
  const { template: t, active, weeks, week, checkpoint } = view
  const number = blockWeekNumber(active.startDate, today)
  const phase = phaseOf(t, Math.max(1, number))
  const daysLeft = diffDays(active.raceDate, today)
  const plan = phase?.planId ? plansById[phase.planId] : undefined
  const maxTotal = Math.max(...weeks.map((w) => w.totalM))
  const goal = state.goals.find((g) => g.id === active.goalId)

  return (
    <>
      <section className="card hero" aria-label="Countdown">
        <p className="small muted">Race day {formatDate(active.raceDate)}</p>
        <p>
          <strong className="big tabular">{daysLeft >= 0 ? `${daysLeft} days to go` : 'Race done'}</strong>
        </p>
        <p className="small">
          {number < 1 ? 'Starts ' + formatDate(active.startDate) : number <= weeks.length ? `Week ${number} of ${weeks.length}` : 'Block finished'}
          {phase && number >= 1 && number <= weeks.length ? ` · ${phase.title}` : ''}
        </p>
        {phase && <p className="small muted">{phase.note}</p>}
      </section>

      <section className="card" aria-label="This week's runs">
        <h2>This week's runs</h2>
        <BlockWeekView p={week} paceSecPerKm={view.paceSecPerKm} />
        <button className="ghost small" onClick={() => navigate('#/w/running')}>
          🏃 Log a run
        </button>
      </section>

      {state.knee && (
        <button className="card next-workout" onClick={() => navigate('#/knee')}>
          <span className="small muted">Knee check · trend and rules</span>
          <strong>{state.knee.status.reason === 'noData' ? '🦵 No scores yet' : kneeLevelText[state.knee.status.level].title}</strong>
          {state.knee.status.level !== 'green' && <span className="small">{kneeLevelText[state.knee.status.level].effect}</span>}
        </button>
      )}

      {plan && (
        <button className="card next-workout" onClick={() => navigate(`#/plans/${plan.id}`)}>
          <span className="small muted">Strength in this phase</span>
          <strong>{plan.name}</strong>
        </button>
      )}

      <section className="card" aria-label="Checkpoint">
        <h2>Checkpoint · week {checkpoint.week}</h2>
        <p className="small">
          By {formatDate(checkpoint.due)}: a long run of {formatKm(checkpoint.longRunM)}, with the knee settled two days later. Longest so far:{' '}
          {formatKm(checkpoint.bestM)}.
        </p>
        <p>
          <strong>{checkpointText[checkpoint.state]}</strong>
          {checkpoint.state === 'missed' && ` → the ${checkpoint.fallback} of the same weekend is the safer target. Your call: change the goal when you're ready.`}
        </p>
      </section>

      <section className="card" aria-label="All weeks">
        <h2>All {weeks.length} weeks</h2>
        <p className="small muted">Bar: planned km per week. Darker: the long run.{goal ? ` Goal: ${goal.title}.` : ''}</p>
        <ol className="block-weeks">
          {weeks.map((w) => (
            <li key={w.week} className={w.week === number ? 'now' : ''}>
              <span className="small tabular">{w.week}</span>
              <span className="bar" aria-hidden="true">
                <span style={{ width: `${(w.totalM / maxTotal) * 100}%` }}>
                  <span style={{ width: `${(w.longRunM / w.totalM) * 100}%` }} />
                </span>
              </span>
              <span className="small tabular">
                {w.kind === 'race' ? `race ${formatKm(w.longRunM)}` : `${formatKm(w.totalM)} · long ${formatKm(w.longRunM)}`}
                {w.kind === 'down' ? ' · easier' : ''}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <button className="ghost small" onClick={() => void stopBlock()}>
        Stop following this block (runs and goal stay)
      </button>
    </>
  )
}
