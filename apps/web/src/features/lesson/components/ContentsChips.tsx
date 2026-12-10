import { useTranslation } from 'react-i18next'
import { materialById, tr } from '@/content'
import type { Lesson, Locale } from '@/content/types'
import { labelName } from '@/features/detection/labelName'
import { contentsOptions } from '../scanRoute'
import { MaterialIcon } from '@/components/MaterialIcon'

/**
 * "What's in it?" (P8-209). The camera confirmed a cup, bowl or bottle, but it can't
 * tell water from vinegar or salt from sand. The group says what is inside; the answer
 * counts as the group's confirmation (logged as such), never as a camera detection.
 * Styled like the "beaker or cup?" chips (AskChips) so the two read as one kind of
 * question.
 */
export function ContentsChips({
  lesson,
  containers,
  covered,
  locale,
  onPick,
}: {
  lesson: Pick<Lesson, 'materials'>
  /** Container classes the camera confirmed. */
  containers: readonly string[]
  /** Lesson material ids already confirmed (they are not offered again). */
  covered: readonly string[]
  locale: Locale
  onPick: (lessonMaterialId: string, container: string) => void
}) {
  const { t } = useTranslation()
  const asks = containers
    .map((c) => ({ container: c, options: contentsOptions(lesson, c, materialById, covered) }))
    .filter((a) => a.options.length > 0)
  if (!asks.length) return null
  return (
    <ul className="space-y-2" aria-live="polite" data-contents-ask>
      {asks.slice(0, 3).map(({ container, options }) => (
        <li key={container} className="rounded-2xl bg-sun-100 p-3 text-sm">
          <p className="font-bold">
            {t('scan.contentsAsk', { container: labelName(container, locale).toLowerCase() })}
          </p>
          <p className="text-ink-soft">{t('scan.contentsNote')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {options.map((lm) => {
              const icon = materialById.get(lm.materialIds[0] ?? '')?.icon
              return (
                <button
                  key={lm.id}
                  className="min-h-11 rounded-xl border border-line bg-surface px-3 font-semibold"
                  onClick={() => onPick(lm.id, container)}
                >
                  <MaterialIcon id={lm.materialIds[0]} fallback={icon} />{' '}
                  {tr(lm.name, locale)}
                </button>
              )
            })}
          </div>
        </li>
      ))}
    </ul>
  )
}
