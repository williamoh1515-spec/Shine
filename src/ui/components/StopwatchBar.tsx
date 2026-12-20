import { useStopwatch } from '../hooks/useStopwatch'
import { formatClock } from '../format'

interface Props {
  /** Called with whole seconds when the stopwatch is stopped. */
  onStop?: (seconds: number) => void
  /** Shown on the stop button, e.g. "set 2": where the time will be written. */
  target?: string
  /** Start from zero after each stop (one hold per run), instead of pausing. */
  resetOnStop?: boolean
  /** Clock, for tests. */
  now?: () => number
}

/** Start / stop / reset stopwatch for one exercise of a workout. */
export function StopwatchBar({ onStop, target, resetOnStop = false, now }: Props) {
  const sw = useStopwatch(now)
  const stop = () => {
    const seconds = Math.round(sw.stop() / 1000)
    if (resetOnStop) sw.reset()
    onStop?.(seconds)
  }
  return (
    <div className="row wrap stopwatch" role="group" aria-label="Stopwatch">
      <span className="stopwatch-time tabular" aria-label={`Stopwatch ${formatClock(sw.elapsedMs)}`}>
        ⏱ {formatClock(sw.elapsedMs)}
      </span>
      {sw.running ? (
        <button className="primary" onClick={stop}>
          Stop{target ? ` → ${target}` : ''}
        </button>
      ) : (
        <button onClick={sw.start}>{sw.elapsedMs > 0 ? 'Resume' : 'Start'}</button>
      )}
      {!sw.running && sw.elapsedMs > 0 && (
        <button className="ghost" onClick={sw.reset}>
          Reset
        </button>
      )}
    </div>
  )
}
