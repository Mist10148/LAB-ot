import { CheckSquare, ShieldAlert, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { tr } from '@/content'
import type { Check } from '@/content/types'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

/**
 * Self-report confirmations for steps the camera cannot verify (FR-25). Forbidden-item
 * (`absent`) checks are listed too when the camera can't rule the item out, so a safety
 * check never passes silently.
 */
export function SelfReport({
  checks,
  confirmed,
  onToggle,
  canRuleOut = () => false,
  lookalikeSeen = () => undefined,
}: {
  checks: Check[]
  confirmed: string[]
  onToggle: (id: string, on: boolean) => void
  /** True when the camera itself can prove the forbidden class is absent. */
  canRuleOut?: (detectClass: string) => boolean
  /** A lookalike class the camera sees for this forbidden class (e.g. "bottle"), if any. */
  lookalikeSeen?: (detectClass: string) => string | undefined
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const items = checks.flatMap((c) => {
    if (c.type === 'self_report')
      return [{ id: c.id, text: tr(c.question, locale), safety: false, warn: undefined }]
    if (c.type === 'absent' && !canRuleOut(c.detectClass))
      return [
        {
          id: c.id,
          text: c.confirm ? tr(c.confirm, locale) : t('player.confirmAbsent'),
          safety: true,
          warn: lookalikeSeen(c.detectClass),
        },
      ]
    return []
  })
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
              on ? 'border-brand-700 bg-brand-50 dark:bg-brand-950/60' : 'border-line bg-surface',
            )}
          >
            {on ? (
              <CheckSquare className="size-6 shrink-0 text-accent-ink" aria-hidden />
            ) : (
              <Square className="size-6 shrink-0 text-ink-soft" aria-hidden />
            )}
            <span className="flex-1">
              {c.text}
              {c.warn && (
                <span role="alert" className="mt-1 block text-sm font-semibold text-danger">
                  {t('player.lookalikeWarn', { item: c.warn })}
                </span>
              )}
            </span>
            {c.safety && <ShieldAlert className="size-5 shrink-0 text-danger" aria-hidden />}
          </button>
        )
      })}
    </div>
  )
}
