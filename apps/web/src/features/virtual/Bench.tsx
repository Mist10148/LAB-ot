/**
 * The virtual bench the lesson player shows (P8-15): picks the 2D or the 3D bench and
 * keeps one pour state for both, so switching views keeps the chosen source. This file
 * and the 2D bench never import three.js; the 3D bench is a lazy chunk.
 * Spec: docs/plans/bench-modes-graphics-ar.md, ARCHITECTURE §7
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { lazyRetry } from '@/app/lazyRetry'
import { useCapabilities, useWebgl } from '@/lib/capabilities'
import { chooseBenchView, readDevice } from '@/lib/graphics'
import { useSettings } from '@/lib/settings'
import { useDeviceCheckStatus } from '@/lib/device-check'
import { Bench2D } from './Bench2D'
import { CarryLayer } from './carry'
import { StirButton } from './StirButton'
import { SunButton } from './SunButton'
import { BenchToolbar, StageViewSwitch } from './BenchTools'
import { useBenchPour, type BenchProps } from './bench-shared'
import { useBenchQuality } from './useBenchQuality'
import type { SharedBench } from '@/features/shared-ar/types'
import { flags } from '@/lib/flags'
import { CameraStage } from '@/components/camera/CameraStage'
import { cardLine, type LabelCard } from '@/features/ar-labels/labelContent'

// three.js + WebXR (~1 MB) load only when the 3D bench is shown (P8-07).
// A chunk that will not load falls back to 2D instead of reloading mid-lesson (B-111).
const VirtualBench = lazy(
  lazyRetry(() => import('./VirtualBench').then((m) => ({ default: m.VirtualBench })), {
    reload: false,
  }),
)

// Hand mode (P8-179): a raw compare, so a build without the flag drops the chunk and the
// hand model code entirely (as Paper Mode and the sandbox do).
const HandLayer =
  import.meta.env.VITE_FEATURE_HAND_TRACKING === 'true'
    ? lazy(lazyRetry(() => import('./HandLayer'), { reload: false }))
    : null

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
  /** Full screen without the camera, kept by the page so it stays on from step to step. */
  fullScreen?: boolean
  onFullScreenChange?: (on: boolean) => void
  /** False while the lesson's own camera is running (B-102). */
  cameraAvailable?: boolean
}

export function Bench(props: BenchHostProps) {
  const { t } = useTranslation()
  const benchView = useSettings((s) => s.benchView)
  const graphics = useSettings((s) => s.graphics)
  const saved = useSettings((s) => s.arInteraction)
  // A saved Hand choice works as Touch & mouse in a build without hand tracking (P8-174).
  const interaction = saved === 'hand' && !flags.handTracking ? 'touch' : saved
  const root = useRef<HTMLDivElement>(null)
  const update = useSettings((s) => s.update)
  const showLabels = useSettings((s) => s.showLabels)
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
  // Full screen without the camera: the same stage as the camera view, over the bench's
  // own backdrop, for the 2D and the 3D bench.
  // The lesson keeps it (a new step re-mounts the bench); without one the bench does.
  const [ownFull, setOwnFull] = useState(false)
  const full = props.fullScreen ?? ownFull
  const setFull = props.onFullScreenChange ?? setOwnFull
  const canFull = flags.fullscreenCamera && !props.shared
  // No camera here (none, or a plain-http link that browsers refuse it on): never offer
  // the camera view, which would only open a black screen with an error.
  const deviceCamera = useCapabilities((s) => s.camera || !s.checked)
  const cameraOffered = props.cameraAvailable !== false && deviceCamera
  // Effects play once per engine event. A bench that mounts later (back from a step
  // without a bench, or after switching 2D/3D) must not replay the last one (B-139).
  const [seen, setSeen] = useState({ view, seq: props.event?.seq ?? 0 })
  if (seen.view !== view) setSeen({ view, seq: props.event?.seq ?? 0 })
  const event = props.event && props.event.seq > seen.seq ? props.event : null

  // The camera overlay belongs to the 3D bench: leaving 3D turns it off.
  useEffect(() => {
    if ((view === '2d' || !deviceCamera) && cameraOverlay) onCameraOverlayChange(false)
  }, [view, deviceCamera, cameraOverlay, onCameraOverlayChange])

  // This layer (front camera) runs on the plain bench only. Over the camera overlay the
  // hand is read from the back camera instead, on the mat (HandCamera, P8-295), and the
  // Shared AR room has its own controls (P8-180).
  const handBlocked =
    interaction !== 'hand' ? null : props.shared ? 'room' : cameraOverlay ? 'camera' : null
  const handOn = interaction === 'hand' && !handBlocked && HandLayer
  // The camera overlay fills the screen (P8-284) in builds with the flag on. The stage is
  // always in the tree there, so turning it on or off never re-mounts the 3D bench.
  const staged = canFull && ((view === '3d' && cameraOverlay) || full)
  const exitStage = () => {
    setFull(false)
    onCameraOverlayChange(false)
  }
  const cameraSwitch =
    view === '3d' && cameraOffered
      ? { on: cameraOverlay, onChange: onCameraOverlayChange }
      : undefined
  // In the stage the view and the camera change without leaving full screen: the camera
  // needs the 3D bench, so turning it on from 2D switches to 3D too.
  const stageSwitch = staged ? (
    <StageViewSwitch
      view={view}
      canSwitchView={webgl && !failed}
      onView={(v) => {
        setFull(true)
        update({ benchView: v })
      }}
      camera={
        cameraOffered && webgl && !failed
          ? {
              on: view === '3d' && cameraOverlay,
              onChange: (on) => {
                setFull(true)
                if (on && view !== '3d') update({ benchView: '3d' })
                onCameraOverlayChange(on)
              },
            }
          : undefined
      }
    />
  ) : undefined

  const body = (
    <div
      ref={root}
      className={staged ? 'flex min-h-0 flex-1 flex-col gap-2' : 'space-y-2'}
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
      {/* In the camera stage, Exit replaces the camera switch and the tools move to its sheet. */}
      {!props.shared && !staged && (
        <BenchToolbar
          view={view}
          onView={(v) => update({ benchView: v })}
          canSwitchView={webgl && !failed}
          camera={cameraSwitch}
          onFullScreen={canFull ? () => setFull(true) : undefined}
        />
      )}
      {/* Over the camera, the bench itself says whether the hand works there (P8-299). */}
      {handBlocked === 'room' && (
        <p role="status" className="text-sm text-ink-soft">
          {t('hand.notInRoom')}
        </p>
      )}
      {handOn && HandLayer && (
        <ErrorBoundary fallback={null} onError={() => update({ arInteraction: 'touch' })}>
          <Suspense fallback={null}>
            <HandLayer
              stage={() =>
                root.current?.querySelector<HTMLElement>(
                  '[data-testid="bench-2d"], [data-testid="bench-3d"]',
                ) ?? null
              }
            />
          </Suspense>
        </ErrorBoundary>
      )}
      <div className={staged ? 'relative min-h-0 flex-1' : 'relative'}>
        {view === '2d' ? (
          props.shared ? (
            <p role="status">{t('sharedAr.no3d')}</p>
          ) : (
            <>
              <Bench2D
                {...props}
                {...tuned}
                event={event}
                pour={pour}
                interaction={interaction}
                staged={staged}
                stageTools={
                  staged ? (
                    // The view and camera switches are in the stage's top row.
                    <BenchToolbar view={view} onView={() => {}} canSwitchView={false} />
                  ) : undefined
                }
              />
              {/* The 3D bench's label cards, as text under the 2D bench (P8-294). */}
              {flags.fullscreenCamera && props.labels && showLabels !== 'off' && (
                <BenchLabelText cards={props.labels.cards} />
              )}
            </>
          )
        ) : (
          <ErrorBoundary fallback={null} onError={fail}>
            <Suspense
              fallback={
                <div className="grid h-64 place-items-center rounded-2xl bg-surface-2 text-ink-soft phone-land:h-48">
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
                staged={staged}
                stageTools={
                  staged ? (
                    // The view and camera switches are in the stage's top row.
                    <BenchToolbar view={view} onView={() => {}} canSwitchView={false} />
                  ) : undefined
                }
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {!props.shared && (
          <>
            <CarryLayer sources={props.sources} vessels={props.vessels} pour={pour} />
            {props.overlay}
            <SunButton sources={props.sources} vessels={props.vessels} pour={pour} />
          </>
        )}
      </div>
      {!props.shared && (
        <StirButton
          sources={props.sources}
          vessels={props.vessels}
          pour={pour}
          ready={!!props.stirReady}
        />
      )}
    </div>
  )
  return flags.fullscreenCamera ? (
    <CameraStage
      active={staged}
      onExit={exitStage}
      camera={view === '3d' && cameraOverlay}
      tools={stageSwitch}
    >
      {body}
    </CameraStage>
  ) : (
    body
  )
}

/** The label cards as a list of lines, for the 2D bench (P8-294). */
function BenchLabelText({ cards }: { cards: readonly LabelCard[] }) {
  const { t } = useTranslation()
  const active = cards.filter((c) => c.active)
  if (!active.length) return null
  return (
    <section aria-label={t('labels.textFallback')} className="mt-2 text-sm text-ink-soft">
      <ul className="space-y-1">
        {active.map((c) => (
          <li key={c.id}>{cardLine(c)}</li>
        ))}
      </ul>
    </section>
  )
}
