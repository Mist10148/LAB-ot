/**
 * The virtual bench the lesson player shows (P8-15): picks the 2D or the 3D bench and
 * keeps one pour state for both, so switching views keeps the chosen source. This file
 * and the 2D bench never import three.js; the 3D bench is a lazy chunk.
 * Spec: docs/plans/bench-modes-graphics-ar.md, ARCHITECTURE §7
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { InteractionPicker } from '@/components/InteractionPicker'
import { Segmented } from '@/components/ui/segmented'
import { lazyRetry } from '@/app/lazyRetry'
import { useWebgl } from '@/lib/capabilities'
import { chooseBenchView, readDevice } from '@/lib/graphics'
import { useSettings } from '@/lib/settings'
import { useDeviceCheckStatus } from '@/lib/device-check'
import { Bench2D } from './Bench2D'
import { useBenchPour, type BenchProps } from './bench-shared'
import { useBenchQuality } from './useBenchQuality'
import type { SharedBench } from '@/features/shared-ar/types'

// three.js + WebXR (~1 MB) load only when the 3D bench is shown (P8-07).
// A chunk that will not load falls back to 2D instead of reloading mid-lesson (B-111).
const VirtualBench = lazy(
  lazyRetry(() => import('./VirtualBench').then((m) => ({ default: m.VirtualBench })), {
    reload: false,
  }),
)

/**
 * Set once 3D has failed on this page (render error, chunk that would not load, canvas
 * that could not be created, lost WebGL context): the rest of the session stays in 2D
 * instead of failing again on every step (P8-16).
 */
let failedThisSession = false
/** For tests. */
export const resetBenchFailure = () => {
  failedThisSession = false
}

export interface BenchHostProps extends BenchProps {
  shared?: SharedBench
  cameraOverlay: boolean
  onCameraOverlayChange: (active: boolean) => void
  /** False while the lesson's own camera is running (B-102). */
  cameraAvailable?: boolean
}

export function Bench(props: BenchHostProps) {
  const { t } = useTranslation()
  const benchView = useSettings((s) => s.benchView)
  const graphics = useSettings((s) => s.graphics)
  const interaction = useSettings((s) => s.arInteraction)
  const update = useSettings((s) => s.update)
  const webgl = useWebgl()
  const device = useMemo(() => readDevice(webgl), [webgl])
  const [failed, setFailed] = useState(failedThisSession)
  const fail = () => {
    failedThisSession = true
    setFailed(true)
  }
  const view = failed
    ? '2d'
    : props.shared && webgl
      ? '3d'
      : chooseBenchView(benchView, graphics, device)
  const pour = useBenchPour({ ...props, t })
  // Model detail and physics for this device (P8-58): one decision for both benches.
  const quality = useBenchQuality(view)
  const checking = useDeviceCheckStatus((s) => s.running)
  const tuned = {
    physics: quality.choice.backend,
    detail: quality.choice.detail,
    probe: quality.probe,
    onProbe: quality.report,
  }
  const { cameraOverlay, onCameraOverlayChange } = props
  // Effects play once per engine event. A bench that mounts later (back from a step
  // without a bench, or after switching 2D/3D) must not replay the last one (B-139).
  const [seen, setSeen] = useState({ view, seq: props.event?.seq ?? 0 })
  if (seen.view !== view) setSeen({ view, seq: props.event?.seq ?? 0 })
  const event = props.event && props.event.seq > seen.seq ? props.event : null

  // The camera overlay belongs to the 3D bench: leaving 3D turns it off.
  useEffect(() => {
    if (view === '2d' && cameraOverlay) onCameraOverlayChange(false)
  }, [view, cameraOverlay, onCameraOverlayChange])

  return (
    <div
      className="space-y-2"
      data-bench-view={view}
      data-bench-detail={quality.choice.detail}
      data-bench-physics={quality.choice.backend}
    >
      {checking && (
        <p role="status" className="text-sm text-ink-soft">
          {t('settings.checkingDevice')}
        </p>
      )}
      {failed && (
        <p
          role="status"
          className="rounded-xl bg-sun-50 px-3 py-2 text-sm font-semibold text-ink dark:bg-sun-950/40"
        >
          {t('player.bench3dFailed')}
        </p>
      )}
      {!props.shared && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <InteractionPicker className="min-w-0 flex-1 sm:max-w-sm" />
          {webgl && !failed && (
            <div className="flex items-center justify-end gap-2">
              <span id="bench-view-label" className="text-sm font-semibold text-ink-soft">
                {t('player.benchView')}
              </span>
              <Segmented
                className="w-36"
                aria-labelledby="bench-view-label"
                options={[
                  { value: '2d', label: '2D' },
                  { value: '3d', label: '3D' },
                ]}
                value={view}
                onChange={(v) => update({ benchView: v })}
              />
            </div>
          )}
        </div>
      )}
      {view === '2d' ? (
        props.shared ? (
          <p role="status">{t('sharedAr.no3d')}</p>
        ) : (
          <Bench2D {...props} {...tuned} event={event} pour={pour} interaction={interaction} />
        )
      ) : (
        <ErrorBoundary fallback={null} onError={fail}>
          <Suspense
            fallback={
              <div className="grid h-64 place-items-center rounded-2xl bg-surface-2 text-ink-soft">
                {t('player.benchLoading')}
              </div>
            }
          >
            <VirtualBench
              {...props}
              {...tuned}
              event={event}
              pour={pour}
              onFailure={fail}
              interaction={interaction}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </div>
  )
}
