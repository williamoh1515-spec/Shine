import { kneeConfig as c } from '../../config/knee.config'
import { KneeCard, KneeWarning } from '../components/KneeCard'
import { KneeTrendCharts } from '../components/KneeTrendCharts'
import { exerciseName } from '../format'
import type { AppState } from '../state/derive'

interface Props {
  state: AppState
  today: string
  navigate: (hash: string) => void
}

/** Knee check: this morning's score, the trend next to running and leg strength, and the rules. */
export function KneeScreen({ state, today, navigate }: Props) {
  const view = state.knee
  const leg = view?.trend.legExerciseId
  return (
    <div className="stack">
      <header className="topbar">
        <button className="ghost" aria-label="Back" onClick={() => navigate('#/')}>
          ←
        </button>
        <h1 className="grow">🦵 Knee check</h1>
      </header>
      {view === undefined ? (
        <p className="card">The knee check is on while you follow the marathon block or the knee-first plan.</p>
      ) : (
        <>
          <KneeCard view={view} today={today} />
          <section className="card stack" aria-label="Knee trend">
            <KneeTrendCharts trend={view.trend} legName={leg && exerciseName(leg, state.catalog.exercisesById)} />
          </section>
          <section className="card stack" aria-label="How the signal works">
            <h3>How the signal works</h3>
            <ul className="small">
              <li>
                <strong>🟢 Green:</strong> up to {c.greenMax}/10 during a session and a normal morning after. Train as planned.
              </li>
              <li>
                <strong>🟠 Amber:</strong> {c.greenMax + 1}–{c.amberMax}/10 during, or a morning {c.worseBy}+ points above your usual. Repeat the same runs and leg weights.
              </li>
              <li>
                <strong>🔴 Red:</strong> above {c.amberMax}/10 during, a worse morning that doesn't settle that day, or pain rising {c.risingSessions} sessions in a row. Short easy runs and easier leg exercises.
              </li>
            </ul>
            <p className="small muted">
              Based on the pain-monitoring model physios use (Silbernagel 2007). The exact limits are conventions, not hard science. Upper-body training carries on as normal.
            </p>
            <KneeWarning />
          </section>
        </>
      )}
    </div>
  )
}
