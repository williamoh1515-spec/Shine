import type { BlockWeekPrescription } from '../../domain/block'
import { blockActionText, formatDuration, formatKm } from '../format'

interface Props {
  p: BlockWeekPrescription
  /** Recent easy pace, to show roughly how long each run takes. */
  paceSecPerKm?: number
}

/** This week's runs in a training block: long run, shorter runs and the single-run cap. */
export function BlockWeekView({ p, paceSecPerKm }: Props) {
  if (p.action === 'finished') return <p className="muted">{blockActionText.finished}.</p>
  const time = (m: number) => (paceSecPerKm === undefined ? '' : ` (≈ ${formatDuration(Math.round(((m / 1000) * paceSecPerKm) / 60) * 60)})`)
  const others = Math.max(0, p.runs - 1)
  return (
    <div className="program-block">
      <strong>{blockActionText[p.action]}</strong>
      {p.action === 'race' ? (
        <p className="big tabular">
          {others} × {formatKm(p.shortRunM)} easy, then race day: {formatKm(p.longRunM)}
        </p>
      ) : (
        <p className="big tabular">
          Long run {formatKm(p.longRunM)}
          {time(p.longRunM)}
          {others > 0 && (
            <>
              {' '}+ {others} × {formatKm(p.shortRunM)}
              {time(p.shortRunM)}
            </>
          )}
        </p>
      )}
      <ul className="small">
        <li>All at chat pace: you can talk in full sentences the whole time.</li>
        {p.action !== 'race' && (
          <li>
            No single run over <strong>{formatKm(p.capM)}</strong> this week (your longest of the last 30 days, {formatKm(p.longest30M)}, +10%).
          </li>
        )}
        <li>Log the km of each run: the plan steps up from what you actually ran.</li>
      </ul>
    </div>
  )
}
