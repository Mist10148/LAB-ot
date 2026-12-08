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
      className="overflow-hidden rounded-2xl border-[2.5px] border-[#1b1b2f] bg-[#1b1b2f] text-sm text-white dark:border-sun-300"
    >
      <div aria-hidden className="hazard-stripes h-3" />
      <div className="space-y-2 p-4">
        <p className="flex items-center gap-2 font-display text-base font-extrabold text-sun-300">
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
            <p className="text-xs text-white/75">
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
    </div>
  )
}
