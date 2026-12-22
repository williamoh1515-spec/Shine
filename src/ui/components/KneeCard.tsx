import { useState } from 'react'
import { saveKneeCheck, setKneeSettled } from '../../data/repositories/knee'
import { kneeLevelText, kneeReasonText } from '../format'
import type { KneeView } from '../state/derive'
import { ScorePicker } from './ScorePicker'

interface Props {
  view: KneeView
  today: string
  /** Shows "Trend and rules →" when given. */
  onOpen?: () => void
}

/** This morning's knee score, and what the current signal means for training. */
export function KneeCard({ view, today, onOpen }: Props) {
  const { status } = view
  const [changing, setChanging] = useState(false)
  const check = status.todayCheck
  const asking = check === undefined || changing

  return (
    <section className={`card stack knee ${status.level}`} aria-label="Knee check">
      <div className="row spread">
        <h3>
          <span aria-hidden="true">🦵</span> {asking ? 'Knee this morning?' : `Knee this morning: ${check.score}/10`}
        </h3>
        {check && (
          <button className="ghost small" onClick={() => setChanging(!changing)}>
            {changing ? 'Cancel' : 'Change'}
          </button>
        )}
      </div>

      {asking && (
        <ScorePicker
          label="Knee pain this morning"
          value={check?.score}
          onPick={(score) => {
            void saveKneeCheck(today, score)
            setChanging(false)
          }}
        />
      )}

      {!asking && status.askSettled && (
        <div>
          <p className="small">
            Worse than your usual {status.usual}/10. Later today: has it settled?
          </p>
          <div className="row" role="group" aria-label="Has the knee settled?">
            <button className="grow" aria-pressed={check.settled === true} onClick={() => void setKneeSettled(today, true)}>
              Yes, settled
            </button>
            <button className="grow" aria-pressed={check.settled === false} onClick={() => void setKneeSettled(today, false)}>
              No, still worse
            </button>
          </div>
        </div>
      )}

      {status.reason !== 'noData' && (
        <p className="small" role="status">
          <strong>{kneeLevelText[status.level].title}</strong> {kneeReasonText[status.reason]} {kneeLevelText[status.level].effect}
        </p>
      )}
      {status.level === 'red' && <KneeWarning />}
      {onOpen && (
        <button className="ghost small" onClick={onOpen}>
          Trend and rules →
        </button>
      )}
    </section>
  )
}

/** Signs no score should override. */
export function KneeWarning() {
  return (
    <p className="notice pain small">
      <strong>See your physio or doctor, whatever the score:</strong> swelling, the knee locking or giving way, or sharp pain.
    </p>
  )
}
