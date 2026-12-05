/**
 * Web Speech API helpers: read-aloud (speechSynthesis) and push-to-talk (SpeechRecognition).
 * Recognition needs internet on Android Chrome. When a Filipino voice is missing we
 * fall back to English and always show the text. Spec: docs/TECH-STACK.md §2.8
 */
import type { Locale } from '@/content/types'
import { SPEECH_LANG } from '@/i18n'

const VOICE_PREFIXES: Record<Locale, string[]> = {
  en: ['en-PH', 'en_PH', 'en-US', 'en'],
  fil: ['fil-PH', 'fil_PH', 'fil', 'tl-PH', 'tl'],
}

export function pickVoice(
  voices: SpeechSynthesisVoice[],
  locale: Locale,
): SpeechSynthesisVoice | undefined {
  for (const prefix of VOICE_PREFIXES[locale]) {
    const v = voices.find((x) => x.lang.toLowerCase().startsWith(prefix.toLowerCase()))
    if (v) return v
  }
  return undefined
}

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

export function speak(text: string, locale: Locale): void {
  if (!canSpeak() || !text) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  const voice = pickVoice(window.speechSynthesis.getVoices(), locale)
  if (voice) u.voice = voice
  u.lang = voice?.lang ?? SPEECH_LANG[locale]
  u.rate = 0.95
  window.speechSynthesis.speak(u)
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel()
}

interface RecognitionLike {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

export function canListen(): boolean {
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition)
}

/**
 * Start push-to-talk recognition. Returns a stop function, or `null` when recognition
 * could not start (then `onEnd` has already been called with the reason).
 */
export function listen(
  locale: Locale,
  onText: (text: string) => void,
  onEnd: (error?: string) => void,
): (() => void) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => RecognitionLike
    webkitSpeechRecognition?: new () => RecognitionLike
  }
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  if (!Ctor) {
    onEnd('unsupported')
    return null
  }
  const rec = new Ctor()
  rec.lang = SPEECH_LANG[locale]
  rec.interimResults = false
  rec.maxAlternatives = 1
  let error: string | undefined
  rec.onresult = (e) => {
    const text = e.results[0]?.[0]?.transcript ?? ''
    if (text) onText(text)
  }
  rec.onerror = (e) => {
    error = e.error
  }
  rec.onend = () => onEnd(error)
  try {
    rec.start()
  } catch (e) {
    // InvalidStateError when a previous recognition is still running.
    onEnd(e instanceof Error ? e.name : 'start-failed')
    return null
  }
  return () => rec.stop()
}
