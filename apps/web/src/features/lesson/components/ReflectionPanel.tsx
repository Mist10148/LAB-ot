import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { tr } from '@/content'
import type { Reflection } from '@/content/types'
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
  const submittedAll = reflections.every((r) => answers[r.id] !== undefined)

  const toggle = (id: string, opt: string) => {
    const cur = (draft[id] as string[] | undefined) ?? []
    setDraft({ ...draft, [id]: cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt] })
  }

  return (
    <div className="space-y-4">
      {reflections.map((r) => {
        const submitted = answers[r.id] !== undefined
        return (
          <fieldset key={r.id} className="space-y-2 rounded-2xl bg-white p-3 ring-1 ring-slate-200" disabled={submitted}>
            <legend className="px-1 font-bold">{tr(r.prompt, locale)}</legend>
            {r.type === 'short' ? (
              <textarea
                className="min-h-20 w-full rounded-xl border border-slate-300 p-2"
                placeholder={t('player.yourAnswer')}
                value={(draft[r.id] as string) ?? ''}
                onChange={(e) => setDraft({ ...draft, [r.id]: e.target.value })}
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
                        on ? 'border-brand-700 bg-brand-50' : 'border-slate-200',
                        graded && correct && 'ring-2 ring-ok',
                      )}
                    >
                      {tr(o.label, locale)}
                    </button>
                  )
                })}
              </div>
            )}
          </fieldset>
        )
      })}
      {!submittedAll && (
        <Button
          block
          onClick={() => {
            for (const r of reflections) if (answers[r.id] === undefined) onSubmit(r.id, draft[r.id] ?? (r.type === 'short' ? '' : []))
          }}
        >
          {t('player.reflectionSubmit')}
        </Button>
      )}
    </div>
  )
}
