/**
 * The virtual bench the lesson player shows (P8-15): picks the 2D or the 3D bench and
 * keeps one pour state for both, so switching views keeps the chosen source. This file
 * and the 2D bench never import three.js; the 3D bench is a lazy chunk.
 * Spec: docs/plans/bench-modes-graphics-ar.md, ARCHITECTURE §7
 */
import { lazy, Suspense, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Segmented } from '@/components/ui/segmented'
import { lazyRetry } from '@/app/lazyRetry'
import { useCapabilities } from '@/lib/capabilities'
import { chooseBenchView, readDevice } from '@/lib/graphics'
import { useSettings } from '@/lib/settings'
import { Bench2D } from './Bench2D'
import { useBenchPour, type BenchProps } from './bench-shared'

// three.js + WebXR (~1 MB) load only when the 3D bench is shown (P8-07).
const VirtualBench = lazy(
  lazyRetry(() => import('./VirtualBench').then((m) => ({ default: m.VirtualBench }))),
)

export interface BenchHostProps extends BenchProps {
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
  const webgl = useCapabilities((s) => s.webgl)
  const device = useMemo(() => readDevice(webgl), [webgl])
  const view = chooseBenchView(benchView, graphics, device)
  const pour = useBenchPour(props)
  const { cameraOverlay, onCameraOverlayChange } = props

  // The camera overlay belongs to the 3D bench: leaving 3D turns it off.
  useEffect(() => {
    if (view === '2d' && cameraOverlay) onCameraOverlayChange(false)
  }, [view, cameraOverlay, onCameraOverlayChange])

  return (
    <div className="space-y-2" data-bench-view={view}>
      {webgl && (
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
      {view === '2d' ? (
        <Bench2D {...props} pour={pour} interaction={interaction} />
      ) : (
        <Suspense
          fallback={
            <div className="grid h-64 place-items-center rounded-2xl bg-surface-2 text-ink-soft">
              {t('player.benchLoading')}
            </div>
          }
        >
          <VirtualBench {...props} pour={pour} />
        </Suspense>
      )}
    </div>
  )
}
