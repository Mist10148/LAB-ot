import { useTranslation } from 'react-i18next'
import { tr } from '@/content'
import type { Prediction } from '@/content/types'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { predictionCorrect } from '@/features/assessment/scoring'

/** Prediction input (FR-30). Color choices show a swatch. */
export function PredictionPicker({
  prediction,
  value,
  onChange,
  locked = false,
}: {
  prediction: Prediction
  value?: string
  onChange: (optionId: string) => void
  /** Predictions can't change after the step is completed. */
  locked?: boolean
}) {
  const locale = useSettings((s) => s.locale)
  return (
    <fieldset
      className="space-y-2 rounded-2xl bg-surface p-3 ring-1 ring-line [&>:not(legend)]:clear-both"
      disabled={locked}
    >
      <legend className="float-left mb-2 w-full px-1 text-base font-bold">
        {tr(prediction.prompt, locale)}
      </legend>
      <div className="grid grid-cols-2 gap-2">
        {prediction.options.map((o) => (
          <button
            key={o.id}
            onClick={() => onChange(o.id)}
            aria-pressed={value === o.id}
            className={cn(
              'flex min-h-12 items-center gap-2 rounded-xl border-2 px-3 text-left text-sm font-semibold',
              value === o.id ? 'border-brand-700 bg-brand-50 dark:bg-brand-950/60' : 'border-line',
            )}
          >
            {o.color && (
              <span
                className="size-6 shrink-0 rounded-full ring-2 ring-white"
                style={{ background: o.color }}
                aria-hidden
              />
            )}
            {tr(o.label, locale)}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * Was the prediction right? The answer key, or the colour family the group actually
 * observed. Shared with scoring, so the feedback never disagrees with the score.
 */
export function predictionMatches(
  prediction: Prediction,
  chosen: string | undefined,
  actualId?: string,
): boolean {
  return predictionCorrect(prediction, chosen, actualId) === true
}

/** After the step: compare the prediction with what happened (FR-31). */
export function PredictionCompare({
  prediction,
  chosen,
  actualLabel,
  actualId,
}: {
  prediction: Prediction
  chosen?: string
  actualLabel?: string
  /** Colour band id actually observed, if any. */
  actualId?: string
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const opt = prediction.options.find((o) => o.id === chosen)
  const right = predictionMatches(prediction, chosen, actualId)
  return (
    <div
      className={cn(
        'rounded-2xl p-3 text-sm',
        right ? 'bg-green-50 dark:bg-green-950/40' : 'bg-sky-50 dark:bg-sky-950/40',
      )}
    >
      <p>
        <strong>{t('player.predictionYour')}:</strong> {opt ? tr(opt.label, locale) : '—'}
        {actualLabel && (
          <>
            {' '}
            · <strong>{t('player.predictionActual')}:</strong> {actualLabel}
          </>
        )}
      </p>
      <p className="mt-1 font-semibold">
        {right ? t('player.predictionRight') : t('player.predictionWrong')}
      </p>
      <p className="mt-1 text-ink-muted">{tr(prediction.explain, locale)}</p>
    </div>
  )
}
