import type { ReactNode, RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { materialsFile, tr } from '@/content'
import { MaterialIcon } from '@/components/MaterialIcon'
import type { Detection } from '@/features/detection/decode'
import type { TrackedDetection } from '@/features/detection/useDetector'
import { materialsForClass } from '@/features/finder/inventory'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import type { CameraStatus } from './useCamera'
import { CameraStatusCard } from './CameraStatusCard'
import type { QualityHint } from '@/features/detection/scanQuality'

const FORBIDDEN = new Set(materialsFile.forbidden.map((f) => f.detectClass))

/**
 * Camera preview with AR label chips at detection boxes (P2-10).
 * Improvised items show the equipment they replace, e.g. "Clear cup → beaker".
 */
export function CameraView({
  videoRef,
  status,
  onStart,
  detections = [],
  frameSize,
  overlay,
  className,
  otherModesHref,
  confirmedLabels,
  sizes,
  hint,
}: {
  /** A scan quality hint ("Hold still", P8-130), or null. */
  hint?: QualityHint | null
  videoRef: RefObject<HTMLVideoElement | null>
  status: CameraStatus
  onStart: () => void
  detections?: (Detection | TrackedDetection)[]
  frameSize?: { width: number; height: number }
  overlay?: ReactNode
  className?: string
  /** Where to choose another mode (for example Virtual) when the camera cannot be used. */
  otherModesHref?: string
  /** Detector labels counted as really there (seen in most recent frames). Others are guesses. */
  confirmedLabels?: ReadonlySet<string>
  /** Measured size per tracked item, e.g. "≈ 70 × 95 mm · 250 mL beaker" (P8-93). */
  sizes?: ReadonlyMap<number, string>
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const fw = frameSize?.width || 1
  const fh = frameSize?.height || 1

  return (
    <div className={cn('relative overflow-hidden rounded-2xl bg-slate-900', className)}>
      <video
        ref={videoRef}
        className="block w-full"
        playsInline
        muted
        aria-label={t('player.camera')}
      />
      {status !== 'on' && (
        <CameraStatusCard status={status} onStart={onStart} otherModesHref={otherModesHref} />
      )}
      {status === 'on' && (
        <div className="pointer-events-none absolute inset-0">
          {detections.map((d, i) => {
            const mats = materialsForClass(d.label, materialsFile.materials)
            const forbidden = FORBIDDEN.has(d.label)
            const equipment = d.label.startsWith('lab_')
            if (!mats.length && !forbidden && !equipment) return null
            const m = mats[0]
            const name = equipment
              ? d.label.slice(4).replaceAll('_', ' ')
              : m
                ? tr(m.name, locale)
                : d.label
            const role = !equipment && m?.roleLabel ? tr(m.roleLabel, locale) : null
            // A guess the detector has not confirmed yet is drawn dashed with a "?", so a
            // one-frame mistake (an earphone case read as a cup) is not shown as a fact.
            // Safety warnings are always drawn solid.
            // A tracked item knows whether it is confirmed (P8-90); a plain box asks the list.
            const tracked = 'id' in d ? d : null
            const guess =
              !forbidden &&
              (tracked
                ? !tracked.confirmed || !!tracked.ask
                : !!confirmedLabels && !confirmedLabels.has(d.label))
            const size = tracked ? sizes?.get(tracked.id) : undefined
            // A box at the top edge keeps its label inside it, where it can be read (P8-160).
            const atTop = d.y1 / fh < 0.1
            return (
              <div
                key={tracked ? `t${tracked.id}` : i}
                data-guess={guess || undefined}
                className={cn(
                  'absolute rounded-lg border-2',
                  forbidden ? 'border-danger' : 'border-sun-300',
                  // Only the border fades: the label of a guess stays readable (D9).
                  guess && 'border-dashed border-sun-300/60',
                )}
                style={{
                  left: `${(d.x1 / fw) * 100}%`,
                  top: `${(d.y1 / fh) * 100}%`,
                  width: `${((d.x2 - d.x1) / fw) * 100}%`,
                  height: `${((d.y2 - d.y1) / fh) * 100}%`,
                }}
              >
                <span
                  className={cn(
                    'absolute left-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-bold shadow',
                    atTop ? 'top-1' : '-top-7',
                    forbidden
                      ? 'bg-danger text-white'
                      : guess
                        ? 'bg-sun-100 text-ink'
                        : 'bg-sun-300 text-ink',
                  )}
                >
                  <MaterialIcon
                    id={m?.id}
                    fallback={m?.icon}
                    className="rounded-[4px] bg-white dark:bg-white"
                  />{' '}
                  {name}
                  {guess ? '?' : ''}
                  {role && <span className="font-medium"> → {role}</span>}
                  {size && <span className="font-medium"> {size}</span>}
                </span>
              </div>
            )
          })}
          {overlay}
          {hint && (
            <p
              role="status"
              data-testid="scan-hint"
              className="absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-sm font-semibold text-white"
            >
              {t(`scanHint.${hint}`)}
            </p>
          )}
          {confirmedLabels && detections.length > 0 && (
            <p className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-0.5 text-xs text-white">
              {t('player.detectLegend')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
