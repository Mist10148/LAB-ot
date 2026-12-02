import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bot, Flag, Mic, Send, Volume2, WifiOff } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import type { Locale, Step } from '@/content/types'
import { canListen, listen, speak } from '@/lib/speech'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { askTutor, TutorUnavailableError } from './client'
import type { TutorPayload, TutorTurn } from './context'
import { filterReply } from './safety'

interface Message extends TutorTurn {
  offline?: boolean
  reported?: boolean
}

/** A reply that takes longer than this falls back to the prepared hints. */
export const TUTOR_TIMEOUT_MS = 30_000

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
 * Chat + push-to-talk AI Teacher (FR-50–FR-57). Answers stream from the Edge
 * Function; offline or unconfigured, it falls back to prepared hints.
 */
export function AiTeacherPanel({
  open,
  onClose,
  step,
  allowVoice,
  buildPayload,
  issueId,
  hintsUsed,
  onAsked,
  onReport,
}: {
  open: boolean
  onClose: () => void
  step: Step
  allowVoice: boolean
  buildPayload: (question: string, history: TutorTurn[]) => Promise<TutorPayload>
  issueId?: string
  hintsUsed: number
  onAsked: (question: string) => void
  /** Flag an AI reply for the teacher (stored as an event and synced). */
  onReport?: (text: string) => void
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [offlineNote, setOfflineNote] = useState<string | null>(null)
  const stopRef = useRef<() => void>(() => undefined)
  const abortRef = useRef<AbortController | null>(null)

  // Closing the panel, changing step or leaving the page cancels the request.
  useEffect(() => {
    if (!open) abortRef.current?.abort()
  }, [open])
  useEffect(() => {
    abortRef.current?.abort()
    setMessages([])
    setOfflineNote(null)
  }, [step.id])
  useEffect(
    () => () => {
      abortRef.current?.abort()
      stopRef.current()
    },
    [],
  )

  async function ask(question: string) {
    const q = question.trim()
    if (!q || busy) return
    setInput('')
    setBusy(true)
    const history = messages.filter((m) => !m.offline).map(({ role, text }) => ({ role, text }))
    setMessages((m) => [...m, { role: 'user', text: q }, { role: 'assistant', text: '' }])
    onAsked(q)
    const ctrl = new AbortController()
    abortRef.current = ctrl
    let timedOut = false
    const timer = window.setTimeout(() => {
      timedOut = true
      ctrl.abort()
    }, TUTOR_TIMEOUT_MS)
    const show = (text: string) =>
      setMessages((m) => [...m.slice(0, -1), { role: 'assistant', text }])
    try {
      const payload = await buildPayload(q, history)
      let raw = ''
      // The safety filter runs on everything received so far, so unsafe text never shows.
      const full = await askTutor(
        payload,
        (chunk) => show(filterReply((raw += chunk), locale).text),
        ctrl.signal,
      )
      show(filterReply(full, locale).text)
      setOfflineNote(null)
    } catch (e) {
      if (ctrl.signal.aborted && !timedOut) return // closed or moved on: say nothing
      const reason = timedOut ? 'timeout' : e instanceof TutorUnavailableError ? e.reason : 'http'
      setOfflineNote(
        reason === 'not_configured'
          ? t('ai.notConfigured')
          : reason === 'offline'
            ? t('ai.offlineBadge')
            : reason === 'rate_limited'
              ? t('ai.rateLimited')
              : t('ai.error'),
      )
      const hint = nextOfflineHint(step, locale, issueId, hintsUsed) ?? t('ai.error')
      setMessages((m) => [...m.slice(0, -1), { role: 'assistant', text: hint, offline: true }])
    } finally {
      window.clearTimeout(timer)
      if (abortRef.current === ctrl) abortRef.current = null
      setBusy(false)
    }
  }

  // Voice results arrive later; always call the newest `ask` (fresh history and busy flag).
  const askRef = useRef(ask)
  useEffect(() => {
    askRef.current = ask
  })

  function startListening() {
    try {
      stopRef.current = listen(
        locale,
        (text) => void askRef.current(text),
        () => setListening(false),
      )
      setListening(true)
    } catch {
      setListening(false)
    }
  }

  function report(i: number) {
    const m = messages[i]
    if (!m || m.reported) return
    onReport?.(m.text)
    setMessages((all) => all.map((x, j) => (j === i ? { ...x, reported: true } : x)))
  }

  return (
    <Sheet open={open} onClose={onClose} title={t('ai.title')}>
      <p className="mb-2 text-xs text-ink-soft">{t('ai.disclaimer')}</p>
      {offlineNote && (
        <Badge tone="warn" className="mb-2">
          <WifiOff className="size-3.5" /> {offlineNote}
        </Badge>
      )}
      <div className="mb-3 max-h-[45vh] space-y-2 overflow-y-auto" aria-live="polite">
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {['ai.suggest1', 'ai.suggest2', 'ai.suggest3'].map((k) => (
              <button
                key={k}
                onClick={() => void ask(t(k))}
                className="rounded-full border border-brand-600 px-3 py-1.5 text-sm font-semibold text-accent-ink"
              >
                {t(k)}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
            <div
              className={cn(
                'max-w-[85%] rounded-2xl px-3 py-2 text-base',
                m.role === 'user' ? 'bg-brand-700 text-white' : 'bg-surface-2 text-ink',
              )}
            >
              {m.role === 'assistant' && (
                <p className="mb-0.5 flex items-center gap-1 text-[11px] font-bold text-accent-ink">
                  <Bot className="size-3.5" /> {t('ai.label')}
                </p>
              )}
              {m.text || (busy && i === messages.length - 1 ? '…' : '')}
              {m.role === 'assistant' && m.text && (
                <span className="mt-1 flex gap-3">
                  <button
                    onClick={() => speak(m.text, locale)}
                    aria-label={t('ai.speak')}
                    className="text-ink-soft"
                  >
                    <Volume2 className="size-4" />
                  </button>
                  {!m.offline && (
                    <button
                      onClick={() => report(i)}
                      aria-label={m.reported ? t('ai.reported') : t('ai.report')}
                      disabled={m.reported}
                      className={cn(
                        'flex items-center gap-1 text-ink-soft',
                        m.reported && 'text-ok',
                      )}
                    >
                      <Flag className="size-4" />
                      {m.reported && (
                        <span className="text-xs font-semibold">{t('ai.reported')}</span>
                      )}
                    </button>
                  )}
                </span>
              )}
            </div>
          </div>
        ))}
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
          className="min-h-12 flex-1 rounded-xl border border-line px-3"
          aria-label={t('ai.placeholder')}
        />
        {allowVoice && canListen() && (
          <Button
            variant={listening ? 'danger' : 'outline'}
            aria-label={t('ai.holdToTalk')}
            onPointerDown={startListening}
            onPointerUp={() => stopRef.current()}
            onPointerLeave={() => listening && stopRef.current()}
          >
            <Mic className="size-5" />
          </Button>
        )}
        <Button type="submit" disabled={busy || !input.trim()} aria-label={t('ai.send')}>
          <Send className="size-5" />
        </Button>
      </form>
      {listening && <p className="mt-2 text-sm font-semibold text-danger">{t('ai.listening')}</p>}
    </Sheet>
  )
}
