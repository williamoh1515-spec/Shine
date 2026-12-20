import { useEffect, useRef, useState } from 'react'

// Speech to text through the browser's own recognition (Safari / Chrome), where it exists.
// iPhone home-screen apps don't always offer it; the keyboard's dictation button always works,
// so the UI only shows a microphone when recognition is available.

interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start: () => void
  stop: () => void
}

type RecognitionCtor = new () => Recognition

function recognitionCtor(): RecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as Record<string, unknown>
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  return typeof ctor === 'function' ? (ctor as RecognitionCtor) : undefined
}

export interface Speech {
  supported: boolean
  listening: boolean
  toggle: () => void
}

/** Listens once (until a pause) and passes what was heard to `onHeard`. */
export function useSpeech(onHeard: (text: string) => void, lang = 'en-US'): Speech {
  const [listening, setListening] = useState(false)
  const recognition = useRef<Recognition | null>(null)
  const heard = useRef(onHeard)
  useEffect(() => {
    heard.current = onHeard
  })
  useEffect(() => () => recognition.current?.stop(), [])

  const Ctor = recognitionCtor()
  const toggle = () => {
    if (!Ctor) return
    if (listening) {
      recognition.current?.stop()
      return
    }
    const r = new Ctor()
    r.lang = lang
    r.interimResults = false
    r.continuous = false
    r.onresult = (e) => {
      const text = Array.from(e.results, (alt) => alt[0]?.transcript ?? '').join(' ').trim()
      if (text !== '') heard.current(text)
    }
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    recognition.current = r
    setListening(true)
    r.start()
  }
  return { supported: Ctor !== undefined, listening, toggle }
}
