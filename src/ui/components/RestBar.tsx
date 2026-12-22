import { useEffect, useRef, useState } from 'react'
import { formatClock } from '../format'
import { useWakeLock } from '../hooks/useWakeLock'

const TICK_MS = 250
const STEP_MS = 15_000

interface Props {
  seconds: number
  /** What to do after the rest, e.g. "Side plank · set 2". */
  next: string
  sound: boolean
  onSound: (on: boolean) => void
  onBeep: () => void
  onClose: () => void
  /** Clock, for tests. */
  now?: () => number
}

/**
 * Rest countdown at the bottom of the screen. Beeps once at zero (if on), then counts how far over
 * you are. Uses timestamps, so it is still right after the phone was locked. Remount (key) per rest.
 */
export function RestBar({ seconds, next, sound, onSound, onBeep, onClose, now = Date.now }: Props) {
  const [endsAt, setEndsAt] = useState(() => now() + seconds * 1000)
  const [time, setTime] = useState(now)
  useEffect(() => {
    const id = setInterval(() => setTime(now()), TICK_MS)
    return () => clearInterval(id)
  }, [now])

  const left = endsAt - time
  const over = left <= 0
  useWakeLock(!over)

  // Latest values, so switching the sound on while over time doesn't count as reaching zero.
  const beep = useRef(() => {})
  useEffect(() => {
    beep.current = () => sound && onBeep()
  })
  useEffect(() => {
    if (over) beep.current()
  }, [over])

  const shift = (ms: number) => {
    const t = now()
    setTime(t)
    setEndsAt((end) => (ms > 0 ? Math.max(end, t) : end) + ms)
  }

  return (
    <section className={`rest-bar ${over ? 'over' : ''}`} aria-label="Rest timer">
      <div className="row">
        <strong className="rest-time tabular" role="timer">
          {over ? `+${formatClock(-left)}` : formatClock(Math.ceil(left / 1000) * 1000)}
        </strong>
        <span className="grow small">
          <span role="status">{over ? 'Go!' : 'Rest'}</span> · next: <strong>{next}</strong>
        </span>
        <button aria-pressed={sound} aria-label="Beep when the rest is over" onClick={() => onSound(!sound)}>
          {sound ? '🔔' : '🔕'}
        </button>
      </div>
      <div className="row">
        <button className="grow" disabled={over} onClick={() => shift(-STEP_MS)}>
          −15 s
        </button>
        <button className="grow" onClick={() => shift(STEP_MS)}>
          +15 s
        </button>
        <button className="grow primary" onClick={onClose}>
          {over ? 'Start' : 'Skip'}
        </button>
      </div>
    </section>
  )
}
