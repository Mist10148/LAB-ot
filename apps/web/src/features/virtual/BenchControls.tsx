/**
 * Keyboard and screen-reader controls shared by the 2D bench, the 3D bench and the AR
 * overlay (P8-13): the source radiogroup, the "Pour into …" buttons and the aria-live
 * colour summary. Every pour a pointer can make can also be made here.
 *
 * Keys (P8-177), while focus is in these controls: 1–9 pour into that cup, U stands the
 * first knocked-over cup up. They go through the same intents as every other mode.
 */
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { colorSummary, cupName, type BenchPour, type BenchProps } from './bench-shared'
import { onRadioKey } from '@/lib/radioKeys'
import { dispatchIntent } from '@/features/bench/input/intents'
import { MaterialIcon } from '@/components/MaterialIcon'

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
  // The sun and the stir button are widgets on the bench, not bottles to pick (P8-256/257);
  // the compact AR overlay has no widgets, so it keeps them in the list.
  const listed = overlay
    ? sources
    : sources.filter((s) => s.action !== 'sun' && s.action !== 'stir')
  const chosen = sources.find((s) => s.id === pour.source)
  const targets = chosen?.into ? vessels.filter((v) => chosen.into!.includes(v.id)) : vessels
  const actionKey = `player.action_${chosen?.action ?? 'pour'}`
  const tipped = vessels.filter((v) => v.tipped)
  // "Pour into Cup A" five times wraps into ragged rows: where the cup ends the phrase,
  // the phrase becomes the row's heading and each button just names its cup. The button's
  // accessible name stays the whole action.
  const MARK = '\u0000'
  const phrase = t(actionKey, { target: MARK, source: chosen?.label ?? '' })
  const heading = phrase.endsWith(MARK) ? phrase.slice(0, -1).trim() : null
  const fromId = useId()
  const intoId = useId()
  const label = 'text-xs font-bold text-ink-soft'
  const onKey = (e: React.KeyboardEvent) => {
    if (!showPour || e.altKey || e.ctrlKey || e.metaKey) return
    const n = /^[1-9]$/.test(e.key) ? Number(e.key) - 1 : -1
    const intent =
      n >= 0 && targets[n]
        ? ({ type: 'pour', vesselId: targets[n].id } as const)
        : (e.key === 'u' || e.key === 'U') && tipped[0]
          ? ({ type: 'standUp', vesselId: tipped[0].id } as const)
          : null
    if (intent && dispatchIntent('buttons', intent, { bench: pour })) e.preventDefault()
  }
  return (
    // `contents`: the wrapper only listens for keys; the parent still lays the parts out.
    <div className="contents" onKeyDown={onKey}>
      {showPour && listed.length > 0 && (
        <div className="space-y-1.5">
          {!overlay && (
            <p id={fromId} className={label}>
              {t('player.source')}
            </p>
          )}
          <div
            className="flex flex-wrap gap-2"
            role="radiogroup"
            {...(overlay ? { 'aria-label': t('player.source') } : { 'aria-labelledby': fromId })}
          >
            {listed.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={pour.source === s.id}
                // One tab stop for the group; arrow keys move and choose (WAI-ARIA radio
                // group pattern, B-118).
                tabIndex={pour.source === s.id || (!pour.source && i === 0) ? 0 : -1}
                onKeyDown={(e) => onRadioKey(e, i, listed, (next) => pour.setSource(next.id))}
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
                <MaterialIcon id={s.id} fallback={s.icon} /> {s.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {showPour && pour.canPour && targets.length > 0 && (
        <div className="space-y-1.5 pt-2">
          {heading && (
            <p id={intoId} className={label}>
              {heading}
            </p>
          )}
          <div
            className="flex flex-wrap gap-2"
            role="group"
            {...(heading
              ? { 'aria-labelledby': intoId }
              : { 'aria-label': t('player.pourTargets') })}
          >
            {targets.map((v, i) => {
              const action = t(actionKey, {
                target: cupName(t, v.label),
                source: chosen?.label ?? '',
              })
              return (
                <Button
                  key={v.id}
                  variant="outline"
                  size="sm"
                  className={cn(
                    'min-h-11 min-w-16',
                    // The cups share one row (a phone, the stage's side panel) instead of
                    // leaving one alone, without stretching across a wide page.
                    heading && targets.length <= 5 && 'min-w-0 max-w-32 flex-1 px-1',
                  )}
                  aria-label={heading ? action : undefined}
                  aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
                  onClick={() => pour.pour(v.id, undefined, 'button')}
                >
                  {heading ? cupName(t, v.label) : action}
                </Button>
              )
            })}
          </div>
        </div>
      )}
      {/* A knocked-over vessel can always be stood up, from the keyboard too (Job D). */}
      {showPour && vessels.some((v) => v.tipped) && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('player.tippedOver')}>
          {tipped.map((v, i) => (
            <Button
              key={v.id}
              variant="outline"
              size="sm"
              className="min-h-11 border-sun-500"
              aria-keyshortcuts={i === 0 ? 'U' : undefined}
              onClick={() => pour.standUp(v.id)}
            >
              {t('player.standUp', { target: cupName(t, v.label) })}
            </Button>
          ))}
        </div>
      )}
      {showPour && pour.canPour && targets.length > 0 && !overlay && (
        <p className="text-xs text-ink-soft">{t('player.benchKeys')}</p>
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
    </div>
  )
}
