import { useTranslation } from 'react-i18next'
import { tr } from '@/content'
import type { Prediction } from '@/content/types'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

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
    <fieldset className="space-y-2 rounded-2xl bg-surface p-3 ring-1 ring-line" disabled={locked}>
      <legend className="px-1 text-base font-bold">{tr(prediction.prompt, locale)}</legend>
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

/** Indicator colour families: neighbouring bands a student would call "the same colour". */
const FAMILY: Record<string, string> = {
  red: 'pink',
  red_pink: 'pink',
  violet: 'purple',
  purple: 'purple',
  blue: 'blue',
  blue_green: 'green',
  green: 'green',
  yellow: 'yellow',
}

/**
 * Was the prediction right? It is right when it matches the expected answer, or when
 * it matches what the group actually observed (real materials vary: a strong soap can
 * read green where the lesson expects blue, and the student who saw that was right).
 */
export function predictionMatches(
  prediction: Prediction,
  chosen: string | undefined,
  actualId?: string,
): boolean {
  if (!chosen) return false
  if (chosen === prediction.answer) return true
  if (!actualId || prediction.type !== 'color_choice') return false
  return chosen === actualId || (!!FAMILY[chosen] && FAMILY[chosen] === FAMILY[actualId])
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
