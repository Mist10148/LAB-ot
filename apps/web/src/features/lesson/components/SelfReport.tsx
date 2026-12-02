import { CheckSquare, Square } from 'lucide-react'
import { tr } from '@/content'
import type { Check } from '@/content/types'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

/** Self-report confirmations for steps the camera cannot verify (FR-25). */
export function SelfReport({
  checks,
  confirmed,
  onToggle,
}: {
  checks: Check[]
  confirmed: string[]
  onToggle: (id: string, on: boolean) => void
}) {
  const locale = useSettings((s) => s.locale)
  const items = checks.filter((c): c is Extract<Check, { type: 'self_report' }> => c.type === 'self_report')
  if (!items.length) return null
  return (
    <div className="space-y-2">
      {items.map((c) => {
        const on = confirmed.includes(c.id)
        return (
          <button
            key={c.id}
            onClick={() => onToggle(c.id, !on)}
            aria-pressed={on}
            className={cn(
              'flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 px-4 text-left font-semibold',
              on ? 'border-brand-700 bg-brand-50' : 'border-slate-200 bg-white',
            )}
          >
            {on ? <CheckSquare className="size-6 text-brand-700" aria-hidden /> : <Square className="size-6 text-slate-400" aria-hidden />}
            {tr(c.question, locale)}
          </button>
        )
      })}
    </div>
  )
}
