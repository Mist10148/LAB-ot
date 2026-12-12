/**
 * Hand mode in the camera overlay (P8-295 to P8-299): reach into the picture. The hand is
 * read from the overlay's own back-camera video (no second stream), mapped to the screen
 * through the same cover crop the video uses. The scene's raycaster picks the object under
 * the pinch and the 3D drag controller carries and tips it, using the same pour rules as touch.
 *
 * - A cursor with the pinch ring is drawn over everything.
 * - The occlusion mask (P8-298): a 2D canvas over the WebGL picture copies the camera's
 *   pixels inside the hand's outline (the hull of its 21 points, 12% wider), so a real
 *   finger covers a bottle. Only while the model runs at 20 fps or more. Nothing is kept.
 * - A lost hand releases the held object, then waits for the hand to return. A slow or
 *   failed model goes back to Touch & mouse with a note.
 *
 * Mounted by VirtualBench only when the overlay, the mat and Hand mode are all on, and
 * only in builds with `VITE_FEATURE_HAND_TRACKING` on. Frames and points stay in this tab.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { coverTransform } from '@/features/camera/cover'
import { HandMachine, type HandView, type Landmarks, type Pt } from '@/features/bench/input/hand'
import {
  frameToClient,
  hull,
  MASK_MIN_FPS,
  palmDepthMm,
  widen,
} from '@/features/bench/input/handScene'
import {
  HAND_PICK_EVENT,
  HAND_SCENE_EVENT,
  type HandPickDetail,
} from '@/features/bench/input/pointerBridge'
import type { BenchIntent } from '@/features/bench/input/intents'
import { useHandTracker } from '@/features/bench/input/useHandTracker'

const RING_R = 16
const RING_C = 2 * Math.PI * RING_R

export default function HandCamera({
  video,
  stage,
}: {
  /** The overlay's back-camera video, already playing. */
  video: HTMLVideoElement
  /** The 3D bench's box: a pinch inside it presses the bench. */
  stage: () => HTMLElement | null
}) {
  const { t } = useTranslation()
  const update = useSettings((s) => s.update)
  const noVideo = useRef<HTMLVideoElement>(null)
  const cursorRef = useRef<HTMLDivElement>(null)
  const ringRef = useRef<SVGCircleElement>(null)
  const maskRef = useRef<HTMLCanvasElement>(null)
  const [phase, setPhase] = useState<HandView['phase'] | 'none'>('none')
  const [dropped, setDropped] = useState<HandView['dropped']>()
  const [depth, setDepth] = useState<number | null>(null)
  const fpsRef = useRef(0)

  const stageRef = useRef(stage)
  useEffect(() => {
    stageRef.current = stage
  })
  const frame = useCallback(
    () => ({ width: video.videoWidth || 640, height: video.videoHeight || 480 }),
    [video],
  )
  const toClient = useCallback(
    (p: Pt) => frameToClient(p, frame(), video.getBoundingClientRect()),
    [video, frame],
  )

  const machine = useMemo(
    () =>
      new HandMachine({
        aspectRatio: () => frame().width / frame().height,
        grabWhilePinched: true,
        pick: (p) => {
          const c = toClient(p)
          const el = document.elementFromPoint(c.x, c.y)
          if (!el || !stageRef.current()?.contains(el)) return null
          const canvas = stageRef.current()?.querySelector('canvas')
          if (!canvas || el !== canvas) return null
          const detail: HandPickDetail = { x: c.x, y: c.y, source: null }
          canvas.dispatchEvent(new CustomEvent(HAND_PICK_EVENT, { detail }))
          return detail.source
        },
        // The bridge works in client pixels: x and y ride in the bench point's x and z.
        toBench: (p) => {
          const c = toClient(p)
          return { x: c.x, z: c.y }
        },
      }),
    [toClient, frame],
  )
  const sendIntents = useCallback((intents: readonly BenchIntent[]) => {
    const canvas = stageRef.current()?.querySelector('canvas')
    if (canvas && intents.length)
      canvas.dispatchEvent(new CustomEvent(HAND_SCENE_EVENT, { detail: intents }))
  }, [])
  useEffect(() => () => sendIntents(machine.reset()), [sendIntents, machine])

  const drawMask = useCallback(
    (lm: Landmarks | null) => {
      const c = maskRef.current
      const ctx = c?.getContext('2d')
      if (!c || !ctx) return
      const r = video.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      if (c.width !== Math.round(r.width * dpr)) c.width = Math.round(r.width * dpr)
      if (c.height !== Math.round(r.height * dpr)) c.height = Math.round(r.height * dpr)
      Object.assign(c.style, {
        left: `${r.left}px`,
        top: `${r.top}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
      })
      ctx.clearRect(0, 0, c.width, c.height)
      if (!lm || fpsRef.current < MASK_MIN_FPS) return
      const outline = widen(
        hull(lm.map((p) => toClient(p)).map((q) => ({ x: q.x - r.left, y: q.y - r.top }))),
        0.12,
      )
      if (outline.length < 3) return
      const f = frame()
      const { scale, dx, dy } = coverTransform(f, r)
      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.beginPath()
      outline.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)))
      ctx.closePath()
      ctx.clip()
      ctx.drawImage(video, dx, dy, f.width * scale, f.height * scale)
      ctx.restore()
    },
    [video, toClient, frame],
  )

  const onFrame = useCallback(
    (lm: Landmarks | null, tMs: number) => {
      const { view, intents } = machine.step(lm, tMs)
      sendIntents(intents)
      const c = view.cursor && toClient(view.cursor)
      const dot = cursorRef.current
      if (dot) {
        dot.style.display = c ? 'block' : 'none'
        if (c) dot.style.transform = `translate(${c.x}px, ${c.y}px) translate(-50%, -50%)`
      }
      ringRef.current?.setAttribute('stroke-dashoffset', String(RING_C * (1 - view.pinch)))
      drawMask(lm)
      if (import.meta.env.DEV) setDepth(lm ? palmDepthMm(lm, frame()) : null)
      if (view.dropped) setDropped(view.dropped)
      else if (view.phase === 'grabbed') setDropped(undefined)
      setPhase(view.cursor ? view.phase : 'none')
    },
    [machine, sendIntents, toClient, drawMask, frame],
  )
  const { status, failure, delegate, fps } = useHandTracker({
    videoRef: noVideo,
    external: video,
    onFrame,
  })
  useEffect(() => {
    fpsRef.current = fps
  }, [fps])

  useEffect(() => {
    if (!failure) return
    toast(t(`hand.fail_${failure}`))
    update({ arInteraction: 'touch' })
  }, [failure, t, update])

  const message =
    status === 'starting' || status === 'downloading'
      ? t('hand.startingCamera')
      : phase === 'none'
        ? t('hand.coachCameraShow')
        : phase === 'grabbed' || phase === 'tilting'
          ? t('hand.coachCarry')
          : dropped
            ? t(`hand.dropped_${dropped}`)
            : t('hand.coachUse')

  return (
    <>
      <canvas
        ref={maskRef}
        aria-hidden
        data-testid="hand-mask"
        className="pointer-events-none fixed z-20"
      />
      <div
        data-testid="hand-camera"
        className="pointer-events-auto flex items-center gap-2 rounded-2xl border-2 border-white/80 bg-black/70 px-3 py-2 text-sm text-white"
      >
        <p role="status" aria-live="polite" className="flex-1 font-semibold">
          {message}
        </p>
        {status === 'running' && delegate && (
          <p data-testid="hand-speed" className="text-xs text-white/80">
            {t('hand.speed', { delegate, fps })}
            {import.meta.env.DEV && depth !== null && ` · ${Math.round(depth)} mm`}
          </p>
        )}
        <Button
          size="sm"
          variant="outline"
          className="min-h-11"
          onClick={() => update({ arInteraction: 'touch' })}
        >
          {t('hand.stop')}
        </Button>
      </div>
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
