import { useEffect } from 'react'

/**
 * Keeps the screen on while `active`: a locked phone pauses the app, so the rest beep would not
 * sound. Does nothing where the browser doesn't support it.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    let ended = false
    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const got = await navigator.wakeLock.request('screen')
        if (ended) void got.release()
        else lock = got
      } catch {
        // Refused (e.g. low battery): the timer still works while the screen is on.
      }
    }
    void request()
    // The system drops the lock when the app goes to the background.
    const again = () => void request()
    document.addEventListener('visibilitychange', again)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', again)
      void lock?.release()
    }
  }, [active])
}
