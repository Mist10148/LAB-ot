import { useTranslation } from 'react-i18next'
import { tr } from '@/content'
import type { ColorBand, ColorGuide as Guide } from '@/content/types'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

type Reading = { label: string | null; uncertain: boolean } | undefined

/**
 * On-screen alignment guide over the camera: a white-paper box and one slot per cup.
 * Readings (if any) are shown inside each slot.
 */
export function ColorGuideOverlay({
  guide,
  table,
  readings,
  highlight,
}: {
  guide: Guide
  table: ColorBand[]
  readings: Record<string, Reading>
  highlight?: string[]
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const pct = (v: number) => `${v * 100}%`
  return (
    <>
      <div
        className="absolute rounded-md border-2 border-dashed border-white/90 bg-surface/10"
        style={{
          left: pct(guide.white.x),
          top: pct(guide.white.y),
          width: pct(guide.white.w),
          height: pct(guide.white.h),
        }}
      >
        <span className="absolute left-1 top-0.5 text-[10px] font-bold text-white drop-shadow">
          {t('player.whiteBox')}
        </span>
      </div>
      {guide.regions.map((r) => {
        const reading = readings[r.id]
        const band = table.find((b) => b.label === reading?.label)
        const on = !highlight || highlight.includes(r.id)
        return (
          <div
            key={r.id}
            className={cn(
              'absolute flex flex-col items-center justify-end rounded-lg border-2 pb-1',
              on ? 'border-sun-300' : 'border-white/40',
            )}
            style={{ left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h) }}
          >
            <span className="absolute -top-6 rounded bg-sun-300 px-1.5 text-xs font-extrabold text-ink">
              {tr(r.label, locale)}
            </span>
            {band && (
              <span className="rounded bg-surface/90 px-1 text-[10px] font-bold text-ink">
                <span
                  className="mr-0.5 inline-block size-2 rounded-full"
                  style={{ background: `rgb(${band.rgb.join(',')})` }}
                />
                {tr(band.name, locale)}
                {reading?.uncertain && ' ?'}
              </span>
            )}
          </div>
        )
      })}
    </>
  )
}
