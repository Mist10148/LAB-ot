/**
 * The Lab Book assistant (P8-309, P8-310): questions about the group's own journal. Before
 * the first question it shows exactly what will be sent. Suggested questions come from their
 * own pages, an answer can be kept as a note to self on its page, and every failure says why
 * in one line (Task 1's reasons) with no retry loop: the journal keeps working without it.
 * Signing in (anonymously, for a student alone) happens only when they first tap Ask.
 */
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Bot, NotebookPen, Send, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { askLabBook, TutorUnavailableError, type TutorFailure } from '@/features/ai/client'
import { TUTOR_FIRST_BYTE_MS, TUTOR_IDLE_MS } from '@/features/ai/AiTeacherPanel'
import { buildLabBookContext } from '@/features/ai/labbookContext'
import { RichReply } from '@/features/ai/markdown'
import { filterReply } from '@/features/ai/safety'
import { useSettings } from '@/lib/settings'
import type { JournalPage } from './journal'
import { GENERAL_NOTES, useLabNotes } from './notes'

interface Turn {
  role: 'user' | 'assistant'
  text: string
  /** The journal page the question was about, where a kept note goes. */
  page?: string
  question?: string
  saved?: boolean
  cut?: boolean
}

export interface Suggestion {
  text: string
  page: string
}

/** Up to three questions from the group's own found pages. */
export function suggestions(pages: readonly JournalPage[], t: TFunction): Suggestion[] {
  const found = pages.filter((p) => p.found)
  const out: Suggestion[] = []
  const lesson = found.find((p) => p.section === 'lessons')
  if (lesson)
    out.push({ text: t('labAssistant.sugWhy', { title: lesson.title }), page: lesson.key })
  const seen = found.find((p) => p.section === 'materials' && p.saw.length)
  if (seen) out.push({ text: t('labAssistant.sugSaw', { title: seen.title }), page: seen.key })
  const risky = found.find((p) => p.section === 'materials' && p.safety.length && p !== seen)
  if (risky) out.push({ text: t('labAssistant.sugSafe', { title: risky.title }), page: risky.key })
  if (!out.length) out.push({ text: t('labAssistant.sugStart'), page: GENERAL_NOTES })
  return out.slice(0, 3)
}

const FAIL_KEYS: readonly TutorFailure[] = [
  'not_configured',
  'offline',
  'rate_limited',
  'solo_limit',
  'unauthorized',
  'setup',
  'unreachable',
  'ai_off',
  'timeout',
]

/**
 * Why the assistant could not answer, in the Lab Book's words (P8-310): the tutor's notes
 * promise a saved hint, and here the journal itself is what keeps working.
 */
export function labFailureKey(reason: TutorFailure): string {
  return `labAssistant.fail.${FAIL_KEYS.includes(reason) ? reason : 'other'}`
}

/** The found page a question names, for where to keep its answer. */
export function pageForQuestion(pages: readonly JournalPage[], q: string): string {
  const text = q.toLowerCase()
  const hit = pages
    .filter((p) => p.found && p.title.length > 2 && text.includes(p.title.toLowerCase()))
    .sort((a, b) => b.title.length - a.title.length)[0]
  return hit?.key ?? GENERAL_NOTES
}

export function LabAssistant({
  open,
  onClose,
  pages,
  reflections,
  privateWords,
  docked = false,
}: {
  open: boolean
  /** On a laptop: a panel beside the book instead of a sheet over it (board F9). */
  docked?: boolean
  onClose: () => void
  pages: readonly JournalPage[]
  reflections: readonly string[]
  privateWords: readonly string[]
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const addNote = useLabNotes((s) => s.add)
  const context = useMemo(
    () => buildLabBookContext({ pages, reflections, privateWords, locale, t }),
    [pages, reflections, privateWords, locale, t],
  )
  const sugs = useMemo(() => suggestions(pages, t), [pages, t])
  const [turns, setTurns] = useState<Turn[]>([])
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const titleId = useId()
  useEffect(() => () => abortRef.current?.abort(), [])

  async function ask(q: string, page = pageForQuestion(pages, q)) {
    const text = q.trim()
    if (!text || busy) return
    setBusy(true)
    setNote(null)
    setQuestion('')
    const history = turns.filter((x) => x.text && !x.cut).map(({ role, text }) => ({ role, text }))
    setTurns((m) => [
      ...m,
      { role: 'user', text },
      { role: 'assistant', text: '', page, question: text },
    ])
    const show = (reply: string, extra: Partial<Turn> = {}) =>
      setTurns((m) => [...m.slice(0, -1), { ...m[m.length - 1], text: reply, ...extra }])
    const ctrl = new AbortController()
    abortRef.current = ctrl
    let timedOut = false
    let timer = 0
    const arm = (ms = TUTOR_IDLE_MS) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        timedOut = true
        ctrl.abort()
      }, ms)
    }
    let shown = ''
    try {
      arm(TUTOR_FIRST_BYTE_MS)
      let raw = ''
      // The safety filter runs on everything received so far, so unsafe text never shows.
      const full = await askLabBook(
        { language: locale, question: text, context, history },
        (chunk) => {
          arm()
          shown = filterReply((raw += chunk), locale).text
          show(shown)
        },
        ctrl.signal,
      )
      show(filterReply(full, locale).text)
    } catch (e) {
      if (ctrl.signal.aborted && !timedOut) {
        setTurns((m) => (m.at(-1)?.role === 'assistant' && !m.at(-1)?.text ? m.slice(0, -1) : m))
        return
      }
      if (timedOut && shown.trim()) {
        show(shown, { cut: true })
        return
      }
      const reason: TutorFailure = timedOut
        ? 'timeout'
        : e instanceof TutorUnavailableError
          ? e.reason
          : 'http'
      if (e instanceof TutorUnavailableError) console.warn('Lab Book assistant:', e.message)
      // No answer, no bubble: one line says why, and asking again is up to them.
      setTurns((m) => m.slice(0, -1))
      setNote(t(labFailureKey(reason)))
    } finally {
      window.clearTimeout(timer)
      if (abortRef.current === ctrl) abortRef.current = null
      setBusy(false)
    }
  }

  function keep(i: number) {
    const turn = turns[i]
    if (!turn || turn.saved || !turn.text) return
    addNote(turn.page ?? GENERAL_NOTES, {
      question: turn.question ?? '',
      text: turn.text,
      at: Date.now(),
    })
    setTurns((m) => m.map((x, j) => (j === i ? { ...x, saved: true } : x)))
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void ask(question)
  }

  const body = (
    <div className="space-y-4" data-testid="lab-assistant" data-lab-assistant>
      <details open={turns.length === 0} className="rounded-xl border border-line p-3">
        <summary className="min-h-11 cursor-pointer font-semibold">
          {t('labAssistant.willSee')}
        </summary>
        <pre
          data-testid="lab-assistant-context"
          className="mt-2 max-h-56 overflow-y-auto font-sans text-xs whitespace-pre-wrap text-ink-soft"
        >
          {context}
        </pre>
        <p className="mt-2 text-xs text-ink-muted">{t('labAssistant.privacy')}</p>
      </details>

      {turns.length > 0 && (
        <ul className="space-y-3" aria-live="polite">
          {turns.map((m, i) => (
            <li
              key={i}
              className={
                m.role === 'user'
                  ? 'ml-8 rounded-2xl bg-brand-50 px-3 py-2 text-sm dark:bg-brand-950/60'
                  : 'mr-4 space-y-2 rounded-2xl bg-surface-2 px-3 py-2 text-sm'
              }
            >
              {m.role === 'assistant' ? (
                <>
                  <div className="flex gap-2">
                    <Bot className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />
                    {m.text ? (
                      <RichReply text={m.text} />
                    ) : (
                      <p className="text-ink-soft">{t('labAssistant.thinking')}</p>
                    )}
                  </div>
                  {m.cut && <p className="text-xs text-ink-soft">{t('ai.cut')}</p>}
                  {m.text && !busy && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-11"
                      disabled={m.saved}
                      onClick={() => keep(i)}
                    >
                      <NotebookPen className="size-4" aria-hidden />
                      {m.saved ? t('labAssistant.saved') : t('labAssistant.save')}
                    </Button>
                  )}
                </>
              ) : (
                m.text
              )}
            </li>
          ))}
        </ul>
      )}

      {note && (
        <p
          role="status"
          className="rounded-xl border border-sun-200 bg-sun-50 px-3 py-2 text-sm dark:border-sun-800 dark:bg-sun-950/40"
        >
          {note}
        </p>
      )}

      {turns.length === 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">{t('labAssistant.try')}</p>
          <ul className="flex flex-wrap gap-2">
            {sugs.map((s) => (
              <li key={s.text}>
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-11 text-left"
                  disabled={busy}
                  onClick={() => void ask(s.text, s.page)}
                >
                  {s.text}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={onSubmit} className="flex gap-2">
        <label className="flex-1">
          <span className="sr-only">{t('labAssistant.question')}</span>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={500}
            placeholder={t('labAssistant.question')}
            className="min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm"
          />
        </label>
        <Button type="submit" disabled={busy || !question.trim()} className="min-h-11">
          <Send className="size-4" aria-hidden />
          {t('labAssistant.ask')}
        </Button>
      </form>
    </div>
  )
  if (docked)
    return (
      <aside
        aria-labelledby={titleId}
        className="sticky top-4 flex max-h-[calc(100dvh-8rem)] w-[23.5rem] shrink-0 flex-col self-start overflow-hidden rounded-[22px] border-[3px] border-edge bg-surface shadow-drop"
      >
        <div className="flex items-center gap-2.5 border-b-[2.5px] border-edge bg-tint-lilac px-4 py-2.5">
          <Bot className="size-6 shrink-0" aria-hidden />
          <h2 id={titleId} className="flex-1 font-display text-lg leading-tight font-extrabold">
            {t('labAssistant.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="grid size-12 shrink-0 place-items-center rounded-full border-[2.5px] border-edge bg-surface text-ink"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto p-4">{body}</div>
      </aside>
    )
  return (
    <Sheet open={open} onClose={onClose} title={t('labAssistant.title')}>
      {body}
    </Sheet>
  )
}
