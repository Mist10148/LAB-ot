/**
 * Interactive 2D bench (P8-14, P8-37, P8-38): the same tray, items, colours and states as
 * the 3D bench, drawn as layered SVG from the item catalog (BENCH-ART §5). No three.js,
 * so it never loads the 3D chunk; it is the bench on devices without WebGL 2, on the
 * compatibility preset, or by choice.
 *
 * - Drag a source: it leans towards the nearest vessel and pours once its spout is over
 *   that vessel's mouth (the shared `PourDrag`, exactly as in 3D); letting go just short
 *   of a mouth still pours.
 * - Tap a source to choose it, then tap a vessel (tap-to-pour).
 * - Keyboard and screen readers use the shared BenchControls below the drawing.
 * The view is a front view of the tray with a little depth: the front row (sources)
 * sits slightly lower than the back row (vessels).
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { CATALOG, itemHeight, type ItemId } from '@/features/bench/catalog'
import { mouthLow, pivotOf, spillRadius } from '@/features/bench/restPose'
import { PourDrag, TILT_STEP_DEG, TiltGesture, type Target } from '@/features/bench/interaction'
import { intentAllowed } from '@/features/bench/input/intents'
import { BENCH_TILT_EVENT, type BenchTiltDetail } from '@/features/bench/input/pointerBridge'
import { BALLOON_HEIGHT, layoutBench, type BenchLayout } from '@/features/bench/layout'
import { liquidTable, type LiquidState } from '@/features/bench/liquids'
import { isMoving, poseAt, type Pose } from '@/features/bench/motion'
import { levelForVolume, mouthRadius, outerRadiusAt, rimY } from '@/features/bench/profile'
import type { BenchBackend, Detail } from '@/lib/graphics'
import { isTap } from '@/lib/gestures'
import { usePrefersReducedMotion } from '@/lib/motion'
import { useSettings, type ArInteraction } from '@/lib/settings'
import { resolveSurface } from '@/features/bench/surface'
import { cn } from '@/lib/utils'
import { flags } from '@/lib/flags'
import { StageSheet } from '@/components/camera/CameraStage'
import { BenchControls } from './BenchControls'
import { TiltGauge } from './TiltGauge'
import { carrySourceOf } from './carry'
import { blotchShape } from './puddleShape'
import { clothDrip, clothSag, streamEndY } from './cloth'
import { benchBodies, useBenchPhysics } from './bench-physics'
import { Item2D, Stream2D, useEased } from './items2d'
import {
  fallsIn,
  labelText,
  sedimentDrawMl,
  withAmount,
  sourceVolume,
  streamLook,
  usePoured,
  useBenchNote,
  usePuddles,
  useSpills,
  useBenchPour,
  vesselSpot,
  type BenchPour,
  type BenchProps,
  type BenchSource,
  type BenchVessel,
  usePourSound,
} from './bench-shared'
import { playSfx } from '@/lib/sfx'

export const VIEW_W = 360
export const VIEW_H = 240
/** How much lower the front of the tray is drawn than the back, per mm of depth. */
const DEPTH = 0.32
const BASE_TABLE = liquidTable()

type Interaction = ArInteraction
type Frame = ReturnType<typeof frame2D>

/** Fits the tray in the view: px per mm, the tray's centre and the back row's base line. */
export function frame2D(layout: BenchLayout) {
  const headroom = 70 // mm above the tallest item for a held source and the labels
  const s = Math.min(
    (VIEW_W - 24) / layout.tray.width,
    (VIEW_H - 30) / (layout.height + headroom + layout.tray.depth * DEPTH),
  )
  // Centre the drawing (items, headroom and the tray's depth) in the view's height.
  const content = (layout.height + headroom + layout.tray.depth * DEPTH) * s
  const top = Math.max(8, (VIEW_H - content) / 2)
  return { s, ox: VIEW_W / 2, back: top + (layout.height + headroom) * s }
}

/** Tray mm (x across, y up, z towards the viewer) to view units. */
export const toView2D = (f: Frame, x: number, y: number, z: number) => ({
  x: f.ox + x * f.s,
  y: f.back + (z + 30) * DEPTH * f.s - y * f.s,
})

/** View units back to the tray, on the vessel row (a front view can't show depth). */
export const fromView2D = (f: Frame, vx: number, row: number) => ({ x: (vx - f.ox) / f.s, z: row })

interface Press {
  id: string
  pointerId: number
  clientX: number
  clientY: number
  dragging: boolean
}

export function Bench2D({
  vessels,
  sources,
  onPour,
  onKnock,
  onStandUp,
  event,
  stepId,
  pour: shared,
  interaction = 'touch',
  showControls = true,
  physics = 'simple',
  detail = 'low',
  probe = null,
  onProbe,
  staged = false,
  stageTools,
}: BenchProps & {
  /** Full screen (the stage without the camera): the drawing fills it, the controls float. */
  staged?: boolean
  /** The bench's toolbar, shown in the stage's sheet while staged. */
  stageTools?: ReactNode
  /** Model detail (P8-57): Low-poly is today's drawing. */
  detail?: Detail
  /** Time this detail level for the device check (P8-58), then report it. */
  probe?: Detail | null
  onProbe?: (detail: Detail, fps: number) => void
  /** Pour state from a parent that switches between 2D and 3D (keeps the chosen source). */
  pour?: BenchPour
  interaction?: Interaction
  showControls?: boolean
  /** Physics engine (P8-53): 'planck2d' for Realistic, else today's Quirky motion. */
  physics?: BenchBackend
}) {
  const { t } = useTranslation()
  const own = useBenchPour({ vessels, sources, onPour, onKnock, onStandUp, stepId, t })
  const bench = shared ?? own
  const reduced = usePrefersReducedMotion()
  const animations = useSettings((s) => s.graphics.animations)
  // The 2D bench never has a camera: No tray is a plain table top (P8-172).
  const surface = resolveSurface({
    tray: useSettings((s) => s.benchTray),
    anchored: false,
    inXR: false,
    cameraOverlay: false,
  })
  const still = reduced || !animations
  const svgRef = useRef<SVGSVGElement>(null)
  // What each mode may do comes from one table (P8-175); Hand keeps touch working.
  const direct = intentAllowed(interaction, 'carry') && bench.canPour
  const pointerOn = intentAllowed(interaction, 'select')

  const layout = useMemo(() => layoutBench(vessels, sources), [vessels, sources])
  const f = useMemo(() => frame2D(layout), [layout])
  const place = useMemo(() => new Map(layout.items.map((i) => [i.id, i])), [layout])
  const row = layout.items.find((i) => i.kind === 'vessel')?.z ?? 0
  // Real physics (P8-53): the world runs in tray millimetres; the drawing scale is separate.
  const bodies = useMemo(() => benchBodies(vessels, sources, place), [vessels, sources, place])
  const kick = useRef<() => void>(() => undefined)
  const host = useBenchPhysics({
    kind: physics,
    bodies,
    tray: layout.tray,
    bench,
    still,
    onChange: () => kick.current(),
  })
  // Rebuilt every render: with real physics a cup that slid is poured into where it
  // stands now (and the bench redraws every frame while anything moves).
  const targets: Target[] = vessels.map((v) => ({
    id: v.id,
    x: (host.realistic ? host.pose(v.id)?.x : undefined) ?? place.get(v.id)?.x ?? 0,
    z: row,
    spec: CATALOG[v.item],
  }))
  const latest = useRef({ targets, bench, sources, vessels })
  latest.current = { targets, bench, sources, vessels }
  const drag: PourDrag = useMemo(
    () =>
      new PourDrag(
        // A held cup never pours into itself (P8-261).
        () => {
          const own = latest.current.sources.find((s) => s.id === drag.source)?.from
          return own ? latest.current.targets.filter((t) => t.id !== own) : latest.current.targets
        },
        (s, v, via) => latest.current.bench.pour(v, s, via),
        (id) => {
          const src = latest.current.sources.find((x) => x.id === id)
          const cup = src?.from && latest.current.vessels.find((v) => v.id === src.from)
          return CATALOG[cup ? cup.item : (src?.item ?? 'bottle')]
        },
      ),
    [],
  )
  // The engine was asked mid-gesture (the stream rested in a mouth): redraw.
  drag.onChange = () => setTick((n) => n + 1)
  const [puddles, addPuddle] = usePuddles(stepId, sources)
  const note = useBenchNote((s) => s.note)
  drag.onMiss = addPuddle
  const poured = usePoured(event)
  const press = useRef<Press | null>(null)
  const tiltGesture = useMemo(() => new TiltGesture(), [])
  const [, setTick] = useState(0)
  const redraw = () => setTick((n) => n + 1)
  // The hand-poured stream: when it last stopped, for its short tail (P8-198).
  const streamStop = useRef(-Infinity)
  const streaming = drag.streaming && !still
  usePourSound(drag.streaming, sources.find((s) => s.id === drag.source)?.action)
  const tail = !streaming && performance.now() - streamStop.current < STREAM_TAIL_MS
  const wasStreaming = useRef(false)
  if (wasStreaming.current && !streaming) streamStop.current = performance.now()
  wasStreaming.current = streaming
  // While liquid flows (or its tail falls), time counts with the pointer still: redraw.
  useEffect(() => {
    if (!streaming && !tail) return
    const id = requestAnimationFrame(() => {
      drag.tick(Date.now())
      redraw()
    })
    return () => cancelAnimationFrame(id)
  })
  /** Let go of the held source: nothing pours, nothing is chosen (P8-240). */
  const putDown = () => {
    if (!drag.active) return
    drag.cancel()
    host.hold(null)
    kick.current()
    press.current = null
    redraw()
  }
  // The wheel, the ↑/↓ keys and the wrist (Hand mode) tip a held source too.
  useEffect(() => {
    const svg = svgRef.current
    const nudge = (deg: number) => {
      drag.setTilt(drag.tilt + deg)
      redraw()
    }
    const wheel = (e: WheelEvent) => {
      if (!drag.active) return
      e.preventDefault()
      nudge(Math.sign(e.deltaY) * TILT_STEP_DEG)
    }
    const key = (e: KeyboardEvent) => {
      // Escape puts the held source down without pouring (P8-240).
      if (drag.active && e.key === 'Escape') {
        e.preventDefault()
        putDown()
        return
      }
      if (!drag.active || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
      e.preventDefault()
      nudge(e.key === 'ArrowDown' ? TILT_STEP_DEG : -TILT_STEP_DEG)
    }
    // Hand mode: the wrist's tilt, bridged from the hand tracker (P8-202).
    const wrist = (e: Event) => {
      if (!drag.active) return
      drag.setTilt((e as CustomEvent<BenchTiltDetail>).detail.deg)
      redraw()
    }
    svg?.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', key)
    window.addEventListener(BENCH_TILT_EVENT, wrist)
    return () => {
      svg?.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', key)
      window.removeEventListener(BENCH_TILT_EVENT, wrist)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- putDown reads the live drag and refs
  }, [drag])
  useEffect(() => {
    drag.cancel()
    host.hold(null)
    press.current = null
  }, [stepId, drag, host])
  // The physics loop: steps the world every frame while anything moves, then stops.
  useEffect(() => {
    if (!host.realistic) {
      kick.current = () => undefined
      return
    }
    let raf = 0
    let running = false
    let last = 0
    const loop = (t: number) => {
      const awake = host.frame(Math.min(100, t - last))
      last = t
      setTick((n) => n + 1)
      if (awake) raf = requestAnimationFrame(loop)
      else running = false
    }
    kick.current = () => {
      if (running) return
      running = true
      last = performance.now()
      raf = requestAnimationFrame(loop)
    }
    kick.current()
    return () => {
      cancelAnimationFrame(raf)
      kick.current = () => undefined
    }
  }, [host, host.realistic])
  // The device check's render timing (P8-58): 30 redraws back to back, after 3 to warm up.
  useEffect(() => {
    if (!probe || !onProbe) return
    let raf = 0
    let n = 0
    let t0 = 0
    const loop = (t: number) => {
      n++
      if (n === 3) t0 = t
      setTick((k) => k + 1)
      if (n === 33) onProbe(probe, 30000 / Math.max(1, t - t0))
      else raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [probe, onProbe])
  // Redraw every frame while a vessel sways or falls; stop when all are at rest.
  const now = Date.now()
  const moving = !still && !host.realistic && vessels.some((v) => isMoving(bench.motion(v.id), now))
  useEffect(() => {
    if (!moving) return
    const id = requestAnimationFrame(() => setTick((n) => n + 1))
    return () => cancelAnimationFrame(id)
  })

  /** Pointer position in view units (the drawing is letterboxed: use its matrix, B-107). */
  function toView(e: { clientX: number; clientY: number }) {
    const ctm = svgRef.current?.getScreenCTM?.()
    if (ctm) {
      const inv = ctm.inverse()
      return {
        x: inv.a * e.clientX + inv.c * e.clientY + inv.e,
        y: inv.b * e.clientX + inv.d * e.clientY + inv.f,
      }
    }
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || !rect.width || !rect.height) return { x: e.clientX, y: e.clientY }
    const k = Math.min(rect.width / VIEW_W, rect.height / VIEW_H)
    return {
      x: (e.clientX - rect.left - (rect.width - VIEW_W * k) / 2) / k,
      y: (e.clientY - rect.top - (rect.height - VIEW_H * k) / 2) / k,
    }
  }

  function onSourceDown(e: ReactPointerEvent<SVGGElement>, id: string) {
    if (!pointerOn || !bench.canPour) return
    e.preventDefault()
    // The hand bridge already sends subsequent simulated events to this element.
    if (e.nativeEvent.isTrusted) e.currentTarget.setPointerCapture?.(e.pointerId)
    press.current = {
      id,
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      dragging: false,
    }
  }

  function onSourceMove(e: ReactPointerEvent<SVGGElement>) {
    const p = press.current
    if (!p || e.pointerId !== p.pointerId) return
    if (!p.dragging) {
      // Buttons only: a source can be chosen by tapping but not dragged.
      if (!direct || isTap(e.clientX - p.clientX, e.clientY - p.clientY)) return
      p.dragging = true
      bench.setSource(p.id)
      drag.begin(p.id, {
        x: place.get(sources.find((x) => x.id === p.id)?.from ?? p.id)?.x ?? 0,
        z: row,
      })
      playSfx('pickup')
      tiltGesture.start(e.clientX, e.clientY, Date.now())
    }
    // After holding still, a pull down tips it instead of carrying it (P8-198).
    const tilt = tiltGesture.point(e.clientX, e.clientY, Date.now(), drag.tilt, drag.mouthOver)
    if (tilt !== null) {
      drag.setTilt(tilt)
      redraw()
      return
    }
    // The held item may go a little past the tray's edge; let go there, it drops back.
    const w = layout.tray.width / 2 + 60
    const at = fromView2D(f, toView(e).x, row)
    drag.move({ x: Math.max(-w, Math.min(w, at.x)), z: row })
    redraw()
  }

  /** A cancelled pointer never pours (P8-153). */
  function onSourceCancel() {
    drag.cancel()
    host.hold(null)
    kick.current()
    press.current = null
    redraw()
  }

  function onSourceUp(e: ReactPointerEvent<SVGGElement>) {
    const p = press.current
    if (!p || e.pointerId !== p.pointerId) return
    if (e.nativeEvent.isTrusted) e.currentTarget.releasePointerCapture?.(e.pointerId)
    if (p.dragging) {
      drag.end()
      playSfx('putdown')
    } else bench.setSource(p.id)
    host.hold(null)
    kick.current()
    press.current = null
    redraw()
  }

  function onVesselTap(id: string) {
    // A knocked-over vessel stands back up when tapped (Job D), in any mode that acts.
    if (vessels.find((v) => v.id === id)?.tipped) {
      if (pointerOn) {
        bench.standUp(id)
        host.standUp(id)
        kick.current()
      }
      return
    }
    // Tapping a vessel pours only in Touch & mouse (and Hand) mode, as in 3D (B-118).
    if (direct && !drag.active) bench.pour(id, undefined, 'tap')
  }

  const pose = drag.pose()
  const trayL = toView2D(f, -layout.tray.width / 2, 0, -layout.tray.depth / 2)
  const trayR = toView2D(f, layout.tray.width / 2, 0, layout.tray.depth / 2)

  const picture = (
    <div
      className={cn(
        'bench-backdrop relative overflow-hidden text-[#3d3530] dark:text-[#e8e2da]',
        // Full screen: the drawing sits between the stage's top controls and its bar.
        staged
          ? cn(
              'absolute inset-0 pt-[calc(var(--stage-top,0px)+0.5rem)] pb-[calc(var(--stage-bar,0px)+4rem)]',
              // A laptop's open controls float down the right side: keep the cups clear.
              'desk:group-has-[[data-testid=stage-sheet]>[aria-expanded=true]]/full:pr-[25rem]',
            )
          : 'rounded-2xl',
      )}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={t('player.bench2dLabel')}
        className={cn('block w-full select-none', staged ? 'h-full' : 'h-64 phone-land:h-48')}
        data-testid="bench-2d"
      >
        <defs>
          <linearGradient id="bench-tray" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fdf9f4" />
            <stop offset="1" stopColor="#efe6dc" />
          </linearGradient>
        </defs>
        {surface === 'table' ? (
          // No tray (P8-172): a plain table top from edge to edge.
          <g data-testid="bench-table-2d">
            <rect
              x={0}
              y={trayL.y}
              width={VIEW_W}
              height={VIEW_H - trayL.y}
              className="fill-[#e8d9c6] dark:fill-[#6b5a4c]"
            />
            <path
              d={`M 0 ${trayL.y} L ${VIEW_W} ${trayL.y}`}
              stroke="currentColor"
              strokeOpacity="0.25"
              strokeWidth="1.2"
            />
          </g>
        ) : (
          // The tray: a soft shadow, the top face and its rounded front edge.
          <g data-testid="bench-tray-2d">
            {/* A soft edge from three stacked rectangles: no blur filter (frame rate). */}
            {[4.5, 2.5, 0.5].map((grow) => (
              <rect
                key={grow}
                x={trayL.x + 4 - grow}
                y={trayL.y + 4 - grow}
                width={trayR.x - trayL.x + grow * 2}
                height={trayR.y - trayL.y + 6 + grow * 2}
                rx={10 + grow}
                fill="#3b2a1f"
                opacity="0.055"
              />
            ))}
            <rect
              x={trayL.x}
              y={trayL.y}
              width={trayR.x - trayL.x}
              height={trayR.y - trayL.y}
              rx="10"
              fill="url(#bench-tray)"
              stroke="currentColor"
              strokeOpacity="0.25"
              strokeWidth="1.2"
            />
            <path
              d={`M ${trayL.x + 10} ${trayR.y + 0.5} L ${trayR.x - 10} ${trayR.y + 0.5}`}
              stroke="#d9cbbb"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Puddles a missed stream left on the tray (P8-199). */}
        {puddles.map((p) => {
          const c = toView2D(f, p.x, 0, row)
          const r = spillRadius(p.ml) * f.s
          return (
            <g
              key={p.key}
              data-testid="puddle"
              opacity={0.55}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={t('player.clickToWipe')}
              onClick={() => useSpills.getState().wipe()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  useSpills.getState().wipe()
                }
              }}
              onPointerMove={(e) => useSpills.getState().setHover({ x: e.clientX, y: e.clientY })}
              onPointerLeave={() => useSpills.getState().setHover(null)}
            >
              {blotchShape(p.key, r).map((b, i) => (
                <ellipse
                  key={i}
                  cx={c.x + b.dx}
                  cy={c.y + b.dz * 0.22}
                  rx={b.r}
                  ry={Math.max(1.5, b.r * 0.22)}
                  fill={`rgb(${p.rgb.join(' ')})`}
                />
              ))}
            </g>
          )
        })}

        {/* Back row: vessels (pour targets). */}
        {vessels.map((v) => {
          if (!place.get(v.id)) return null
          const body = host.realistic ? host.pose(v.id) : null
          const spot = vesselSpot(v, place, vessels, layout.tray)
          const carrySrc = carrySourceOf(v.id, sources)
          const rest = v.tipped ? { dx: 0, dz: 0 } : host.offset(v.id)
          const p = body ?? { x: spot.x + rest.dx, y: 0, z: spot.z + rest.dz }
          return (
            <Vessel2D
              key={v.id}
              vessel={v}
              at={toView2D(f, p.x, body?.y ?? 0, p.z)}
              turn={body ? svgTurn(body.q) : undefined}
              trayY={(body?.y ?? 0) * f.s}
              trayX={[trayL.x - toView2D(f, p.x, 0, p.z).x, trayR.x - toView2D(f, p.x, 0, p.z).x]}
              scale={f.s}
              target={drag.target === v.id}
              last={bench.lastCup === v.id}
              event={event && event.vessel === v.id ? event : null}
              still={still}
              tappable={pointerOn && (bench.canPour || !!v.tipped)}
              onTap={() => (carrySrc ? bench.setSource(carrySrc.id) : onVesselTap(v.id))}
              hold={
                carrySrc && pointerOn && bench.canPour && !v.tipped
                  ? {
                      down: (e) => onSourceDown(e, carrySrc.id),
                      move: onSourceMove,
                      up: onSourceUp,
                      cancel: onSourceCancel,
                    }
                  : undefined
              }
              held={!!carrySrc && drag.source === carrySrc.id && drag.active}
              pose={poseAt(bench.motion(v.id), now, still)}
              detail={detail}
            />
          )
        })}

        {/* A short stream after a tap or button pour. */}
        {event && !drag.active && (
          <ButtonStream
            key={event.seq}
            vessels={vessels}
            sources={sources}
            event={event}
            place={place}
            f={f}
            still={still}
          />
        )}

        {/* Front row: sources. The held one is tipped about its middle. */}
        {sources.map((s) => {
          // A cup that is poured from (Cup A through the cloth) is drawn here only while
          // it is held: the real cup waits, unseen, in its place (P8-261).
          const cup = s.from ? vessels.find((v) => v.id === s.from) : undefined
          const p = place.get(cup ? cup.id : s.id)
          if (!p) return null
          const held = drag.source === s.id ? pose : null
          if (cup && !held) return null
          const item = cup ? cup.item : (s.item ?? 'bottle')
          const spec = CATALOG[item]
          // The held item goes where the hand carries it: it never pushes a cup (P8-197).
          const pivot = itemHeight(spec) / 2
          const at = held ? toView2D(f, held.x, held.y, row) : toView2D(f, p.x, 0, p.z)
          const rot = held ? held.tilt * Math.sign(held.dir.x || 1) : 0
          const chosen = bench.source === s.id
          return (
            <g
              key={s.id}
              data-testid={`bottle-${s.id}`}
              data-chosen={chosen ? 'true' : undefined}
              onPointerDown={(e) => onSourceDown(e, s.id)}
              onPointerMove={onSourceMove}
              onPointerUp={onSourceUp}
              onPointerCancel={onSourceCancel}
              style={{
                transform: `translate(${at.x}px, ${at.y - pivot * f.s}px) rotate(${rot}deg) translate(0px, ${pivot * f.s}px)`,
                transformBox: 'view-box',
                transformOrigin: '0 0',
                transition: held || still ? undefined : 'transform 260ms cubic-bezier(.2,.8,.2,1)',
                touchAction: 'none',
              }}
              className={cn(
                pointerOn && bench.canPour && (direct ? 'cursor-grab' : 'cursor-pointer'),
                held && 'cursor-grabbing',
              )}
            >
              <rect
                x={-spec.footprint * f.s - 6}
                y={-itemHeight(spec) * f.s - 6}
                width={spec.footprint * 2 * f.s + 12}
                height={itemHeight(spec) * f.s + 12}
                fill="transparent"
              />
              <Item2D
                item={item}
                scale={f.s}
                liquid={
                  cup
                    ? cup.liquid
                    : s.liquid && spec.receives && spec.capacityMl > 0
                      ? s.liquid
                      : null
                }
                volumeMl={cup ? cup.volumeMl : sourceVolume(item, poured.get(s.id))}
                // Tipped by hand, its liquid stays level (P8-198).
                lean={held ? rot : undefined}
                detail={detail}
                highlight={chosen && !held ? 'chosen' : null}
                still={still}
              />
            </g>
          )
        })}

        {/* The hand-poured stream, from the low side of the lip (P8-198). */}
        {(streaming || tail) && drag.source && (
          <HandStream2D
            source={sources.find((s) => s.id === drag.source)}
            drag={drag}
            vessels={vessels}
            targets={targets}
            f={f}
            row={row}
            fade={tail ? 1 - (performance.now() - streamStop.current) / STREAM_TAIL_MS : 1}
          />
        )}
      </svg>
      {drag.active && <TiltGauge tilt={Math.round(drag.tilt)} onPutDown={putDown} />}
    </div>
  )
  const controls = (
    <>
      {staged && stageTools}
      {note && (
        <p data-testid="bench-hint" className="text-sm font-semibold text-warn">
          {note}
        </p>
      )}
      {showControls && (
        <BenchControls
          vessels={vessels}
          sources={sources}
          pour={bench}
          showPour={intentAllowed(interaction, 'pour')}
        />
      )}
    </>
  )
  return flags.fullscreenCamera ? (
    <div className={staged ? 'group/full relative h-full' : 'space-y-2'}>
      {picture}
      <StageSheet active={staged} defaultOpen={false}>
        {controls}
      </StageSheet>
    </div>
  ) : (
    <div className="space-y-2">
      {picture}
      {controls}
    </div>
  )
}

/** A hand-poured stream keeps falling this long after the source is tipped back, ms. */
const STREAM_TAIL_MS = 150

/**
 * The stream from a source the student tips (P8-198): from the low side of its lip into
 * the mouth below, onto that cup's liquid, or down to the tray.
 */
function HandStream2D({
  source,
  drag,
  vessels,
  targets,
  f,
  row,
  fade,
}: {
  source: BenchSource | undefined
  drag: PourDrag
  vessels: BenchVessel[]
  targets: Target[]
  f: Frame
  row: number
  fade: number
}) {
  if (!source || !fallsIn(source.action)) return null
  const spec = CATALOG[source.item ?? 'bottle']
  const mouth = drag.spoutPoint()
  const a = (drag.tilt * Math.PI) / 180
  const side = Math.sign(drag.dir.x || 1)
  const lip = mouthRadius(spec)
  const top = toView2D(f, mouth.x, mouth.y, row)
  const from = {
    x: top.x + side * lip * Math.cos(a) * f.s,
    y: top.y + lip * Math.sin(a) * f.s,
  }
  const t = drag.target ? targets.find((x) => x.id === drag.target) : undefined
  const v = t && vessels.find((x) => x.id === t.id)
  // Onto the cloth when the cup has one (P8-268), else onto its liquid.
  const to =
    t && v
      ? toView2D(f, t.x, streamEndY(CATALOG[v.item], v.volumeMl, v.cover), row)
      : { x: from.x, y: toView2D(f, 0, 0, row).y }
  return (
    <g opacity={Math.max(0, Math.min(1, fade))} data-testid="hand-stream">
      <Stream2D
        from={from}
        to={to}
        liquid={source.liquid ?? null}
        width={Math.max(2, 4 * f.s)}
        look={streamLook(source.action)}
      />
      {t && v && <ClothDrip2D vessel={v} x={t.x} z={row} f={f} liquid={source.liquid ?? null} />}
    </g>
  )
}

/** A vessel with its liquid, effects, balloon and label pill. */
/** SVG rotation (degrees, clockwise on screen) of a 2D body's quaternion about z. */
const svgTurn = (q: readonly [number, number, number, number]) =>
  (-2 * Math.atan2(q[2], q[3]) * 180) / Math.PI

function Vessel2D({
  vessel,
  at,
  scale,
  target,
  last,
  event,
  still,
  tappable,
  onTap,
  hold,
  held = false,
  pose,
  turn,
  detail,
  trayY = 0,
  trayX,
}: {
  detail?: Detail
  /** The tray's top line below this vessel's origin, px (a Realistic body may be lifted). */
  trayY?: number
  /** The tray's left and right ends relative to this vessel, px: a spill stays on it. */
  trayX?: [number, number]
  /** Wobble or tip (Job D): a lean about the base edge. */
  pose?: Pose
  /** Real physics (P8-53): the body's turn about its base centre, SVG degrees. */
  turn?: number
  vessel: BenchVessel
  at: { x: number; y: number }
  scale: number
  target: boolean
  last: boolean
  event: NonNullable<BenchProps['event']> | null
  still: boolean
  tappable: boolean
  onTap: () => void
  /** Pointer handlers of a cup that can be lifted and tipped to pour (P8-261). */
  hold?: {
    down: (e: React.PointerEvent<SVGGElement>) => void
    move: (e: React.PointerEvent<SVGGElement>) => void
    up: (e: React.PointerEvent<SVGGElement>) => void
    cancel: () => void
  }
  /** The cup is in the hand: it stays here, unseen, so the pointer keeps its grip. */
  held?: boolean
}) {
  const spec = CATALOG[vessel.item]
  // The level rises with the pour; the balloon fills on the reaction's timing.
  const volume = useEased(
    vessel.volumeMl,
    event ? Math.max(350, event.timing.durationMs * 0.5) : 0,
    still,
  )
  const inflating = !!event?.effects.includes('inflate')
  const fill = useEased(
    vessel.balloon?.inflated ? 1 : 0,
    inflating ? event!.timing.durationMs : 0,
    still,
    inflating ? event!.timing.delayMs : 0,
  )
  const precipitate = event?.precipitate ? (BASE_TABLE.get(event.precipitate) ?? null) : null
  const top = (vessel.balloon ? rimY(spec) + 30 + BALLOON_HEIGHT * fill : itemHeight(spec)) * scale
  // Two short lines fit above a cup: the name, then the liquid's name (BENCH-ART §6).
  const name = vessel.label
  const state =
    withAmount(vessel.stateName, vessel.volumeMl)?.replace(/^./, (c) => c.toLowerCase()) ?? null
  // "purple, 45 mL" on one line is wider than the gap between cups: the amount gets its
  // own line, so each label stays over its own cup.
  const [colour, amount] = state ? state.split(/,\s*(?=[\d.]+\s*mL$)/i) : []
  const lines = [colour, amount].filter((x): x is string => !!x)
  const pillW = Math.max(22, Math.max(name.length * 5.4, ...lines.map((l) => l.length * 4.4)) + 10)
  const pillH = 15 + lines.length * 7.6
  // The 2D bench is a front view: a lean shows to the left or right, about the base edge
  // on that side (a lean towards or away from the viewer shows to the right).
  const lean =
    turn !== undefined ? Math.sign(vessel.tipped?.dir.x || turn || 1) : Math.sign(pose?.dir.x || 1)
  const tilt = turn ?? (pose?.tilt ?? 0) * lean
  const pivotX = turn !== undefined ? 0 : lean * pivotOf(vessel.item) * scale
  // Quirky: lifted so its lowest drawn point rests on the tray line (B-170).
  const lift = turn === undefined ? (pose?.lift ?? 0) * scale : 0
  const spill =
    vessel.tipped && vessel.tipped.spilledMl > 0 && vessel.tipped.spill
      ? spill2D(vessel.item, vessel.tipped.spilledMl, tilt, turn !== undefined, scale, trayY, trayX)
      : null
  return (
    <g
      data-testid={vessel.balloon ? 'balloon-bottle' : `cup-${vessel.id}`}
      data-target={target ? 'true' : undefined}
      data-level={Math.round(levelForVolume(spec, vessel.volumeMl))}
      onClick={onTap}
      onPointerDown={hold?.down}
      onPointerMove={hold?.move}
      onPointerUp={hold?.up}
      onPointerCancel={hold?.cancel}
      style={{ ...(hold ? { touchAction: 'none' } : {}), ...(held ? { opacity: 0 } : {}) }}
      className={cn(tappable && 'cursor-pointer', hold && 'cursor-grab')}
      transform={`translate(${at.x} ${at.y})`}
      data-tipped={vessel.tipped ? 'true' : undefined}
    >
      <rect
        x={-spec.footprint * scale - 6}
        y={-itemHeight(spec) * scale - 24}
        width={spec.footprint * 2 * scale + 12}
        height={itemHeight(spec) * scale + 26}
        fill="transparent"
      />
      {/* What spilled lies on the tray from where the mouth fell (Job D, B-174). */}
      {spill && vessel.tipped?.spill && (
        <ellipse
          data-testid={`spill-${vessel.id}`}
          cx={spill.cx}
          cy={spill.cy}
          rx={spill.rx}
          ry={spill.ry}
          fill={`rgb(${vessel.tipped.spill.rgb.join(',')})`}
          fillOpacity={0.55}
        />
      )}
      <g
        transform={
          [lift ? `translate(0 ${-lift})` : '', tilt ? `rotate(${tilt} ${pivotX} 0)` : '']
            .join(' ')
            .trim() || undefined
        }
      >
        <Item2D
          item={vessel.item}
          lean={tilt}
          detail={detail}
          scale={scale}
          // A balloon on the table holds powder out of sight: it shows a little round.
          liquid={vessel.item === 'balloon' ? null : vessel.liquid}
          fill={vessel.item === 'balloon' ? (vessel.volumeMl > 0 ? 0.18 : 0) : undefined}
          volumeMl={volume}
          highlight={target ? 'target' : last ? 'chosen' : null}
          effects={event?.effects}
          timing={event?.timing}
          seq={event?.seq}
          precipitate={precipitate}
          still={still}
        />
        {/* Quarter, half and three-quarter marks on the wall: how full a cup is (P8-233). */}
        {!vessel.balloon && spec.receives && spec.capacityMl > 0 && vessel.item !== 'dish' && (
          <g data-testid={`marks-${vessel.id}`} aria-hidden>
            {[0.25, 0.5, 0.75].map((f) => {
              const y = levelForVolume(spec, spec.capacityMl * f)
              const x = (outerRadiusAt(spec, y) - spec.wall) * scale
              return (
                <line
                  key={f}
                  x1={x}
                  x2={x - (f === 0.5 ? 7 : 4) * scale}
                  y1={-y * scale}
                  y2={-y * scale}
                  stroke="var(--ink, #1c1b2a)"
                  strokeOpacity={0.45}
                  strokeWidth={f === 0.5 ? 1.4 : 1}
                />
              )
            })}
          </g>
        )}
        {vessel.sediment && (
          // Sand lying at the bottom, under the liquid.
          <path
            data-testid={`sediment-${vessel.id}`}
            d={(() => {
              const b = spec.base
              const t = levelForVolume(spec, sedimentDrawMl(vessel.sediment.ml))
              const r0 = (outerRadiusAt(spec, b) - spec.wall - 0.6) * scale
              const r1 = (outerRadiusAt(spec, t) - spec.wall - 0.6) * scale
              return `M ${-r0} ${-b * scale} L ${r0} ${-b * scale} L ${r1} ${-t * scale} L ${-r1} ${-t * scale} Z`
            })()}
            fill={`rgb(${vessel.sediment.liquid.rgb.join(',')})`}
          />
        )}
        {vessel.cover === 'cloth' && (
          // A thin cloth over the mouth, sagging a little in the middle (a filter).
          <path
            data-testid={`cloth-${vessel.id}`}
            d={(() => {
              const r = (mouthRadius(spec) + 4) * scale
              const y = -rimY(spec) * scale
              const sag = clothSag(mouthRadius(spec)) * scale
              return `M ${-r} ${y - 1} Q 0 ${y + sag * 2} ${r} ${y - 1} L ${r} ${y - 3} Q 0 ${y + sag * 2 - 3} ${-r} ${y - 3} Z`
            })()}
            fill="#f3ead8"
            stroke="#c9b48e"
            strokeWidth={0.8}
          />
        )}
        {vessel.cover === 'cloth' && vessel.volumeMl > 0 && (
          // The grains the cloth caught lie in its sag once liquid has passed through (P8-243).
          <ellipse
            data-testid={`cloth-sand-${vessel.id}`}
            cx={0}
            cy={-rimY(spec) * scale + clothSag(mouthRadius(spec)) * scale - 1.5}
            rx={mouthRadius(spec) * scale * 0.3}
            ry={2}
            fill="#c8a265"
          />
        )}
        {vessel.balloon && (
          <g transform={`translate(0 ${-(rimY(spec) - 2) * scale})`}>
            <g data-testid="balloon" data-inflated={vessel.balloon.inflated ? 'true' : 'false'}>
              <Item2D
                item="balloon"
                scale={scale}
                liquid={null}
                volumeMl={0}
                fill={fill}
                still={still}
              />
            </g>
          </g>
        )}
      </g>
      {/* Label pill: --surface at 92% with a --line border (BENCH-ART §6). */}
      <g transform={`translate(0 ${-top - pillH + 2})`} aria-label={labelText(name, state)}>
        <rect
          x={-pillW / 2}
          y={-8}
          width={pillW}
          height={pillH}
          rx={7.5}
          fill={target || last ? 'var(--color-sun-300, #ffcb4a)' : 'var(--surface, #ffffff)'}
          fillOpacity={0.92}
          stroke="var(--line, #ebe1d6)"
          strokeWidth={0.8}
        />
        <text
          y={3.1}
          textAnchor="middle"
          fontSize={8.6}
          fontWeight={700}
          fill="var(--ink, #1f1510)"
          style={{ fontFamily: 'inherit' }}
        >
          {name}
        </text>
        {lines.map((line, i) => (
          <text
            key={i}
            y={11.4 + i * 7.6}
            textAnchor="middle"
            fontSize={6.8}
            fontWeight={600}
            fill="var(--ink, #1f1510)"
            style={{ fontFamily: 'inherit' }}
          >
            {line}
          </text>
        ))}
      </g>
    </g>
  )
}

const BASE_LIQUIDS_TABLE = liquidTable()

/**
 * What falls into a vessel after a tap or button action (650 ms), in what went in: a
 * stream from a bottle or cup, powder from a spoon, drops from a dropper, or a pour from
 * another vessel on the bench (Cup A through the cloth into Cup B). Putting on the
 * balloon and leaving a dish in the sun show nothing falling (BENCH-ART §9).
 */
function ButtonStream({
  vessels,
  sources,
  event,
  place,
  f,
  still,
}: {
  vessels: BenchVessel[]
  sources: BenchSource[]
  event: NonNullable<BenchProps['event']>
  place: Map<string, { x: number; z: number }>
  f: Frame
  still: boolean
}) {
  const [on, setOn] = useState(!still)
  useEffect(() => {
    const id = window.setTimeout(() => setOn(false), 650)
    return () => window.clearTimeout(id)
  }, [])
  const v = vessels.find((x) => x.id === event.vessel)
  const p = v && place.get(v.id)
  if (!on || !v || !p || !fallsIn(event.action)) return null
  const spec = CATALOG[v.item]
  const src = sources.find((s) => s.id === event.source)
  const moved = event.liquid ? BASE_LIQUIDS_TABLE.get(event.liquid) : undefined
  const fromV = event.from ? vessels.find((x) => x.id === event.from) : undefined
  const fromP = fromV && place.get(fromV.id)
  const from = fromP
    ? toView2D(f, fromP.x + Math.sign(p.x - fromP.x) * 20, rimY(CATALOG[fromV.item]) + 30, fromP.z)
    : toView2D(f, p.x, rimY(spec) + 55, p.z)
  // Onto the cloth when the cup has one (P8-268), else onto its liquid.
  const to = toView2D(f, p.x, streamEndY(spec, v.volumeMl, v.cover), p.z)
  const liquid = (event.from ? moved : src?.liquid) ?? src?.liquid ?? v.liquid
  return (
    <>
      <Stream2D
        from={from}
        to={to}
        liquid={liquid}
        width={Math.max(2, 4 * f.s)}
        look={streamLook(event.action)}
      />
      <ClothDrip2D vessel={v} x={p.x} z={p.z} f={f} liquid={liquid} />
    </>
  )
}

/**
 * What passes a cup's cloth drips from under it onto the liquid below (P8-268): the
 * stream stops on the cloth, and only what the engine let through falls on. Nothing when
 * the cup has no cloth.
 */
function ClothDrip2D({
  vessel,
  x,
  z,
  f,
  liquid,
}: {
  vessel: BenchVessel
  x: number
  z: number
  f: Frame
  liquid: LiquidState | null | undefined
}) {
  const drip = clothDrip(CATALOG[vessel.item], vessel.volumeMl, vessel.cover)
  if (!drip) return null
  return (
    <g data-testid={`cloth-drip-${vessel.id}`}>
      <Stream2D
        from={toView2D(f, x, drip.from, z)}
        to={toView2D(f, x, drip.to, z)}
        liquid={liquid ?? null}
        width={Math.max(1.5, 2.5 * f.s)}
        look="drops"
      />
    </g>
  )
}

/**
 * Where a tipped vessel's spill lies in the front view, px from the vessel's origin: it
 * starts at the rim's lowest point (B-174), runs on along the lean, sits on the tray line
 * (not half under it) and stays on the tray.
 */
export function spill2D(
  item: ItemId,
  ml: number,
  tilt: number,
  realistic: boolean,
  scale: number,
  trayY = 0,
  trayX?: [number, number],
): { cx: number; cy: number; rx: number; ry: number } {
  const spec = CATALOG[item]
  const side = Math.sign(tilt) || 1
  const rx = spillRadius(ml) * scale
  const ry = (3 + Math.sqrt(Math.max(0, ml)) * 0.6) * scale
  let mouthX: number
  if (realistic) {
    // The rim's two ends turned about the base centre (SVG: y down, clockwise degrees).
    const a = (tilt * Math.PI) / 180
    const ends = [-1, 1].map((k) => {
      const x = k * mouthRadius(spec) * scale
      const y = -rimY(spec) * scale
      return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) }
    })
    mouthX = (ends[0].y > ends[1].y ? ends[0] : ends[1]).x
  } else mouthX = side * mouthLow(item, Math.abs(tilt)).X * scale
  let cx = mouthX + side * rx * 0.7
  if (trayX) cx = Math.max(trayX[0] + rx, Math.min(trayX[1] - rx, cx))
  return { cx, cy: trayY - ry * 0.4, rx, ry }
}
