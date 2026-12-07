import { useTranslation } from 'react-i18next'
import type { Locale } from '@/content/types'
import { labelName } from './labelName'
import type { TrackedDetection } from './useDetector'

/**
 * "Is this a beaker or a cup?" (docs/plans/scan-accuracy.md §8): when two look-alike
 * labels are close, the scan asks instead of guessing. The answer pins the item's label;
 * "Neither" drops it, like "that's not right".
 */
export function AskChips({
  detections,
  locale,
  onAnswer,
}: {
  detections: readonly TrackedDetection[]
  locale: Locale
  onAnswer: (id: number, label: string | null, ask: [string, string]) => void
}) {
  const { t } = useTranslation()
  const asks = detections.filter((d): d is TrackedDetection & { ask: [string, string] } => !!d.ask)
  if (!asks.length) return null
  return (
    <ul className="space-y-2" aria-live="polite">
      {asks.slice(0, 3).map((d) => {
        const [a, b] = d.ask
        return (
          <li key={d.id} className="rounded-2xl bg-sun-100 p-3 text-sm">
            <p className="font-bold">
              {t('scan.ask', { a: labelName(a, locale), b: labelName(b, locale) })}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {[a, b].map((label) => (
                <button
                  key={label}
                  className="min-h-11 rounded-xl border border-line bg-surface px-3 font-semibold"
                  onClick={() => onAnswer(d.id, label, d.ask)}
                >
                  {labelName(label, locale)}
                </button>
              ))}
              <button
                className="min-h-11 rounded-xl px-3 font-semibold text-ink-soft underline"
                onClick={() => onAnswer(d.id, null, d.ask)}
              >
                {t('scan.neither')}
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
