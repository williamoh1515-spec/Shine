const SCORES = Array.from({ length: 11 }, (_, i) => i)

interface Props {
  label: string
  value?: number
  onPick: (score: number) => void
}

/** Pain score 0–10, one tap. */
export function ScorePicker({ label, value, onPick }: Props) {
  return (
    <div>
      <div className="score-picker" role="group" aria-label={`${label}, 0 to 10`}>
        {SCORES.map((s) => (
          <button key={s} type="button" className="tabular" aria-pressed={value === s} onClick={() => onPick(s)}>
            {s}
          </button>
        ))}
      </div>
      <p className="small muted">0 = no pain · 10 = worst pain you can imagine</p>
    </div>
  )
}
