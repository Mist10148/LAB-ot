import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { tr } from '@/content'
import type { Reflection } from '@/content/types'
import { shortAnswerIssue, type ShortIssue } from '@/features/lesson/shortAnswer'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

/** Explain-stage questions: multi-select (auto-checked) and short answers (teacher-reviewed). */
export function ReflectionPanel({
  reflections,
  answers,
  onSubmit,
}: {
  reflections: Reflection[]
  answers: Record<string, string[] | string>
  onSubmit: (id: string, answer: string[] | string) => void
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const [draft, setDraft] = useState<Record<string, string[] | string>>(answers)
  const [prevAnswers, setPrevAnswers] = useState(answers)
  /** Short answers nudged for missing words once: the next press sends them as written. */
  const [nudged, setNudged] = useState<Record<string, ShortIssue>>({})
  if (prevAnswers !== answers) {
    // Answers restored or submitted elsewhere: keep the draft in step.
    setPrevAnswers(answers)
    setDraft((d) => ({ ...d, ...answers }))
  }
  const submittedAll = reflections.every((r) => answers[r.id] !== undefined)
  const filled = (r: Reflection) => {
    const v = draft[r.id]
    return Array.isArray(v) ? v.length > 0 : typeof v === 'string' && v.trim().length > 0
  }
  const pending = reflections.filter((r) => answers[r.id] === undefined)
  const ready = pending.length > 0 && pending.every(filled)

  const toggle = (id: string, opt: string) => {
    const cur = (draft[id] as string[] | undefined) ?? []
    setDraft({ ...draft, [id]: cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt] })
  }

  return (
    <div className="space-y-4">
      {reflections.map((r) => {
        const submitted = answers[r.id] !== undefined
        return (
          <fieldset
            key={r.id}
            className="space-y-2 rounded-2xl bg-surface p-3 ring-1 ring-line [&>:not(legend)]:clear-both"
            disabled={submitted}
          >
            <legend className="float-left mb-2 w-full px-1 font-bold">
              {tr(r.prompt, locale)}
            </legend>
            {r.type === 'short' ? (
              <textarea
                className="min-h-20 w-full rounded-xl border border-line p-2"
                placeholder={t('player.yourAnswer')}
                value={(draft[r.id] as string) ?? ''}
                onChange={(e) => {
                  setDraft({ ...draft, [r.id]: e.target.value })
                  if (nudged[r.id]) setNudged({ ...nudged, [r.id]: null })
                }}
              />
            ) : (
              <div className="flex flex-wrap gap-2">
                {r.options?.map((o) => {
                  const on = ((draft[r.id] as string[]) ?? []).includes(o.id)
                  const graded = submitted && r.answer
                  const correct = r.answer?.includes(o.id)
                  return (
                    <button
                      key={o.id}
                      onClick={() => toggle(r.id, o.id)}
                      aria-pressed={on}
                      className={cn(
                        'min-h-11 rounded-xl border-2 px-3 text-sm font-semibold',
                        on ? 'border-brand-700 bg-brand-50 dark:bg-brand-950/60' : 'border-line',
                        graded && correct && 'ring-2 ring-ok',
                      )}
                    >
                      {tr(o.label, locale)}
                    </button>
                  )
                })}
              </div>
            )}
            {nudged[r.id] && (
              <p role="alert" className="text-sm font-semibold text-warn">
                {t(
                  nudged[r.id] === 'short'
                    ? 'player.reflectionTooShort'
                    : 'player.reflectionKeyword',
                )}
              </p>
            )}
          </fieldset>
        )
      })}
      {!submittedAll && (
        <Button
          block
          disabled={!ready}
          onClick={() => {
            // A short answer must be a real attempt (P8-235); missing key words nudge once.
            const issues: Record<string, ShortIssue> = {}
            for (const r of pending) {
              const v = draft[r.id]
              if (r.type !== 'short' || typeof v !== 'string') continue
              const issue = shortAnswerIssue(v, r.keywords)
              if (issue === 'short' || (issue === 'keyword' && nudged[r.id] !== 'keyword'))
                issues[r.id] = issue
            }
            if (Object.keys(issues).length) {
              setNudged({ ...nudged, ...issues })
              return
            }
            for (const r of pending) {
              const v = draft[r.id]
              onSubmit(r.id, typeof v === 'string' ? v.trim() : (v ?? []))
            }
          }}
        >
          {t('player.reflectionSubmit')}
        </Button>
      )}
      {!submittedAll && !ready && (
        <p className="text-center text-sm text-ink-soft">{t('player.reflectionAll')}</p>
      )}
    </div>
  )
}
