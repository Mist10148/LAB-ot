/**
 * Keyboard and screen-reader controls shared by the 2D bench, the 3D bench and the AR
 * overlay (P8-13): the source radiogroup, the "Pour into …" buttons and the aria-live
 * colour summary. Every pour a pointer can make can also be made here.
 */
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { colorSummary, cupName, type BenchPour, type BenchProps } from './bench-shared'

export function BenchControls({
  cups,
  sources,
  balloon,
  pour,
  variant = 'page',
  showPour = true,
  showSummary = true,
}: Pick<BenchProps, 'cups' | 'sources' | 'balloon'> & {
  pour: BenchPour
  /** `overlay` is the compact style used inside the AR overlay. */
  variant?: 'page' | 'overlay'
  /** False in View only mode: nothing pours. */
  showPour?: boolean
  showSummary?: boolean
}) {
  const { t } = useTranslation()
  const summary = colorSummary(t, cups)
  const overlay = variant === 'overlay'
  return (
    <>
      {showPour && sources.length > 0 && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('player.source')}>
          {sources.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={pour.source === s.id}
              onClick={() => pour.setSource(s.id)}
              className={cn(
                'min-h-11 px-3 text-sm font-semibold',
                overlay
                  ? 'rounded-lg border border-line aria-checked:bg-sun-300'
                  : cn(
                      'rounded-xl border-2',
                      pour.source === s.id
                        ? 'border-brand-700 bg-brand-50 dark:bg-brand-950/60'
                        : 'border-line bg-surface',
                    ),
              )}
            >
              {s.icon} {s.label}
            </button>
          ))}
        </div>
      )}
      {showPour && pour.canPour && (cups.length > 0 || balloon) && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('player.pourTargets')}>
          {cups.map((c) => (
            <Button
              key={c.id}
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={() => pour.pour(c.id)}
            >
              {t('player.pourInto', { target: cupName(t, c.label) })}
            </Button>
          ))}
          {balloon && (
            <Button
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={() => pour.pour(null)}
            >
              {t('player.pourIntoBottle')}
            </Button>
          )}
        </div>
      )}
      {showPour && !pour.canPour && (
        <p className={cn('text-sm', !overlay && 'text-ink-soft')}>{t('player.benchNoLiquid')}</p>
      )}
      {/* Always mounted, so screen readers announce the first colour change too. */}
      {showSummary && (
        <p className="text-sm text-ink-soft empty:hidden" aria-live="polite">
          {summary}
        </p>
      )}
    </>
  )
}
