import { useTranslation } from 'react-i18next'
import { tr } from '@/content'
import type { Lesson } from '@/content/types'
import type { PlayerProgress } from '@/features/lesson/session'
import { useSettings } from '@/lib/settings'

/** Observation table: each region's reading, pH range and the group's prediction (P3-10). */
export function ObservePanel({
  lesson,
  regions,
  progress,
}: {
  lesson: Lesson
  regions: string[]
  progress: PlayerProgress
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const guide = lesson.colorGuide
  if (!guide) return null
  return (
    <table className="w-full overflow-hidden rounded-2xl bg-surface text-sm ring-1 ring-line">
      <thead className="bg-surface-2 text-left">
        <tr>
          <th className="p-2">{t('player.cup')}</th>
          <th className="p-2">{t('player.predictionActual')}</th>
          <th className="p-2">pH</th>
          <th className="p-2">{t('player.predictionYour')}</th>
        </tr>
      </thead>
      <tbody>
        {regions.map((id) => {
          const r = guide.regions.find((g) => g.id === id)
          const c = progress.colors[id]
          // An unsure camera reading is shown as "?", never as a confident colour and pH.
          const sure = c && !c.uncertain
          const band = sure ? lesson.colorTable?.find((b) => b.label === c?.label) : undefined
          const alt = sure && c.alt ? lesson.colorTable?.find((b) => b.label === c.alt) : undefined
          const pred = lesson.predictions.find((p) => p.id === predictionForRegion(lesson, id))
          const chosen = pred?.options.find((o) => o.id === progress.predictions[pred.id])
          return (
            <tr key={id} className="border-t border-line">
              <td className="p-2 font-bold">{r ? tr(r.label, locale) : id}</td>
              <td className="p-2">
                {band ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="size-4 rounded-full"
                      style={{ background: `rgb(${band.rgb.join(',')})` }}
                      aria-hidden
                    />
                    {tr(band.name, locale)}
                    {alt && ` / ${tr(alt.name, locale)}`}
                    {c?.source === 'virtual' && (
                      <span className="text-xs text-sky-700">({t('player.virtualTag')})</span>
                    )}
                  </span>
                ) : c?.uncertain ? (
                  <span title={t('player.uncertainBody')}>? {t('teacher.result_uncertain')}</span>
                ) : (
                  '—'
                )}
              </td>
              <td className="p-2">{band ? (c?.phRange ?? band.phRange) : '—'}</td>
              <td className="p-2">{chosen ? tr(chosen.label, locale) : '—'}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/**
 * The prediction compared with a region's result: the step whose `result.regions`
 * covers the region names it in `compareWith`. Falls back to the `pred-<label>`
 * convention for older lessons.
 */
export function predictionForRegion(lesson: Lesson, regionId: string): string | undefined {
  for (const st of lesson.stages)
    for (const s of st.steps)
      if (s.compareWith && s.result?.regions && regionId in s.result.regions) return s.compareWith
  const label = lesson.colorGuide?.regions.find((g) => g.id === regionId)?.label
  return label ? `pred-${tr(label, 'en')}` : undefined
}
