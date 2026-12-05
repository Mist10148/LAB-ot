import type { ReactNode, RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Camera, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { materialsFile, tr } from '@/content'
import type { Detection } from '@/features/detection/decode'
import { materialsForClass } from '@/features/finder/inventory'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import type { CameraStatus } from './useCamera'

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
}: {
  videoRef: RefObject<HTMLVideoElement | null>
  status: CameraStatus
  onStart: () => void
  detections?: Detection[]
  frameSize?: { width: number; height: number }
  overlay?: ReactNode
  className?: string
  /** Where to choose another mode (for example Virtual) when the camera cannot be used. */
  otherModesHref?: string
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
        <div className="flex aspect-video flex-col items-center justify-center gap-3 p-4 text-center text-white">
          <Camera className="size-10 opacity-70" aria-hidden />
          {status === 'denied' || status === 'unsupported' ? (
            <>
              <p className="text-sm">
                {t(status === 'denied' ? 'player.cameraDenied' : 'player.cameraUnsupported')}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {status === 'denied' && (
                  <Button variant="secondary" size="sm" onClick={onStart}>
                    <RotateCcw className="size-4" aria-hidden /> {t('player.cameraRetry')}
                  </Button>
                )}
                {otherModesHref && (
                  <Link
                    to={otherModesHref}
                    className="inline-flex min-h-10 items-center rounded-2xl px-3 text-sm font-semibold underline"
                  >
                    {t('player.otherMode')}
                  </Link>
                )}
              </div>
            </>
          ) : (
            <Button variant="secondary" onClick={onStart} disabled={status === 'starting'}>
              {t('player.cameraStart')}
            </Button>
          )}
        </div>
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
            return (
              <div
                key={i}
                className={cn(
                  'absolute rounded-lg border-2',
                  forbidden ? 'border-danger' : 'border-sun-300',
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
                    'absolute -top-7 left-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-bold shadow',
                    forbidden ? 'bg-danger text-white' : 'bg-sun-300 text-ink',
                  )}
                >
                  {m?.icon} {name}
                  {role && <span className="font-medium"> → {role}</span>}
                </span>
              </div>
            )
          })}
          {overlay}
        </div>
      )}
    </div>
  )
}
