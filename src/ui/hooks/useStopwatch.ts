import { useEffect, useState } from 'react'

// Stopwatch for timing sets and holds at the gym. Elapsed time comes from timestamps rather than
// from counting ticks, so it stays right when the phone locks the screen and pauses timers.
// The tick only re-renders the display.

const TICK_MS = 250

export interface Stopwatch {
  elapsedMs: number
  running: boolean
  start: () => void
  /** Stops and returns the total elapsed time (ms). */
  stop: () => number
  reset: () => void
}

export function useStopwatch(now: () => number = Date.now): Stopwatch {
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [banked, setBanked] = useState(0)
  const [, setTick] = useState(0)

  useEffect(() => {
    if (startedAt === null) return
    const id = setInterval(() => setTick((t) => t + 1), TICK_MS)
    return () => clearInterval(id)
  }, [startedAt])

  const total = () => banked + (startedAt === null ? 0 : now() - startedAt)
  return {
    elapsedMs: total(),
    running: startedAt !== null,
    start: () => {
      if (startedAt === null) setStartedAt(now())
    },
    stop: () => {
      const ms = total()
      setBanked(ms)
      setStartedAt(null)
      return ms
    },
    reset: () => {
      setStartedAt(null)
      setBanked(0)
    },
  }
}
