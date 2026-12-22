import { useCallback, useEffect, useRef } from 'react'

// "Beep beep" made with Web Audio, so there is no sound file to load and it works offline.
// iPhones only allow sound after a tap: call `unlock` from a tap (starting the rest does).

const BEEP_HZ = 880
const BEEP_SEC = 0.15
const GAP_SEC = 0.12
const VOLUME = 0.4

export interface Beep {
  unlock: () => void
  play: () => void
}

export function useBeep(): Beep {
  const context = useRef<AudioContext | null>(null)
  useEffect(
    () => () => {
      void context.current?.close()
      context.current = null
    },
    [],
  )

  const unlock = useCallback(() => {
    if (typeof AudioContext === 'undefined') return
    context.current ??= new AudioContext()
    // Suspended until a tap, and again after a phone call or screen lock.
    if (context.current.state !== 'running') void context.current.resume().catch(() => undefined)
  }, [])

  const play = useCallback(() => {
    unlock()
    const ctx = context.current
    if (!ctx) return
    for (let i = 0; i < 2; i++) {
      const at = ctx.currentTime + i * (BEEP_SEC + GAP_SEC)
      const tone = ctx.createOscillator()
      const gain = ctx.createGain()
      tone.frequency.value = BEEP_HZ
      gain.gain.setValueAtTime(VOLUME, at)
      gain.gain.exponentialRampToValueAtTime(0.001, at + BEEP_SEC)
      tone.connect(gain).connect(ctx.destination)
      tone.start(at)
      tone.stop(at + BEEP_SEC)
    }
  }, [unlock])

  return { unlock, play }
}
