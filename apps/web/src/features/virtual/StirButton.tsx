import { Soup } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { type BenchPour, type BenchSource, type BenchVessel } from './bench-shared'

/**
 * "Stir the mixture" (P8-256): a plain button for a step whose lesson has a `stir` source,
 * so nobody needs a circular drag. It runs the same engine action as everything else, so
 * keyboard, screen reader and checks see one thing. It stays grey until the amounts the
 * step asks for are right (`ready`), and the step's check needs it to have been used.
 */
export function StirButton({
  sources,
  vessels,
  pour,
  ready,
}: {
  sources: readonly BenchSource[]
  vessels: readonly BenchVessel[]
  pour: BenchPour
  ready: boolean
}) {
  const { t } = useTranslation()
  const stir = sources.find((s) => s.action === 'stir')
  const cup = stir && vessels.find((v) => stir.into?.includes(v.id))
  if (!stir || !cup) return null
  const off = !ready || !pour.canPour
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        data-testid="bench-stir"
        disabled={off}
        title={off ? t('player.stirNotYet') : stir.label}
        onClick={() => pour.pour(cup.id, stir.id, 'button')}
        className={cn(
          'flex min-h-11 items-center gap-2 rounded-xl border-2 px-4 font-semibold',
          'border-brand-700 bg-brand-50 text-ink hover:bg-brand-100',
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2',
          'focus-visible:outline-brand-700 disabled:border-line disabled:bg-surface-2',
          'disabled:text-ink-soft disabled:opacity-70 dark:bg-brand-950/60',
        )}
      >
        <Soup className="size-5" aria-hidden />
        <span>{stir.label}</span>
      </button>
      {off && <p className="text-xs text-ink-soft">{t('player.stirNotYet')}</p>}
    </div>
  )
}
