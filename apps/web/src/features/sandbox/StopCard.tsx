import { useTranslation } from 'react-i18next'
import { OctagonX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { tr } from '@/content'
import type { Locale } from '@/content/types'
import type { ComboWarning } from '@/features/rules/hazards'
import { comboItemName } from '@/features/rules/hazards'

/**
 * The stop warning for a dangerous pair (P8-65): what the two would make, why, and the
 * source. `blocked` says LAB-ot did not pour it (Virtual); in the Real lab it only warns.
 * Announced at once (role="alert").
 */
export function StopCard({
  warning,
  keepAlone,
  blocked,
  locale,
  onDismiss,
}: {
  warning?: ComboWarning | null
  keepAlone?: boolean
  blocked: boolean
  locale: Locale
  onDismiss: () => void
}) {
  const { t } = useTranslation()
  if (!warning && !keepAlone) return null
  return (
    <div
      role="alert"
      className="space-y-2 rounded-2xl border-2 border-danger bg-red-50 p-4 text-sm text-ink dark:bg-red-950/40"
    >
      <p className="flex items-center gap-2 text-base font-bold text-danger">
        <OctagonX className="size-5" aria-hidden />
        {t('sandbox.stopTitle')}
      </p>
      {warning ? (
        <>
          <p className="font-semibold">
            {t('sandbox.stopBody', {
              a: tr(comboItemName(warning.a), locale),
              b: tr(comboItemName(warning.b), locale),
              produces: tr(warning.pair.produces, locale),
            })}
          </p>
          <p>{tr(warning.pair.why, locale)}</p>
          <p className="text-xs text-ink-muted">
            {t('sandbox.stopSource', { source: warning.pair.source })}
          </p>
        </>
      ) : (
        <p>{t('sandbox.keepAlone')}</p>
      )}
      {blocked && <p className="font-semibold">{t('sandbox.stopBlocked')}</p>}
      <Button size="sm" variant="outline" onClick={onDismiss}>
        {t('sandbox.dismiss')}
      </Button>
    </div>
  )
}
