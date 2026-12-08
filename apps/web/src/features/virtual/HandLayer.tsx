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
import { useHandTracker } from '@/features/bench/input/useHandTracker'

export default function HandLayer({ stage }: { stage: () => HTMLElement | null }) {
  const { t } = useTranslation()
  const update = useSettings((s) => s.update)
  const videoRef = useRef<HTMLVideoElement>(null)
  const cursorRef = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<HandView['phase'] | 'none'>('none')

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
    (lm: Landmarks | null, tMs: number) => {
      const { view, intents } = machine.step(lm, tMs)
      bridge.apply(intents)
      const c = view.cursor && toClient(view.cursor)
      const dot = cursorRef.current
      if (dot) {
        dot.style.display = c ? 'block' : 'none'
        if (c) dot.style.transform = `translate(${c.x}px, ${c.y}px) translate(-50%, -50%)`
      }
      setPhase(view.cursor ? view.phase : 'none')
    },
    [machine, bridge, toClient],
  )
  const { status, failure } = useHandTracker({ videoRef, onFrame })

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
        <p role="status" className="flex-1 font-semibold">
          {message}
        </p>
        <Button size="sm" variant="outline" onClick={() => update({ arInteraction: 'touch' })}>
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
      />
    </>
  )
}
