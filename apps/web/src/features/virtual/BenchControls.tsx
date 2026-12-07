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
  vessels,
  sources,
  pour,
  variant = 'page',
  showPour = true,
  showSummary = true,
}: Pick<BenchProps, 'vessels' | 'sources'> & {
  pour: BenchPour
  /** `overlay` is the compact style used inside the AR overlay. */
  variant?: 'page' | 'overlay'
  /** False in View only mode: nothing pours. */
  showPour?: boolean
  showSummary?: boolean
}) {
  const { t } = useTranslation()
  const summary = [pour.notice, colorSummary(t, vessels)].filter(Boolean).join(' · ')
  const overlay = variant === 'overlay'
  // The chosen source's action names the buttons, and only its own vessels are offered.
  const chosen = sources.find((s) => s.id === pour.source)
  const targets = chosen?.into ? vessels.filter((v) => chosen.into!.includes(v.id)) : vessels
  const actionKey = `player.action_${chosen?.action ?? 'pour'}`
  return (
    <>
      {showPour && sources.length > 0 && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('player.source')}>
          {sources.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={pour.source === s.id}
              // One tab stop for the group; arrow keys move and choose (WAI-ARIA radio
              // group pattern, B-118).
              tabIndex={pour.source === s.id || (!pour.source && i === 0) ? 0 : -1}
              onKeyDown={(e) => {
                const step =
                  e.key === 'ArrowRight' || e.key === 'ArrowDown'
                    ? 1
                    : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                      ? -1
                      : 0
                const to =
                  e.key === 'Home' ? 0 : e.key === 'End' ? sources.length - 1 : step ? i + step : -1
                if (to === -1) return
                e.preventDefault()
                const next = sources[(to + sources.length) % sources.length]
                pour.setSource(next.id)
                const radios =
                  e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]')
                radios?.[(to + sources.length) % sources.length]?.focus()
              }}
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
      {showPour && pour.canPour && targets.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('player.pourTargets')}>
          {targets.map((v) => (
            <Button
              key={v.id}
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={() => pour.pour(v.id, undefined, 'button')}
            >
              {t(actionKey, { target: cupName(t, v.label), source: chosen?.label ?? '' })}
            </Button>
          ))}
        </div>
      )}
      {/* A knocked-over vessel can always be stood up, from the keyboard too (Job D). */}
      {showPour && vessels.some((v) => v.tipped) && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('player.tippedOver')}>
          {vessels
            .filter((v) => v.tipped)
            .map((v) => (
              <Button
                key={v.id}
                variant="outline"
                size="sm"
                className="min-h-11 border-sun-500"
                onClick={() => pour.standUp(v.id)}
              >
                {t('player.standUp', { target: cupName(t, v.label) })}
              </Button>
            ))}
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
