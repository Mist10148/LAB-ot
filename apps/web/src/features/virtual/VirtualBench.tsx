/**
 * Virtual Mode / mixed-reality bench (P5). Procedural low-poly apparatus (no external
 * assets) rendered with React Three Fiber. Uses WebXR immersive-ar with hit-test when
 * available, otherwise a plain 3D view with orbit controls (fallback chain, ARCHITECTURE §7).
 * Quality follows the graphics settings (P8-19); direct manipulation (drag and tilt a
 * bottle, move/resize/turn the tray) follows the interaction setting (P8-22, P8-23).
 */
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, PerformanceMonitor } from '@react-three/drei'
import {
  createXRStore,
  XR,
  XRDomOverlay,
  useXR,
  useXRHitTest,
  useXRInputSourceEvent,
} from '@react-three/xr'
import {
  MOUSE,
  Matrix4,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  type Group,
  type Object3D,
  type PerspectiveCamera,
} from 'three'
import { useTranslation } from 'react-i18next'
import { InteractionPicker } from '@/components/InteractionPicker'
import { Button } from '@/components/ui/button'
import { useCapabilities } from '@/lib/capabilities'
import { flags } from '@/lib/flags'
import { lazyRetry } from '@/app/lazyRetry'
import { applyPinch, clamp, GestureTracker, isTap } from '@/lib/gestures'
import {
  DETAIL_SEGMENTS,
  useGraphicsQuality,
  usePerfCap,
  type BenchBackend,
  type Detail,
} from '@/lib/graphics'
import { useSettings, type ArInteraction } from '@/lib/settings'
import { intentAllowed } from '@/features/bench/input/intents'
import { useCamera } from '@/features/camera/useCamera'
import { CameraStatusCard } from '@/features/camera/CameraStatusCard'
import { StageSheet } from '@/components/camera/CameraStage'
import { LabelLayer } from '@/features/ar-labels/LabelLayer'
import { PartsBar } from '@/features/ar-labels/PartsBar'
import { cn } from '@/lib/utils'
import { useMatTracking, type MatTrack } from './useMatTracking'

// Hand mode in the camera overlay (P8-295): a raw compare, so a build without the Hand
// flag drops the chunk and the hand model code, as Bench.tsx does for HandLayer.
const HandCamera =
  import.meta.env.VITE_FEATURE_HAND_TRACKING === 'true'
    ? lazy(lazyRetry(() => import('./HandCamera'), { reload: false }))
    : null
import { layoutBench, type BenchLayout } from '@/features/bench/layout'
import { fitBenchToMat } from '@/features/bench/matFit'
import { realSize, resolveSurface } from '@/features/bench/surface'
import { useIsDark } from '@/features/bench/palette'
import { MM } from './three/geometry'
import {
  ArLightEstimation,
  Backdrop,
  StudioLights,
  ToneMapping,
  withLightEstimation,
} from './three/stage3d'
import { ArPanel } from './ArPanel'
import { TiltGauge } from './TiltGauge'
import { watchContextLoss } from './contextLoss'
import { BenchControls } from './BenchControls'
import type { SharedBench } from '@/features/shared-ar/types'
import { useBenchNote, useBenchPour, type BenchPour, type BenchProps } from './bench-shared'
import {
  BenchScene,
  QualityContext,
  RedrawOnResize,
  ResetViewOn,
  type BottleDragApi,
} from './scene3d'

export type { BenchVessel, BenchSource } from './bench-shared'

const xrStore = createXRStore({ emulate: false, hitTest: 'required' })
const subscribeXR = (fn: () => void) => xrStore.subscribe(fn)
const xrActive = () => !!xrStore.getState().session

const FOV = 32

/** The part of the picture the stage's floating controls leave free, in CSS pixels. */
interface FreeArea {
  /** Free width / free height, to 0.1. */
  aspect: number
  /** Free height / picture height, to 0.05. */
  share: number
  /** Free width, to 20 px. */
  width: number
  /** How far the free area's centre is from the picture's (right and down are positive). */
  dx: number
  dy: number
}

const px = (el: Element, name: string) =>
  parseFloat(getComputedStyle(el).getPropertyValue(name)) || 0

/**
 * In the full-screen stage the top controls, the lesson bar and (a phone on its side) the
 * side columns cover parts of the picture: the bench fits and centres in what is left.
 */
function freeArea(el: HTMLElement): FreeArea {
  const W = el.clientWidth || 1
  const H = el.clientHeight || 1
  const stage = el.closest('.camera-stage')
  let top = 0
  let bottom = 0
  let left = 0
  let right = 0
  if (stage) {
    const side = window.matchMedia?.('(orientation: landscape) and (max-height: 540px)').matches
    if (side) {
      left = 76 // the tools column
      // In a lesson the step card holds the top right corner and the bar the bottom right:
      // the tray, in the middle band, only keeps clear of their inner part.
      right = document.querySelector('[data-player-bar]') ? 200 : 0
    } else {
      top = px(stage, '--stage-top')
      bottom = px(stage, '--stage-bar') + 56 // the bar, and the sheet's handle above it
      // On a wide screen the open controls float down the right side: keep the tray (and
      // its last cup) clear of them, as the bottom keeps clear of the bar.
      const sheet = stage.querySelector<HTMLElement>('[data-testid="stage-sheet"]')
      const box = el.getBoundingClientRect()
      const r = sheet?.getBoundingClientRect()
      if (r && r.left > box.left + W / 2 && r.height > H * 0.4)
        right = Math.max(0, box.right - r.left + 16)
    }
  }
  const w = Math.max(120, W - left - right)
  const h = Math.max(120, H - top - bottom)
  return {
    aspect: Math.round((w / h) * 10) / 10,
    share: Math.round((h / H) * 20) / 20,
    width: Math.round(w / 20) * 20,
    dx: Math.round((left - right) / 2),
    dy: Math.round((top - bottom) / 2),
  }
}

const sameArea = (a: FreeArea, b: FreeArea) =>
  a.aspect === b.aspect &&
  a.share === b.share &&
  a.width === b.width &&
  a.dx === b.dx &&
  a.dy === b.dy
    ? a
    : b

/** Shifts the picture's centre to the free area's centre (camera.setViewOffset). */
function ViewOffset({ dx, dy }: { dx: number; dy: number }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const width = useThree((s) => s.size.width)
  const height = useThree((s) => s.size.height)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    if (dx || dy) camera.setViewOffset(width, height, -dx, -dy, width, height)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, width, height, dx, dy, invalidate])
  useEffect(
    () => () => {
      camera.clearViewOffset()
      camera.updateProjectionMatrix()
    },
    [camera],
  )
  return null
}

/**
 * Where the camera starts and what it orbits: far enough back that the whole tray fits
 * a portrait phone, looking down at about 24° (real size, metres).
 */
export function fitView(layout: BenchLayout, aspect = 0.75, heightShare = 1) {
  const w = layout.tray.width * MM
  const h = layout.height * MM
  // Fit into the share of the picture the stage's controls leave free (1: all of it).
  const vfov =
    2 * Math.atan(Math.tan((FOV * Math.PI) / 360) * Math.min(1, Math.max(0.3, heightShare)))
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * Math.max(aspect, 0.5))
  // Fit the tray's width (with a little air) and the tallest item's height.
  const distance = Math.max((w * 0.64) / Math.tan(hfov / 2), (h * 0.8) / Math.tan(vfov / 2), 0.3)
  // A low angle keeps tall bottles upright on screen (little keystone distortion).
  const el = (24 * Math.PI) / 180
  const ty = h * 0.32
  return {
    key: `${Math.round(w * 1000)}x${Math.round(h * 1000)}@${aspect}/${heightShare}`,
    distance,
    target: [0, ty, 0] as [number, number, number],
    position: [0, ty + Math.sin(el) * distance, Math.cos(el) * distance] as [
      number,
      number,
      number,
    ],
  }
}

const m4 = new Matrix4()
const v3 = new Vector3()
const UP = new Vector3(0, 1, 0)

type BenchHit = { kind: 'cup' | 'balloon' | 'bottle'; id?: string }

/** The bench object a raycast hit, from the `userData.bench` tag on its group. */
function benchTag(obj: Object3D | null): BenchHit | null {
  for (let o = obj; o; o = o.parent) if (o.userData?.bench) return o.userData.bench as BenchHit
  return null
}

/**
 * AR placement and interaction. The tray follows the hit-test point until the first tap
 * places it; only that tap places it (it never also pours). Every touch on the overlay is
 * handled here (`beforexrselect` is blocked so overlay touches never become XR selects):
 * in Direct mode a tap pours or picks a bottle, a drag from a bottle pours by tilting, a
 * one-finger drag elsewhere slides the tray on the surface, and two fingers pinch to
 * resize (0.5x-2x) and twist to turn it (P8-23).
 */
function Placement({
  children,
  controls,
  direct,
  bench,
  apiRef,
  trayRef,
  trayScaleRef,
}: {
  children: (interactive: boolean) => ReactNode
  controls: ReactNode
  direct: boolean
  bench: BenchPour
  apiRef: { current: BottleDragApi | null }
  trayRef: { current: Group | null }
  /** The tray mesh: AR pinch resizes it only, never the items (BENCH-ART §9). */
  trayScaleRef: { current: Group | null }
}) {
  const ref = useRef<Group>(null)
  const camera = useThree((s) => s.camera)
  const session = useXR((s) => s.session)
  const [placed, setPlaced] = useState(false)
  const [surface, setSurface] = useState(false)
  const surfaceRef = useRef(false)
  const placedRef = useRef(false)
  // XRDomOverlay renders its div in a separate React root after this component's effects
  // have run, so a plain ref is still null there: a callback ref attaches the listener
  // when the div really exists (B-110).
  const [overlayEl, setOverlayEl] = useState<HTMLDivElement | null>(null)
  placedRef.current = placed
  // Leaving AR puts the tray back at the origin, upright and full size, for the 3D view.
  useEffect(() => {
    if (session) return
    setPlaced(false)
    setSurface(false)
    surfaceRef.current = false
    ref.current?.position.set(0, 0, 0)
    trayScaleRef.current?.scale.set(1, 1, 1)
    ref.current?.rotation.set(0, 0, 0)
  }, [session, trayScaleRef])
  useEffect(() => {
    if (!overlayEl) return
    const stopSelect = (event: Event) => event.preventDefault()
    overlayEl.addEventListener('beforexrselect', stopSelect)
    return () => overlayEl.removeEventListener('beforexrselect', stopSelect)
  }, [overlayEl])
  useXRHitTest(
    (results, getWorldMatrix) => {
      if (!session || placedRef.current || !ref.current) return
      const found = results.length > 0
      if (surfaceRef.current !== found) {
        surfaceRef.current = found
        setSurface(found)
      }
      if (!found) return
      getWorldMatrix(m4, results[0])
      v3.setFromMatrixPosition(m4)
      ref.current.position.copy(v3)
    },
    'viewer',
    'plane',
  )
  useXRInputSourceEvent(
    'all',
    'select',
    () => {
      if (session && !placedRef.current && surfaceRef.current) setPlaced(true)
    },
    [session],
  )

  // --- Touch handling on the overlay ---
  const raycaster = useMemo(() => new Raycaster(), [])
  const rayAt = (x: number, y: number) => {
    raycaster.setFromCamera(
      new Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1),
      camera,
    )
    return raycaster.ray
  }
  const hitAt = (x: number, y: number): BenchHit | null => {
    if (!trayRef.current) return null
    rayAt(x, y)
    for (const h of raycaster.intersectObject(trayRef.current, true)) {
      const tag = benchTag(h.object)
      if (tag) return tag
    }
    return null
  }
  /** Where a touch meets the horizontal plane through the tray (the detected surface). */
  const surfaceAt = (x: number, y: number) => {
    const g = ref.current
    if (!g) return null
    return rayAt(x, y).intersectPlane(new Plane(UP, -g.position.y), new Vector3())
  }
  const gesture = useRef<{
    mode: 'none' | 'bottle' | 'tray'
    bottle?: string
    start?: Vector3 | null
    pos: Vector3
    scale: number
    rot: number
  }>({ mode: 'none', pos: new Vector3(), scale: 1, rot: 0 })
  const latest = useRef({ direct, bench })
  latest.current = { direct, bench }

  const tracker = useMemo(
    () =>
      new GestureTracker((ev) => {
        const g = ref.current
        const s = gesture.current
        const { direct: isDirect, bench: b } = latest.current
        if (!g) return
        if (ev.type === 'tap') {
          if (!placedRef.current) {
            if (surfaceRef.current) setPlaced(true)
            return
          }
          if (!isDirect) return
          const hit = hitAt(ev.at.x, ev.at.y)
          if (hit?.kind === 'cup' && hit.id) b.pour(hit.id)
          else if (hit?.kind === 'balloon') b.pour(null)
          else if (hit?.kind === 'bottle' && hit.id) b.setSource(hit.id)
          return
        }
        if (ev.type === 'end') {
          if (apiRef.current?.dragging()) apiRef.current.end()
          s.mode = 'none'
          return
        }
        if (!placedRef.current || !isDirect) return
        if (ev.type === 'pan') {
          if (s.mode === 'bottle' && s.bottle) {
            if (!apiRef.current?.dragging()) apiRef.current?.begin(s.bottle)
            apiRef.current?.move(rayAt(ev.at.x, ev.at.y).clone())
          } else if (s.mode === 'tray' && s.start) {
            const now = surfaceAt(ev.at.x, ev.at.y)
            if (now) g.position.copy(s.pos).add(now.sub(s.start).setY(0))
          }
          return
        }
        if (ev.type === 'transform' && !apiRef.current?.dragging()) {
          const k = applyPinch(s.scale, ev.scale)
          trayScaleRef.current?.scale.set(k, 1, k)
          // Screen y points down, so a clockwise twist turns the tray clockwise from above.
          g.rotation.y = s.rot - ev.twist
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads the latest state through refs
    [],
  )
  // A session that ends with a finger down never sends its pointerup: forget the touch
  // so the next session's first finger is not taken for a second one (B-110).
  useEffect(() => () => tracker.cancel(), [session, tracker])
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const g = ref.current
    if (!tracker.active && g) {
      const hit = placedRef.current && latest.current.direct ? hitAt(e.clientX, e.clientY) : null
      gesture.current = {
        mode: hit?.kind === 'bottle' ? 'bottle' : 'tray',
        bottle: hit?.kind === 'bottle' ? hit.id : undefined,
        start: surfaceAt(e.clientX, e.clientY),
        pos: g.position.clone(),
        scale: trayScaleRef.current?.scale.x ?? 1,
        rot: g.rotation.y,
      }
    }
    tracker.down(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  // A second finger re-bases the pinch on the tray's current size and turn.
  const onDownMulti = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (tracker.count === 1 && ref.current) {
      gesture.current.scale = trayScaleRef.current?.scale.x ?? 1
      gesture.current.rot = ref.current.rotation.y
    }
    onDown(e)
  }

  const placing = !!session && !placed
  return (
    <>
      <group ref={ref} visible={!session || placed || surface}>
        {children(!placing)}
      </group>
      {session && (
        <XRDomOverlay
          ref={setOverlayEl}
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        >
          <div
            data-testid="ar-gesture-layer"
            className="absolute inset-0"
            style={{ pointerEvents: 'auto', touchAction: 'none' }}
            onPointerDown={onDownMulti}
            onPointerMove={(e) => tracker.move(e.pointerId, { x: e.clientX, y: e.clientY })}
            onPointerUp={(e) => tracker.up(e.pointerId, { x: e.clientX, y: e.clientY })}
            onPointerCancel={() => tracker.cancel()}
          />
          <ArPanel
            placing={placing}
            surface={surface}
            direct={direct}
            controls={controls}
            onPlace={() => setPlaced(true)}
            // Move tray: hit-testing follows the surface again; the next tap places it.
            onMoveTray={() => setPlaced(false)}
            onResetTray={() => {
              trayScaleRef.current?.scale.set(1, 1, 1)
              ref.current?.rotation.set(0, 0, 0)
            }}
            onExit={() => void session.end().catch(() => undefined)}
          />
        </XRDomOverlay>
      )}
    </>
  )
}

interface OverlayTransform {
  x: number
  y: number
  scale: number
  rot: number
}
const OVERLAY_HOME: OverlayTransform = { x: 0, y: 0, scale: 1, rot: 0 }

/**
 * The 3D bench. In Direct mode, drag a bottle over a cup and tilt it to pour (or tap a
 * bottle, then a cup); orbiting pauses while a bottle is held. Over the camera feed the
 * same touches move, resize and turn the setup instead of orbiting.
 */
export function VirtualBench({
  vessels,
  sources,
  onPour,
  onKnock,
  onStandUp,
  event,
  stepId,
  cameraOverlay,
  onCameraOverlayChange,
  cameraAvailable = true,
  mat: matInfo,
  pour: shared,
  onFailure,
  interaction = 'touch',
  physics = 'simple',
  detail,
  probe = null,
  onProbe,
  shared: sharedLab,
  staged = false,
  stageTools,
  stageFeedback,
  stageHasProblems,
  labels,
}: BenchProps & {
  shared?: SharedBench
  /** In the full-screen camera stage (P8-284): the picture fills it, controls sit in a sheet. */
  staged?: boolean
  /** The bench's tool button, shown in the stage's sheet while staged (board F8). */
  stageTools?: ReactNode
  /** Physics engine (P8-55): 'rapier3d' for Realistic, else Quirky. */
  physics?: BenchBackend
  /** Model detail from the device check (P8-56); the graphics settings' own otherwise. */
  detail?: Detail
  /** Time this detail level for the device check (P8-58), then report it. */
  probe?: Detail | null
  onProbe?: (detail: Detail, fps: number) => void
  /** Touch & mouse (and Hand): tap and drag in the scene. Buttons only: the DOM controls. View only: nothing pours. */
  interaction?: ArInteraction
  /** 3D stopped working (WebGL context lost, renderer could not start): show 2D (P8-16). */
  onFailure?: () => void
  /** Pour state from the bench host, shared with the 2D bench. */
  pour?: BenchPour
  cameraOverlay: boolean
  onCameraOverlayChange: (active: boolean) => void
  /** False while the lesson's own camera is running: a second rear stream fails on many phones. */
  cameraAvailable?: boolean
}) {
  const { t } = useTranslation()
  // VITE_FEATURE_WEBXR=false hides AR even on capable phones.
  const webxrAR = useCapabilities((s) => s.webxrAR) && flags.webxr
  const onFailureRef = useRef(onFailure)
  const live = useRef(true)
  useEffect(() => {
    onFailureRef.current = onFailure
  })
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  const resolved = useGraphicsQuality()
  // The device check may hold Auto detail lower than the preset's (P8-58). Physical glass
  // belongs to High-poly only.
  const quality = useMemo(() => {
    if (!detail || detail === resolved.detail) return resolved
    return {
      ...resolved,
      detail,
      segments: DETAIL_SEGMENTS[detail],
      glass: detail === 'high' ? resolved.glass : ('standard' as const),
    }
  }, [resolved, detail])
  const declineBench = usePerfCap((s) => s.declineBench)
  const graphicsPreset = useSettings((s) => s.graphics.preset)
  const physicsStyle = useSettings((s) => s.graphics.physics)
  const update = useSettings((s) => s.update)
  // An immersive session draws every frame of the camera feed itself.
  const inXR = useSyncExternalStore(subscribeXR, xrActive, () => false)
  const own = useBenchPour({ vessels, sources, onPour, onKnock, onStandUp, stepId, t })
  const note = useBenchNote((s) => s.note)

  const bench = shared ?? own
  // What each mode may do comes from one table (P8-175); Hand keeps touch working.
  const direct = intentAllowed(interaction, 'carry')
  const [arError, setArError] = useState(false)
  // The part picked from the Parts buttons (P8-292); a new step starts with none.
  const [picked, setPicked] = useState<{ step: string; id: string | null }>({
    step: stepId,
    id: null,
  })
  const pickedId = picked.step === stepId ? picked.id : null
  const showLabels = flags.fullscreenCamera && !!labels && !sharedLab
  const chosen = bench.source ? sources.find((s) => s.id === bench.source) : undefined
  const cardOf = (id: string | null | undefined) => labels?.cards.find((c) => c.id === id)
  const guide =
    showLabels && chosen && !chosen.from && bench.canPour && cardOf(chosen.id)?.active !== false
      ? { from: chosen.id, to: chosen.into?.length === 1 ? chosen.into[0] : null }
      : null
  const [overlay, setOverlay] = useState<OverlayTransform>(OVERLAY_HOME)
  const overlayNow = useRef(overlay)
  useEffect(() => {
    overlayNow.current = overlay
  }, [overlay])
  const [dragging, setDragging] = useState(false)
  /** The held source's tilt for the gauge (null: nothing held). */
  const [tilt, setTilt] = useState<number | null>(null)
  const measuring = inXR || dragging || quality.frameloop === 'always'
  const apiRef = useRef<BottleDragApi | null>(null)
  const trayRef = useRef<Group | null>(null)
  const trayScaleRef = useRef<Group | null>(null)
  const [estimated, setEstimated] = useState(false)
  const dark = useIsDark()
  const layout = useMemo(() => layoutBench(vessels, sources), [vessels, sources])
  const [free, setFree] = useState<FreeArea>({ aspect: 1.6, share: 1, width: 560, dx: 0, dy: 0 })
  const boxWidth = free.width
  useEffect(() => {
    const el = boxRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => setFree((old) => sameArea(old, freeArea(el)))
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    // Opening or closing the stage's controls changes the room the tray has.
    const sheet = el.closest('.camera-stage')?.querySelector('[data-testid="stage-sheet"]')
    if (sheet) ro.observe(sheet)
    // The stage sets its control heights a frame after it opens.
    const frame = requestAnimationFrame(() => requestAnimationFrame(measure))
    return () => {
      ro.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [staged])
  const view = useMemo(() => fitView(layout, free.aspect, free.share), [layout, free])
  const grabbedPointer = useRef<number | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const {
    videoRef: cameraVideoRef,
    status: cameraStatus,
    start: startCamera,
    stop: stopCamera,
  } = useCamera()
  // Over the camera, but no picture: the bench keeps its own backdrop and says why, rather
  // than an empty frame with a mat hint the camera can never act on.
  const cameraOn = cameraStatus === 'on'
  const cameraBlocked =
    cameraStatus === 'denied' || cameraStatus === 'unsupported' || cameraStatus === 'error'
  // Marker-anchored AR (P5-04): over the camera feed, the tray sits on the printed
  // reference mat when its markers are in view; "Place by hand" turns this off.
  const [useMat, setUseMat] = useState(true)
  const tracking = cameraOverlay && useMat && !inXR
  const mat = useMatTracking(
    tracking && cameraStatus === 'on' ? cameraVideoRef.current : null,
    tracking && cameraStatus === 'on',
  )
  const [showTrackingNotice, setShowTrackingNotice] = useState(true)
  useEffect(() => {
    setShowTrackingNotice(true)
    if (mat.status !== 'tracking') return
    const id = window.setTimeout(() => setShowTrackingNotice(false), 4000)
    return () => window.clearTimeout(id)
  }, [mat.status])
  const [searchedLong, setSearchedLong] = useState(false)
  const searching = cameraOverlay && useMat && mat.status === 'searching'
  useEffect(() => {
    if (!searching) return
    const id = window.setTimeout(() => setSearchedLong(true), 10_000)
    return () => {
      window.clearTimeout(id)
      setSearchedLong(false)
    }
  }, [searching])
  // The last pose is kept while the mat is briefly out of view ("lost"), never from an
  // earlier tracking run (B-124).
  const anchored =
    tracking &&
    mat.matrix !== null &&
    (sharedLab ? mat.status === 'tracking' : mat.status !== 'searching')
  // Hand mode over the camera (P8-295 to P8-299): only with the Hand flag, in the overlay,
  // never in WebXR (an immersive session gives the page no camera frames) or a shared room.
  const handInCamera =
    !!HandCamera &&
    interaction === 'hand' &&
    cameraOverlay &&
    cameraStatus === 'on' &&
    !inXR &&
    !sharedLab
  // What the bench stands on (P8-170). The Shared AR room keeps today's mat rules.
  const benchTray = useSettings((s) => s.benchTray)
  const surface = resolveSurface({
    tray: sharedLab ? 'auto' : benchTray,
    anchored: !!anchored,
    inXR,
    cameraOverlay,
  })
  // No tray on the real table: real size, not fitted to the mat (Task 2).
  const realSizeOn = !sharedLab && realSize(benchTray, surface)
  const reportTracking = sharedLab?.onTracking
  useEffect(() => {
    reportTracking?.(!!anchored)
  }, [anchored, reportTracking])
  useEffect(
    () => () => {
      reportTracking?.(false)
    },
    [reportTracking],
  )
  // On the mat the bench is drawn smaller to fit the paper (Job A); the scale is the
  // lesson-wide one, so it stays the same from step to step.
  const fitToMat = useSettings((s) => s.graphics.fitToMat)
  const matScale = useMemo(() => {
    if (!fitToMat && !sharedLab) return 1
    const all = layoutBench(vessels, matInfo?.sources ?? sources)
    return fitBenchToMat(all, matInfo?.guide).scale
  }, [fitToMat, vessels, sources, matInfo, sharedLab])
  const matLayout = useMemo(() => {
    const base =
      fitToMat || sharedLab ? fitBenchToMat(layout, matInfo?.guide, matScale).layout : layout
    if (!sharedLab) return base
    return {
      ...base,
      items: base.items.map((item) =>
        item.id === 'cupA'
          ? { ...item, x: sharedLab.x / matScale, z: sharedLab.z / matScale }
          : item,
      ),
    }
  }, [fitToMat, layout, matInfo, matScale, sharedLab])
  useEffect(() => {
    if (cameraOverlay) void startCamera()
    else stopCamera()
  }, [cameraOverlay, startCamera, stopCamera])
  useEffect(
    () => () => {
      const session = xrStore.getState().session
      if (session) void session.end().catch(() => undefined)
    },
    [],
  )

  // Camera overlay gestures (Direct): one finger moves the setup, two fingers resize and
  // turn it. A finger that grabbed a bottle is left to the bottle.
  const overlayBase = useRef(OVERLAY_HOME)
  const overlayDown = useRef(new Map<number, { x: number; y: number }>())
  const overlayTracker = useMemo(
    () =>
      new GestureTracker((ev) => {
        const h = boxRef.current?.clientHeight || 300
        const k = 0.9 / h // screen px to scene units, roughly, at the default zoom
        const b = overlayBase.current
        if (ev.type === 'pan')
          setOverlay((o) => ({
            ...o,
            x: clamp(b.x + ev.dx * k, -0.3, 0.3),
            y: clamp(b.y - ev.dy * k, -0.3, 0.3),
          }))
        else if (ev.type === 'transform')
          setOverlay({
            x: clamp(b.x + ev.dx * k, -0.3, 0.3),
            y: clamp(b.y - ev.dy * k, -0.3, 0.3),
            scale: applyPinch(b.scale, ev.scale),
            rot: b.rot - ev.twist,
          })
      }),
    [],
  )
  const overlayGestures = cameraOverlay && direct && !inXR && !anchored && !sharedLab
  const gestureProps = overlayGestures
    ? {
        onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
          if (e.pointerId === grabbedPointer.current) return
          // The first and second finger start from where the setup is now; a third
          // finger keeps the running pinch (B-112).
          if (overlayTracker.count <= 1) overlayBase.current = overlayNow.current
          // Capture only once the finger moves (below): capturing now would send the
          // pointerup to this box instead of the canvas, and a tap on a cup would never
          // reach the scene (B-121).
          overlayDown.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          overlayTracker.down(e.pointerId, { x: e.clientX, y: e.clientY })
        },
        onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
          const at = overlayDown.current.get(e.pointerId)
          if (at && !isTap(e.clientX - at.x, e.clientY - at.y)) {
            overlayDown.current.delete(e.pointerId)
            e.currentTarget.setPointerCapture?.(e.pointerId)
          }
          overlayTracker.move(e.pointerId, { x: e.clientX, y: e.clientY })
        },
        onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => {
          overlayDown.current.delete(e.pointerId)
          overlayTracker.up(e.pointerId, { x: e.clientX, y: e.clientY })
        },
        onPointerCancel: () => {
          overlayDown.current.clear()
          overlayTracker.cancel()
        },
      }
    : {}

  // The setup's own size over the camera (a pinch), and the tray's width on screen.
  const placedScale = cameraOverlay && !anchored && !sharedLab ? overlay.scale : 1
  const trayPx = boxWidth * 0.78 * placedScale

  const scene = (placedOrNotAR: boolean) => (
    <>
      <StudioLights envResolution={quality.tier === 'low' ? 128 : 256} estimated={estimated} />
      {(!cameraOverlay || !cameraOn) && !inXR && <Backdrop dark={dark} />}
      {inXR && <ArLightEstimation onActive={setEstimated} />}
      <AnchorToMat mat={anchored || (sharedLab && mat.matrix) ? mat : null} box={boxRef} />
      <group name="bench-tray-anchor">
        <group
          ref={trayRef}
          name="liquid-gravity-frame"
          position={
            sharedLab
              ? [sharedLab.placement.x * MM, 0, sharedLab.placement.z * MM]
              : cameraOverlay && !anchored
                ? [overlay.x, overlay.y, 0]
                : [0, 0, 0]
          }
          rotation={[
            0,
            sharedLab ? sharedLab.placement.yaw : cameraOverlay && !anchored ? overlay.rot : 0,
            0,
          ]}
          scale={
            sharedLab
              ? matScale * sharedLab.placement.scale
              : cameraOverlay && !anchored
                ? overlay.scale
                : anchored && !realSizeOn
                  ? matScale
                  : 1
          }
        >
          <BenchScene
            physics={sharedLab ? 'simple' : physics}
            stepId={stepId}
            vessels={vessels}
            sources={sources}
            layout={anchored && !realSizeOn ? matLayout : layout}
            // On the mat the paper is the tray; No tray stands on the real table (P8-171).
            surface={surface}
            // Real glass needs the in-scene backdrop behind it (not the camera feed).
            seeThrough={!cameraOverlay && !inXR}
            // Labels keep about 11 px text whatever the size: their height in metres follows
            // how wide the tray is on screen (it fills about 78% of the free width, times
            // the pinch over the camera).
            labelHeight={
              Math.min(
                0.06,
                Math.max(0.012, (34 * layout.tray.width * MM) / Math.max(240, boxWidth * 0.78)),
              ) / placedScale
            }
            // About 100 px a cup is needed for "purple, 45 ml"; less, and the cups say their
            // names only (what is in each is listed under the bench too).
            shortLabels={trayPx / Math.max(1, vessels.length) < 100}
            event={event ?? null}
            dark={dark}
            trayScaleRef={trayScaleRef}
            bench={bench}
            // In AR, the overlay's gesture layer handles every touch (see Placement).
            interactive={!sharedLab && placedOrNotAR && direct && !inXR}
            // Buttons only still lets a tap choose a source, as in 2D (B-126).
            canChoose={!sharedLab && placedOrNotAR && intentAllowed(interaction, 'select') && !inXR}
            dragEnabled={!sharedLab && direct && bench.canPour}
            onDragChange={setDragging}
            onTiltChange={setTilt}
            grabbedPointer={grabbedPointer}
            apiRef={apiRef}
            trayRef={trayRef}
          />
          {sharedLab && anchored && <SharedMovePlane shared={sharedLab} matScale={matScale} />}
        </group>
      </group>
    </>
  )

  const arControls = (
    <>
      <InteractionPicker />
      <BenchControls
        vessels={vessels}
        sources={sources}
        pour={bench}
        variant="overlay"
        showSummary={false}
        showPour={intentAllowed(interaction, 'pour')}
      />
    </>
  )

  // What the camera overlay is doing, said in the picture on a dark scrim so it reads over
  // any camera image (bench-ux-research D6, WCAG 1.4.3).
  const matMessage =
    t(
      sharedLab && !anchored
        ? 'sharedAr.align'
        : !useMat
          ? 'player.matOff'
          : mat.status === 'tracking'
            ? matScale < 1
              ? 'player.matAnchored'
              : 'player.matAnchoredReal'
            : mat.status === 'lost'
              ? 'player.matLost'
              : mat.status === 'unavailable'
                ? 'player.matUnavailable'
                : 'player.matSearching',
    ) +
    (useMat && mat.status === 'tracking' && matScale < 1
      ? ` ${t('player.matScaled', { pct: Math.round(matScale * 100) })}`
      : '')
  // Lost, or not found for 10 s: coach the group and offer the way out (D7).
  const coach =
    cameraOverlay &&
    cameraOn &&
    useMat &&
    !sharedLab &&
    (mat.status === 'lost' || (mat.status === 'searching' && searchedLong))

  const picture = (
    <div
      ref={boxRef}
      className={cn(
        'relative overflow-hidden bench-backdrop',
        staged
          ? 'h-full'
          : cn('rounded-2xl', cameraOverlay ? 'h-[min(55vh,420px)]' : 'h-64 phone-land:h-48'),
      )}
      style={overlayGestures || sharedLab ? { touchAction: 'none' } : undefined}
      data-testid="bench-3d"
      {...gestureProps}
    >
      {cameraOverlay && (
        <video
          ref={cameraVideoRef}
          className={cn('absolute inset-0 h-full w-full object-cover', !cameraOn && 'invisible')}
          playsInline
          muted
          aria-label={t('player.camera')}
        />
      )}
      <Canvas
        // gl options apply when the renderer is created: a new key re-creates it.
        key={quality.antialias ? 'aa' : 'no-aa'}
        style={{
          position: 'relative',
          opacity: sharedLab && !anchored ? 0 : 1,
          transition: 'opacity 200ms',
        }}
        camera={{ position: view.position, fov: FOV, near: 0.01, far: 20 }}
        dpr={quality.dpr}
        gl={{ antialias: quality.antialias, powerPreference: 'default' }}
        frameloop={inXR ? 'always' : quality.frameloop}
        fallback={<span className="sr-only">{t('player.bench3dFailed')}</span>}
        onCreated={({ gl }) => {
          // A GPU reset or memory pressure can drop the context at any time (P8-16);
          // the loss R3F forces on unmount is not a failure (B-105).
          watchContextLoss(
            gl.domElement,
            () => live.current,
            () => onFailureRef.current?.(),
          )
        }}
      >
        <RedrawOnResize />
        <ViewOffset dx={anchored ? 0 : free.dx} dy={anchored ? 0 : free.dy} />
        <ResetViewOn
          when={`${cameraOverlay}-${anchored}-${view.key}`}
          position={view.position}
          target={view.target}
        />
        <ToneMapping />
        <QualityContext.Provider value={quality}>
          <XR store={xrStore}>
            {webxrAR && !sharedLab ? (
              <Placement
                controls={arControls}
                direct={direct}
                bench={bench}
                apiRef={apiRef}
                trayRef={trayRef}
                trayScaleRef={trayScaleRef}
              >
                {scene}
              </Placement>
            ) : (
              scene(true)
            )}
          </XR>
        </QualityContext.Provider>
        {/* Auto steps down a tier while the frame rate stays under ~30 (never up). It
              only measures while frames are continuous (AR, a held bottle): with
              on-demand rendering an idle gap reads as a near-zero frame rate (B-106). */}
        {((graphicsPreset === 'auto' && quality.tier !== 'low') ||
          (physicsStyle === 'auto' && physics !== 'simple')) &&
          measuring && (
            <PerformanceMonitor
              bounds={() => [30, 60]}
              flipflops={2}
              // One step at a time: High-poly → Mid-poly → Low-poly, then Realistic →
              // Quirky (P8-58). Never up mid-lesson.
              onDecline={() =>
                declineBench({
                  tier: quality.tier,
                  autoPreset: graphicsPreset === 'auto',
                  autoPhysics: physicsStyle === 'auto',
                })
              }
            />
          )}
        {probe && onProbe && <FpsProbe key={probe} detail={probe} onDone={onProbe} />}
        {/* Orbiting pauses while a bottle is held, and over the camera feed touches move
              the setup instead. Every mode may look around (P8-176): one finger or the left
              or right mouse button turns the view, a pinch or the wheel zooms. Right-drag
              turns too, so a mouse can turn the view from on top of a bottle. */}
        <OrbitControls
          makeDefault
          mouseButtons={{ LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE }}
          enabled={!dragging && !overlayGestures && !anchored}
          target={view.target}
          enablePan={false}
          minDistance={view.distance * 0.45}
          maxDistance={view.distance * 1.6}
          maxPolarAngle={Math.PI * 0.47}
        />
      </Canvas>
      {showLabels && !inXR && (
        <LabelLayer
          cards={labels!.cards}
          // A part picked from the Parts buttons stays labelled; the cup poured into last
          // only while something is still to go into it.
          selected={pickedId ?? (cardOf(bench.lastCup)?.active ? bench.lastCup : null)}
          guide={guide}
        />
      )}
      {tilt !== null && !inXR && (
        <TiltGauge
          tilt={tilt}
          below={handInCamera ? 'hand' : cameraOverlay}
          onPutDown={() => apiRef.current?.cancel()}
        />
      )}
      {/* Hand mode reaches into the picture only on the mat: overlay, mat and Hand all on (P8-299).
          It sits under the mat status line, not at the bottom, where the camera stage's sheet is. */}
      {handInCamera && (
        <div className="absolute inset-x-2 top-[calc(var(--stage-top,0px)+3rem)] z-20">
          {anchored && cameraVideoRef.current && HandCamera ? (
            <Suspense fallback={null}>
              <HandCamera video={cameraVideoRef.current} stage={() => boxRef.current} />
            </Suspense>
          ) : (
            <p
              role="status"
              data-testid="hand-needs-mat"
              className="rounded-xl bg-black/70 px-3 py-1.5 text-center text-sm font-semibold text-white max-sm:in-[.camera-stage]:max-w-[17rem] max-sm:in-[.camera-stage]:text-xs"
            >
              {t('hand.needsMat')}
            </p>
          )}
        </div>
      )}
      {cameraOverlay && cameraOn && (
        <p
          role="status"
          data-testid="mat-status"
          className={cn(
            'pointer-events-none absolute inset-x-2 top-[calc(var(--stage-top,0px)+0.5rem)] z-10 mx-auto w-fit in-[.camera-stage]:inset-x-14 phone-land:in-[.camera-stage]:right-[21rem] phone-land:in-[.camera-stage]:left-16 rounded-xl bg-black/70 px-3 py-1.5 text-center text-sm font-semibold text-white max-sm:in-[.camera-stage]:max-w-[17rem] max-sm:in-[.camera-stage]:text-xs',
            staged && mat.status === 'tracking' && !showTrackingNotice && 'sr-only',
            coach && 'sr-only',
          )}
        >
          {matMessage}
        </p>
      )}
      {cameraOverlay && cameraBlocked && (
        <div className="absolute inset-0 z-20 grid place-items-center p-4 pt-[calc(var(--stage-top,0px)+1rem)] pb-[calc(var(--stage-bar,0px)+1rem)]">
          <div
            data-testid="bench-camera-off"
            onPointerDown={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border-2 border-white bg-[#141424]/90 pb-4 backdrop-blur-sm"
          >
            <CameraStatusCard
              status={cameraStatus as 'denied' | 'unsupported' | 'error'}
              onStart={() => void startCamera()}
              className="aspect-auto"
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => onCameraOverlayChange(false)}
                className="inline-flex min-h-12 items-center rounded-2xl px-3 text-sm font-semibold text-white underline"
              >
                {t('player.cameraOverlayStop')}
              </button>
            </div>
          </div>
        </div>
      )}
      {coach && (
        <div
          data-testid="mat-coach"
          // Its button must not also start a drag on the overlay underneath.
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            'absolute inset-x-3 z-10 space-y-2 rounded-2xl bg-black/80 p-3 text-sm text-white',
            // In the camera stage the sheet is at the bottom, so the coach sits under the top controls.
            staged
              ? cn(
                  'z-30 mx-auto max-w-[400px]',
                  handInCamera
                    ? 'top-[calc(var(--stage-top,0px)+7rem)]'
                    : 'top-[calc(var(--stage-top,0px)+3rem)]',
                )
              : 'bottom-3',
          )}
        >
          <p className="font-semibold">{t('player.matCoach')}</p>
          <Button variant="secondary" size="sm" onClick={() => setUseMat(false)}>
            {t('player.matCoachByHand')}
          </Button>
        </div>
      )}
    </div>
  )
  const controls = (
    <>
      {staged && stageTools}
      {showLabels && (
        <PartsBar
          cards={labels!.cards}
          picked={pickedId}
          onPick={(id) => setPicked({ step: stepId, id })}
          readAloud={labels!.readAloud}
        />
      )}
      {quality.suggest2d && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          {t('player.lowGraphicsHint')}
          <Button
            variant="outline"
            size="sm"
            className="min-h-11"
            onClick={() => update({ benchView: '2d' })}
          >
            {t('player.use2d')}
          </Button>
        </p>
      )}
      {!sharedLab && !(staged && stageHasProblems) && (note || (direct && bench.canPour)) && (
        <p
          data-testid="bench-hint"
          className={note ? 'text-sm font-semibold text-warn' : 'text-sm text-ink-soft'}
        >
          {note ?? t('player.benchDragHint')}
        </p>
      )}
      {!sharedLab && (
        <BenchControls
          vessels={vessels}
          sources={sources}
          pour={bench}
          showPour={intentAllowed(interaction, 'pour')}
        />
      )}
      {!sharedLab && webxrAR && (
        <Button
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={() => {
            setArError(false)
            stopCamera()
            onCameraOverlayChange(false)
            // AR that will not start falls back to the live camera overlay (ar.e2e.ts).
            void withLightEstimation(() => xrStore.enterAR()).catch(() => {
              setArError(true)
              if (cameraAvailable) onCameraOverlayChange(true)
            })
          }}
        >
          {t('player.placeAr')}
        </Button>
      )}
      {arError && (
        <p role="alert" className="text-sm text-danger">
          {t('player.arError')}
        </p>
      )}
      {cameraOverlay && !sharedLab && (
        <div className="flex flex-wrap items-center gap-2">
          {!sharedLab && (
            <Button
              variant="outline"
              size="sm"
              className="min-h-11"
              aria-pressed={useMat}
              onClick={() => setUseMat((v) => !v)}
            >
              {t(useMat ? 'player.matPlaceByHand' : 'player.matUse')}
            </Button>
          )}
        </div>
      )}
      {cameraOverlay && !anchored && !sharedLab && (
        <p className="text-sm text-ink-soft">
          {t(direct ? 'player.cameraOverlayHintDirect' : 'player.cameraOverlayHint')}
        </p>
      )}
      {cameraOverlay && !anchored && !sharedLab && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('player.overlayAdjust')}>
          {(
            [
              [
                'overlayLeft',
                '←',
                (o: OverlayTransform) => ({ ...o, x: clamp(o.x - 0.03, -0.3, 0.3) }),
              ],
              [
                'overlayRight',
                '→',
                (o: OverlayTransform) => ({ ...o, x: clamp(o.x + 0.03, -0.3, 0.3) }),
              ],
              [
                'overlayUp',
                '↑',
                (o: OverlayTransform) => ({ ...o, y: clamp(o.y + 0.03, -0.3, 0.3) }),
              ],
              [
                'overlayDown',
                '↓',
                (o: OverlayTransform) => ({ ...o, y: clamp(o.y - 0.03, -0.3, 0.3) }),
              ],
              [
                'overlaySmaller',
                '−',
                (o: OverlayTransform) => ({ ...o, scale: applyPinch(o.scale, 1 / 1.1) }),
              ],
              [
                'overlayLarger',
                '+',
                (o: OverlayTransform) => ({ ...o, scale: applyPinch(o.scale, 1.1) }),
              ],
            ] as const
          ).map(([key, glyph, next]) => (
            <Button
              key={key}
              variant="outline"
              size="sm"
              className="min-h-11 min-w-11"
              aria-label={t(`player.${key}`)}
              onClick={() => setOverlay(next)}
            >
              {glyph}
            </Button>
          ))}
        </div>
      )}
      {cameraOverlay && cameraStatus === 'starting' && (
        <p role="status" className="text-sm text-ink-soft">
          {t('player.cameraStarting')}
        </p>
      )}
    </>
  )

  // With the full-screen camera flag (P8-284) the controls sit in a sheet over the picture
  // while staged; the wrapper is always there in that build so nothing re-mounts.
  return flags.fullscreenCamera ? (
    <div className={staged ? 'relative h-full' : 'space-y-2'}>
      {picture}
      <StageSheet
        active={staged}
        defaultOpen={false}
        notice={staged && !!stageHasProblems}
        // A blocked camera has its own card over the picture (bench-camera-off), not the sheet.
        attention={!!arError}
      >
        {staged && stageFeedback}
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

/** A transparent mat-relative target sends positions only, never camera pixels. */
function SharedMovePlane({ shared, matScale }: { shared: SharedBench; matScale: number }) {
  const drag = useRef<{ epoch: number; last: number } | null>(null)
  const point = (event: ThreeEvent<PointerEvent>) => {
    const p = event.object.worldToLocal(event.point.clone())
    return { x: clamp((p.x / MM) * matScale, -125, 125), z: clamp((-p.y / MM) * matScale, -80, 80) }
  }
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.002, 0]}
      onPointerDown={(event) => {
        if (!shared.canMove) return
        event.stopPropagation()
        drag.current = { epoch: shared.epoch, last: 0 }
        ;(event.target as Element).setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        if (!drag.current || !shared.canMove || drag.current.epoch !== shared.epoch) return
        if (performance.now() - drag.current.last < 100) return
        drag.current.last = performance.now()
        const p = point(event)
        shared.onMove(p.x, p.z, drag.current.epoch)
      }}
      onPointerUp={(event) => {
        const current = drag.current
        drag.current = null
        if (!current || !shared.canMove || current.epoch !== shared.epoch) return
        const p = point(event)
        shared.onMove(p.x, p.z, current.epoch)
      }}
      onPointerCancel={() => {
        drag.current = null
      }}
    >
      <planeGeometry args={[0.297 / matScale, 0.21 / matScale]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  )
}

/**
 * Puts the tray on the printed mat (P5-04): the 3D camera becomes the phone's camera
 * (at the origin, looking ahead, with its field of view across the cropped video on
 * screen) and the tray's parent takes the mat's pose. Without a mat, both are left to
 * the plain view.
 */
function AnchorToMat({
  mat,
  box,
}: {
  mat: MatTrack | null
  box: { current: HTMLDivElement | null }
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const scene = useThree((s) => s.scene)
  const invalidate = useThree((s) => s.invalidate)
  const fovWas = useRef(camera.fov)
  useEffect(() => {
    const tray = scene.getObjectByName('bench-tray-anchor')
    if (!tray) return
    if (!mat?.matrix) {
      tray.matrixAutoUpdate = true
      tray.position.set(0, 0, 0)
      tray.quaternion.identity()
      tray.scale.setScalar(1)
      if (camera.fov !== fovWas.current) {
        camera.fov = fovWas.current
        camera.updateProjectionMatrix()
      }
      invalidate()
      return
    }
    tray.matrixAutoUpdate = false
    tray.matrix.copy(mat.matrix)
    tray.matrixWorldNeedsUpdate = true
    camera.position.set(0, 0, 0)
    camera.quaternion.identity()
    // The video is cropped to cover the box: the field of view across the box follows
    // from the camera's focal length and that crop.
    const bw = box.current?.clientWidth || 1
    const bh = box.current?.clientHeight || 1
    const { width: vw, height: vh } = mat.video
    const f = vh / 2 / Math.tan((mat.vfovDeg * Math.PI) / 360)
    const k = Math.max(bw / (vw || bw), bh / (vh || bh))
    camera.fov = (2 * Math.atan(bh / (2 * f * k)) * 180) / Math.PI
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    invalidate()
  }, [mat, camera, scene, box, invalidate])
  return null
}

/**
 * The device check's render timing (P8-58): draws 30 frames back to back at the level
 * being tried (after 3 to warm up) and reports the average frame rate.
 */
function FpsProbe({
  detail,
  onDone,
}: {
  detail: Detail
  onDone: (detail: Detail, fps: number) => void
}) {
  const run = useRef({ n: 0, t0: 0, done: false })
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => invalidate(), [invalidate])
  useFrame((st) => {
    const r = run.current
    if (r.done) return
    r.n++
    if (r.n === 3) r.t0 = performance.now()
    if (r.n === 33) {
      r.done = true
      onDone(detail, 30000 / Math.max(1, performance.now() - r.t0))
      return
    }
    st.invalidate()
  })
  return null
}
