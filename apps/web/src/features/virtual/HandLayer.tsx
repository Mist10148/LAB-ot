/**
 * Hand mode on the bench (P8-179, P8-180): a small panel with the mirrored camera preview
 * (so it is always plain that the camera is on) and what to do next, and a cursor drawn
 * over the bench where the pinch point is. The hand works the bench through the same
 * pointer path as touch (pointerBridge.ts). Touch & mouse keeps working meanwhile.
 *
 * Lazy, and only in builds with `VITE_FEATURE_HAND_TRACKING` on (Bench.tsx). On any
 * failure the bench goes back to Touch & mouse and a note says why.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import {
  HandMachine,
  imageToStage,
  type HandView,
  type Landmarks,
  type Pt,
} from '@/features/bench/input/hand'
import { HAND_DOWNLOAD_MB } from '@/features/bench/input/handAssets'
import { PointerBridge } from '@/features/bench/input/pointerBridge'
import { useHandTracker, type Handedness } from '@/features/bench/input/useHandTracker'
import { HandRecorder, useRecorder } from './HandRecorder'

/** The SVG ring on the cursor: its arc shows how closed the pinch is (P8-282). */
const RING_R = 16
const RING_C = 2 * Math.PI * RING_R

export default function HandLayer({ stage }: { stage: () => HTMLElement | null }) {
  const { t } = useTranslation()
  const update = useSettings((s) => s.update)
  const videoRef = useRef<HTMLVideoElement>(null)
  const cursorRef = useRef<HTMLDivElement>(null)
  const ringRef = useRef<SVGCircleElement>(null)
  const hoverRef = useRef<Element | null>(null)
  const [phase, setPhase] = useState<HandView['phase'] | 'none'>('none')
  const [dropped, setDropped] = useState<HandView['dropped']>()
  const recorder = useRecorder()

  const stageRef = useRef(stage)
  useEffect(() => {
    stageRef.current = stage
  })
  const toClient = useCallback((p: Pt) => {
    const el = stageRef.current()
    if (!el) return null
    const r = el.getBoundingClientRect()
    const q = imageToStage(p)
    return { x: r.left + q.x * r.width, y: r.top + q.y * r.height }
  }, [])

  const machine = useMemo(
    () =>
      new HandMachine({
        aspectRatio: () => {
          const video = videoRef.current
          return video?.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 1
        },
        // Any point on the bench can be pressed: on a bottle it picks it up, elsewhere the
        // bench does what a press there does (turn the 3D view, stand a cup up…).
        pick: (p) => {
          const c = toClient(p)
          const el = c && document.elementFromPoint(c.x, c.y)
          return el && stageRef.current()?.contains(el) ? 'bench' : null
        },
        // The bridge works in client pixels: x and y ride in the bench point's x and z.
        toBench: (p) => {
          const c = toClient(p) ?? { x: 0, y: 0 }
          return { x: c.x, z: c.y }
        },
      }),
    [toClient],
  )
  const bridge = useMemo(() => new PointerBridge((x, y) => document.elementFromPoint(x, y)), [])
  useEffect(() => () => bridge.apply(machine.reset()), [bridge, machine])

  const onFrame = useCallback(
    (lm: Landmarks | null, tMs: number, hand: Handedness) => {
      recorder.add(lm, tMs, hand)
      const { view, intents } = machine.step(lm, tMs)
      bridge.apply(intents)
      const c = view.cursor && toClient(view.cursor)
      const dot = cursorRef.current
      if (dot) {
        dot.style.display = c ? 'block' : 'none'
        if (c) dot.style.transform = `translate(${c.x}px, ${c.y}px) translate(-50%, -50%)`
      }
      // The arc fills as the fingers close; a full ring means a pinch (P8-282).
      ringRef.current?.setAttribute('stroke-dashoffset', String(RING_C * (1 - view.pinch)))
      // Highlight the 2D bench item under the cursor (the 3D bench labels it instead).
      const el =
        c && !bridge.pressed ? document.elementFromPoint(c.x, c.y)?.closest('[data-item]') : null
      if (hoverRef.current !== el) {
        hoverRef.current?.removeAttribute('data-hand-hover')
        el?.setAttribute('data-hand-hover', '')
        hoverRef.current = el ?? null
      }
      if (view.dropped) setDropped(view.dropped)
      else if (view.phase === 'grabbed') setDropped(undefined)
      setPhase(view.cursor ? view.phase : 'none')
    },
    [machine, bridge, toClient, recorder],
  )
  useEffect(() => () => hoverRef.current?.removeAttribute('data-hand-hover'), [])
  const { status, failure, delegate, fps } = useHandTracker({ videoRef, onFrame })

  useEffect(() => {
    if (!failure) return
    toast(t(`hand.fail_${failure}`))
    update({ arInteraction: 'touch' })
  }, [failure, t, update])

  const message =
    status === 'starting'
      ? t('hand.starting')
      : status === 'downloading'
        ? t('hand.downloading', { mb: HAND_DOWNLOAD_MB })
        : phase === 'none'
          ? t('hand.coachShow')
          : phase === 'grabbed' || phase === 'tilting'
            ? t('hand.coachCarry')
            : dropped
              ? t(`hand.dropped_${dropped}`)
              : t('hand.coachUse')

  return (
    <>
      <div
        data-testid="hand-panel"
        className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2 p-2 text-sm"
      >
        {/* Mirrored, like a mirror: the camera is on while this shows. Never recorded. */}
        <video
          ref={videoRef}
          muted
          playsInline
          aria-hidden
          className="h-18 w-24 shrink-0 -scale-x-100 rounded-xl bg-black object-cover"
        />
        <div className="flex-1">
          <p role="status" className="font-semibold">
            {message}
          </p>
          {status === 'running' && delegate && (
            <p data-testid="hand-speed" className="text-xs text-ink-muted">
              {t('hand.speed', { delegate, fps })}
            </p>
          )}
        </div>
        <Button size="sm" variant="outline" onClick={() => update({ arInteraction: 'touch' })}>
          {t('hand.stop')}
        </Button>
      </div>
      {recorder.enabled && <HandRecorder recorder={recorder} />}
      <div
        ref={cursorRef}
        aria-hidden
        style={{ display: 'none' }}
        className={cn(
          'pointer-events-none fixed left-0 top-0 z-30 size-7 rounded-full border-[3px] shadow',
          phase === 'grabbed' || phase === 'tilting'
            ? 'border-white bg-sun-400'
            : phase === 'hover'
              ? 'border-brand-700 bg-white/60'
              : 'border-white bg-black/30',
        )}
      >
        <svg
          viewBox="-20 -20 40 40"
          className="absolute -inset-3 size-[calc(100%+1.5rem)] -rotate-90 overflow-visible"
        >
          <circle r={RING_R} fill="none" stroke="rgb(0 0 0 / 0.35)" strokeWidth="4" />
          <circle
            ref={ringRef}
            r={RING_R}
            fill="none"
            stroke="white"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={RING_C}
            strokeDashoffset={RING_C}
          />
        </svg>
      </div>
    </>
  )
}
