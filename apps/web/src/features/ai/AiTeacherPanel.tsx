import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Flag,
  Lightbulb,
  ListChecks,
  MessageCircleQuestion,
  Mic,
  RotateCcw,
  Send,
  Volume2,
  WifiOff,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Baso } from '@/components/mascot/Baso'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import type { Locale, Step } from '@/content/types'
import type { HintLevel } from '@/lib/settings'
import { canListen, listen, stopSpeaking } from '@/lib/speech'
import { useReadAloud } from '@/features/lesson/useReadAloud'
import { cn } from '@/lib/utils'
import { hintRung } from '../../../../../supabase/functions/ai-teacher/prompt.ts'
import { askTutor, TutorUnavailableError, type TutorFailure } from './client'
import type { TutorPayload, TutorTurn } from './context'
import { RichReply, stripMarkdown } from './markdown'
import { filterReply } from './safety'

type Rung = 0 | 1 | 2

interface Message extends TutorTurn {
  /** A prepared hint shown instead of an AI reply. */
  offline?: boolean
  reported?: boolean
  /** Hint-ladder rung the reply was asked for. */
  rung?: Rung
  /** The reply stopped early (slow connection); what arrived is kept. */
  cut?: boolean
  /** For a fallback: the question, so the group can try again. */
  retry?: string
}

/** No new text for this long ends the request (a slow but steady reply is never cut). */
export const TUTOR_IDLE_MS = 20_000
/**
 * The first text may take longer: it covers an anonymous sign-in, a cold start and the
 * model's first token, and starts only once the payload is built (B-222).
 */
export const TUTOR_FIRST_BYTE_MS = 45_000
/** @deprecated kept for older imports; the timeout is now per silence, see TUTOR_IDLE_MS. */
export const TUTOR_TIMEOUT_MS = TUTOR_IDLE_MS

const RUNG_KEY: Record<Rung, string> = { 0: 'ai.rung0', 1: 'ai.rung1', 2: 'ai.rung2' }
const RUNG_ICON = { 0: MessageCircleQuestion, 1: Lightbulb, 2: ListChecks } as const

/** Pick the next prepared hint from the step (offline fallback, FR-55). */
export function nextOfflineHint(
  step: Step,
  locale: Locale,
  issueId: string | undefined,
  used: number,
): string | null {
  const hints = step.offlineHints ?? {}
  const key = issueId && hints[issueId] ? issueId : Object.keys(hints)[0]
  if (!key) return null
  const list = hints[key][locale] ?? hints[key].en
  return list[Math.min(used, list.length - 1)] ?? null
}

/**
 * Retrying helps a passing failure, never a limit, a missing class, the AI turned off or a
 * server that is not set up. Retry only ever runs when the student taps it (B-222).
 */
export const canRetry = (reason: TutorFailure) =>
  !['not_configured', 'solo_limit', 'unauthorized', 'setup', 'ai_off'].includes(reason)

/** The note shown above the chat when the AI could not answer: each reason says why. */
export function failureNoteKey(reason: TutorFailure): string {
  switch (reason) {
    case 'not_configured':
      return 'ai.notConfigured'
    case 'offline':
      return 'ai.offlineBadge'
    case 'rate_limited':
      return 'ai.rateLimited'
    case 'solo_limit':
      return 'ai.soloLimit'
    case 'unauthorized':
      return 'ai.joinClass'
    case 'setup':
      return 'ai.notSetUp'
    case 'unreachable':
      return 'ai.unreachable'
    case 'ai_off':
      return 'ai.aiOff'
    case 'timeout':
      return 'ai.timeout'
    default:
      return 'ai.error'
  }
}

/**
 * Chat + push-to-talk AI Lab Guide (FR-50–FR-57). Answers stream from the Edge Function
 * and are shown with light formatting (bold, bullets); offline or unconfigured, it
 * falls back to prepared hints.
 */
export function AiTeacherPanel({
  open,
  onClose,
  step,
  allowVoice,
  readAloud = true,
  buildPayload,
  issueId,
  hintsUsed,
  hintLevel,
  replyLocale,
  checkFailing,
  onAsked,
  onReport,
}: {
  open: boolean
  onClose: () => void
  step: Step
  allowVoice: boolean
  /** The device's Voice switch: read replies and prepared hints aloud (solo mode). */
  readAloud?: boolean
  buildPayload: (
    question: string,
    history: TutorTurn[],
    countsAsHint: boolean,
  ) => Promise<TutorPayload>
  issueId?: string
  hintsUsed: number
  hintLevel: HintLevel
  /** Language the AI replies in (the teacher may set one); used for voice and fallbacks. */
  replyLocale: Locale
  /** A check on this step is failing: questions then climb the hint ladder. */
  checkFailing: boolean
  /**
   * `countsAsHint` is false for general or safety questions (no hint-ladder step).
   * `rung` is the hint level this reply was asked to use, which is what scoring records.
   */
  onAsked: (question: string, countsAsHint: boolean, rung: number) => void
  /** Flag an AI reply for the teacher (stored as an event and synced). */
  onReport?: (text: string) => void
}) {
  const { t } = useTranslation()
  const reader = useReadAloud(replyLocale)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const stopRef = useRef<() => void>(() => undefined)
  /** True while the mic is held down with a pointer (release stops it). */
  const holdRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)
  const inFlight = useRef(false)
  const listRef = useRef<HTMLDivElement>(null)

  // Closing the panel, changing step or leaving the page cancels the request.
  // Closing also stops read-aloud and the microphone.
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort()
      stopRef.current()
      stopSpeaking()
    }
  }, [open])
  useEffect(() => {
    abortRef.current?.abort()
    setMessages([])
    setNote(null)
  }, [step.id])
  useEffect(
    () => () => {
      abortRef.current?.abort()
      stopRef.current()
      stopSpeaking()
    },
    [],
  )
  // Keep the newest message (and streaming text) in view.
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, open])

  async function ask(question: string, { safety = false } = {}) {
    const q = question.trim()
    // `busy` is state and lags a frame; the ref stops a double tap from sending twice.
    if (!q || busy || inFlight.current) return
    inFlight.current = true
    setInput('')
    setBusy(true)
    const countsAsHint = checkFailing && !safety
    const rung = hintRung(countsAsHint ? hintsUsed : 0, hintLevel)
    const history = messages
      .filter((m) => !m.offline && m.text)
      .map(({ role, text }) => ({ role, text }))
    setMessages((m) => [...m, { role: 'user', text: q }, { role: 'assistant', text: '', rung }])
    onAsked(q, countsAsHint, rung)
    const ctrl = new AbortController()
    abortRef.current = ctrl
    let timedOut = false
    let timer = 0
    // The first text gets TUTOR_FIRST_BYTE_MS; then every chunk resets an idle timer, so
    // only a stalled reply is stopped.
    const arm = (ms = TUTOR_IDLE_MS) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        timedOut = true
        ctrl.abort()
      }, ms)
    }
    let shown = ''
    const show = (text: string, extra: Partial<Message> = {}) =>
      setMessages((m) => [...m.slice(0, -1), { role: 'assistant', text, rung, ...extra }])
    try {
      const payload = await buildPayload(q, history, countsAsHint)
      if (ctrl.signal.aborted) throw new DOMException('closed', 'AbortError')
      arm(TUTOR_FIRST_BYTE_MS)
      let raw = ''
      // The safety filter runs on everything received so far, so unsafe text never shows.
      const full = await askTutor(
        payload,
        (chunk) => {
          arm()
          shown = filterReply((raw += chunk), replyLocale).text
          show(shown)
        },
        ctrl.signal,
      )
      show(filterReply(full, replyLocale).text)
      setNote(null)
    } catch (e) {
      if (ctrl.signal.aborted && !timedOut) {
        // Closed or moved on: drop an empty placeholder instead of leaving a blank bubble.
        setMessages((m) => (m.at(-1)?.role === 'assistant' && !m.at(-1)?.text ? m.slice(0, -1) : m))
        return
      }
      if (timedOut && shown.trim()) {
        // Slow connection: keep what arrived and say it stopped.
        show(shown, { cut: true })
        return
      }
      const reason: TutorFailure = timedOut
        ? 'timeout'
        : e instanceof TutorUnavailableError
          ? e.reason
          : 'http'
      if (e instanceof TutorUnavailableError) console.warn('AI Lab Guide:', e.message)
      setNote(t(failureNoteKey(reason)))
      const hint = nextOfflineHint(step, replyLocale, issueId, hintsUsed) ?? t('ai.error')
      show(hint, { offline: true, retry: canRetry(reason) ? q : undefined })
    } finally {
      window.clearTimeout(timer)
      if (abortRef.current === ctrl) abortRef.current = null
      inFlight.current = false
      setBusy(false)
    }
  }

  // Voice results arrive later; always call the newest `ask` (fresh history and busy flag).
  const askRef = useRef(ask)
  useEffect(() => {
    askRef.current = ask
  })

  function startListening() {
    // "Listening" goes on first, so a recognition that fails to start (and calls onEnd at
    // once) turns it off again instead of leaving the mic stuck on (B-95).
    setListening(true)
    try {
      const stop = listen(
        replyLocale,
        (text) => void askRef.current(text),
        () => setListening(false),
      )
      // Keep the stop function of a recognition that may still be running.
      if (stop) stopRef.current = stop
    } catch {
      setListening(false)
    }
  }

  function report(i: number) {
    const m = messages[i]
    if (!m || m.reported) return
    onReport?.(stripMarkdown(m.text))
    setMessages((all) => all.map((x, j) => (j === i ? { ...x, reported: true } : x)))
  }

  const suggestions: { key: string; safety?: boolean }[] = [
    { key: 'ai.suggest1' },
    { key: 'ai.suggest2' },
    { key: 'ai.suggest3', safety: true },
  ]

  return (
    <Sheet open={open} onClose={onClose} title={t('ai.title')} className="md:max-w-2xl">
      {/* Baso, the Lab Guide, on a peach strip: the guide's colour wherever he speaks. */}
      <div className="mb-3 flex items-end gap-3 rounded-[20px_20px_20px_6px] bg-tint-peach px-3 pt-2">
        <Baso pose={busy ? 'thinking' : 'hello'} className="-mb-1 w-14 shrink-0" />
        <p className="pb-2.5 text-xs text-ink-muted">{t('ai.disclaimer')}</p>
      </div>
      {note && (
        <Badge tone="warn" className="mb-3">
          <WifiOff className="size-3.5" aria-hidden /> {note}
        </Badge>
      )}
      {reader.note && (
        <p role="status" className="mb-3 text-xs text-ink-soft">
          {reader.note}
        </p>
      )}
      <div
        ref={listRef}
        className="mb-3 max-h-[50dvh] min-h-32 space-y-3 overflow-y-auto overscroll-contain pr-1 md:max-h-[60dvh]"
      >
        {messages.length === 0 && (
          <div className="space-y-2">
            <p className="text-sm text-ink-muted">{t('ai.intro')}</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s.key}
                  onClick={() => void ask(t(s.key), { safety: s.safety })}
                  className="clay clay-press min-h-11 rounded-[14px_14px_14px_4px] bg-clay-peach/70 px-3 py-1.5 text-start text-sm font-semibold text-[#303342]"
                >
                  {t(s.key)}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => {
          const last = i === messages.length - 1
          if (m.role === 'user')
            return (
              <div key={i} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-[16px_16px_4px_16px] bg-tint-sky px-3.5 py-2 text-base text-ink">
                  {m.text}
                </p>
              </div>
            )
          const Icon = m.offline ? Lightbulb : RUNG_ICON[m.rung ?? 0]
          return (
            <div key={i} className="flex justify-start">
              <div
                className={cn(
                  // The guide's answers are notebook notes (a peach margin rule), not chat bubbles.
                  'max-w-[94%] border-l-[3px] py-1 pr-1 pl-3.5 text-base',
                  m.offline
                    ? 'rounded-r-[12px] border-sun-500 bg-sun-50 py-2 dark:bg-sun-950/40'
                    : 'border-clay-peach',
                )}
              >
                <p className="mb-1 flex flex-wrap items-center gap-1.5 num text-[11px] font-semibold uppercase tracking-[0.08em] text-peach-ink dark:text-clay-peach">
                  <Icon className="size-3.5" aria-hidden />
                  {m.offline ? t('ai.savedHint') : t('ai.label')}
                  {!m.offline && m.rung !== undefined && (
                    <span className="rounded-full bg-surface px-1.5 py-px font-semibold normal-case tracking-normal text-ink-soft">
                      {t(RUNG_KEY[m.rung])}
                    </span>
                  )}
                </p>
                {m.text ? (
                  <RichReply text={m.text} />
                ) : busy && last ? (
                  <span className="flex gap-1 py-2" aria-label={t('ai.thinking')}>
                    {[0, 1, 2].map((d) => (
                      <span
                        key={d}
                        className="size-2 animate-pulse rounded-full bg-peach-ink motion-reduce:animate-none"
                        style={{ animationDelay: `${d * 150}ms` }}
                      />
                    ))}
                  </span>
                ) : null}
                {m.cut && <p className="mt-1 text-xs text-ink-soft">{t('ai.cut')}</p>}
                {m.text && !(busy && last) && (
                  <span className="mt-2 flex flex-wrap items-center gap-3 text-ink-soft">
                    {readAloud && (
                      <button
                        onClick={() => reader.read(stripMarkdown(m.text))}
                        aria-label={t('ai.speak')}
                        className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-surface hover:text-ink"
                      >
                        <Volume2 className="size-4" aria-hidden />
                      </button>
                    )}
                    {m.retry && (
                      <button
                        onClick={() => void ask(m.retry!)}
                        disabled={busy}
                        className="flex min-h-11 items-center gap-1 rounded-full px-2 text-xs font-semibold hover:text-ink"
                      >
                        <RotateCcw className="size-3.5" aria-hidden /> {t('ai.retry')}
                      </button>
                    )}
                    {!m.offline && (
                      <button
                        onClick={() => report(i)}
                        aria-label={m.reported ? t('ai.reported') : t('ai.report')}
                        disabled={m.reported}
                        className={cn(
                          'flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full px-2 hover:bg-surface hover:text-ink',
                          m.reported && 'text-ok',
                        )}
                      >
                        <Flag className="size-4" aria-hidden />
                        {m.reported && (
                          <span className="text-xs font-semibold">{t('ai.reported')}</span>
                        )}
                      </button>
                    )}
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void ask(input)
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('ai.placeholder')}
          maxLength={500}
          className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-base text-ink placeholder:text-ink-soft focus:border-sun-500 focus:outline-none focus:ring-2 focus:ring-sun-500/30"
          aria-label={t('ai.placeholder')}
        />
        {allowVoice && canListen() && (
          <Button
            type="button"
            variant={listening ? 'danger' : 'outline'}
            aria-label={t('ai.holdToTalk')}
            aria-pressed={listening}
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return
              holdRef.current = true
              startListening()
            }}
            onPointerUp={() => {
              if (holdRef.current) stopRef.current()
            }}
            onPointerLeave={() => holdRef.current && listening && stopRef.current()}
            onKeyDown={(e) => {
              // Keyboard and switch users: Enter or Space toggles listening.
              if (e.key !== 'Enter' && e.key !== ' ') return
              e.preventDefault()
              holdRef.current = false
              if (listening) stopRef.current()
              else startListening()
            }}
          >
            <Mic className="size-5" />
          </Button>
        )}
        <Button type="submit" disabled={busy || !input.trim()} aria-label={t('ai.send')}>
          <Send className="size-5" />
        </Button>
      </form>
      {listening && <p className="mt-2 text-sm font-semibold text-danger">{t('ai.listening')}</p>}
      {/* Screen readers hear each finished reply once, not every streamed chunk. */}
      <p className="sr-only" aria-live="polite">
        {busy
          ? ''
          : stripMarkdown([...messages].reverse().find((m) => m.role === 'assistant')?.text ?? '')}
      </p>
    </Sheet>
  )
}
