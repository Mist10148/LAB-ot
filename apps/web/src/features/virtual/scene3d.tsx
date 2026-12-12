/**
 * The 3D bench's scene (P5, P8-19, P8-23, P8-31 to P8-36): catalog items at real size on
 * a lab tray, laid out like the 2D bench, a held source that tips to pour through the
 * shared `PourDrag` (the same logic the 2D bench uses), and the engine's effects.
 * Lazy-loaded with the rest of three.js. Spec: docs/BENCH-ART.md
 */
import {
  createContext,
  useContext,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type Ref,
} from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { easing } from 'maath'
import {
  Color,
  DoubleSide,
  Matrix4,
  Plane,
  Quaternion,
  Ray,
  Raycaster,
  Vector2,
  Vector3,
  type Group,
  type Object3D,
  type Mesh,
  type MeshBasicMaterial,
} from 'three'
import { flags } from '@/lib/flags'
import { useLabelAnchors, type Point } from '@/features/ar-labels/anchors'
import type { BenchBackend, Quality } from '@/lib/graphics'
import { isTap as isTapPx, TAP_SLOP_PX } from '@/lib/gestures'
import { CATALOG, itemHeight, type ItemId } from '@/features/bench/catalog'
import { ORDER } from './three/materials3d'
import { pivotOf, spillRadius } from '@/features/bench/restPose'
import { carrySourceOf } from './carry'
import { blotchShape } from './puddleShape'
import { clothDrip, clothSag, streamEndY } from './cloth'
import {
  DEG_PER_PX,
  heldMiddleY,
  PourDrag,
  pourZone,
  TILT_STEP_DEG,
  TiltGesture,
  type HeldPose,
  type Target,
} from '@/features/bench/interaction'
import {
  BENCH_TILT_EVENT,
  HAND_PICK_EVENT,
  HAND_SCENE_EVENT,
  scenePointerCapture,
  type BenchTiltDetail,
  type HandPickDetail,
} from '@/features/bench/input/pointerBridge'
import { driveHandScene } from '@/features/bench/input/handSceneControl'
import type { BenchIntent } from '@/features/bench/input/intents'
import type { BenchLayout } from '@/features/bench/layout'
import { liquidTable, type LiquidState } from '@/features/bench/liquids'
import { levelForVolume, mouthRadius, rimY } from '@/features/bench/profile'
import { isMoving, poseAt, type MotionState } from '@/features/bench/motion'
import type { BodyPose } from '@/features/bench/physics/types'
import { benchBodies, useBenchPhysics } from './bench-physics'
import { Label3D, labelText } from './Label3D'
import {
  fallsIn,
  sourceVolume,
  streamLook,
  usePoured,
  usePuddles,
  useSpills,
  vesselSpot,
  type BenchEvent,
  type BenchPour,
  type BenchSource,
  type BenchVessel,
  type TrayPuddle,
  usePourSound,
  sedimentDrawMl,
  withAmount,
} from './bench-shared'
import { playSfx } from '@/lib/sfx'
import {
  Balloon3D,
  Bubbles,
  eventPhase,
  PourStream,
  Precipitate,
  Stir3D,
  useEventClock,
  Vapor3D,
} from './three/effects3d'
import { MM } from './three/geometry'
import {
  ItemShell,
  Liquid3D,
  liquidRadiusAt,
  useBenchModelsLoaded,
  type ItemLook,
} from './three/items3d'
import { BakedShadow, TableTop, Tray, TrayShadows, WorkArea } from './three/stage3d'
import {
  byHand,
  POUR_FLOW_MS,
  POUR_LIFT_MS,
  POUR_RETURN_MS,
  pourPoseWeight,
  transferProgress,
} from './three/pourTiming'
import type { BenchSurface } from '@/features/bench/surface'

/** Quality for the scene's meshes (segments, glass, labels, animations). */
export const QualityContext = createContext<Quality | null>(null)
const useQuality = () => useContext(QualityContext)!

/**
 * The turn that tips a bottle `tiltDeg` towards the tray direction (ax, az). The axis is
 * up × direction, so a positive angle swings the bottle's mouth towards the target
 * (B-108: the sign was reversed and the mouth swung away from the cup).
 */
export function tiltQuaternion(ax: number, az: number, tiltDeg: number, out = new Quaternion()) {
  const len = Math.hypot(ax, az)
  if (len < 1e-9 || !tiltDeg) return out.identity()
  return out.setFromAxisAngle(new Vector3(az / len, 0, -ax / len), (tiltDeg * Math.PI) / 180)
}

/**
 * With `frameloop="demand"` nothing renders unless asked: a change asks for one frame,
 * and an animation keeps asking (`invalidate`) until it has arrived, then the GPU rests.
 */
function useKick(dep: unknown) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => invalidate(), [dep, invalidate])
}

/**
 * On-demand rendering must still draw the first frame and redraw after a resize (the
 * canvas can mount at 0 px inside a lazy, animating layout).
 */
export function RedrawOnResize() {
  const invalidate = useThree((s) => s.invalidate)
  const width = useThree((s) => s.size.width)
  const height = useThree((s) => s.size.height)
  const dpr = useThree((s) => s.viewport.dpr)
  useEffect(() => {
    invalidate()
    // Resizing the drawing buffer clears it, and the lazy layout can settle a moment
    // after mount: redraw a few times so the first picture always shows.
    const ids = [100, 400, 1200].map((ms) => window.setTimeout(() => invalidate(), ms))
    return () => ids.forEach((id) => window.clearTimeout(id))
  }, [width, height, dpr, invalidate])
  return null
}

/**
 * Puts the orbit camera back at the bench's own view whenever `when` changes (not on
 * mount): over the camera feed the setup is placed by hand, and an earlier orbit made
 * it start tilted (B-116). OrbitControls.reset() is not used: it restores the target
 * from before drei applied the `target` prop, which shifted the view.
 */
export function ResetViewOn({
  when,
  position,
  target,
}: {
  when: unknown
  position: [number, number, number]
  target: [number, number, number]
}) {
  const controls = useThree((s) => s.controls) as { target: Vector3; update: () => void } | null
  const camera = useThree((s) => s.camera)
  const invalidate = useThree((s) => s.invalidate)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    camera.position.set(...position)
    controls?.target.set(...target)
    controls?.update()
    invalidate()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when `when` changes
  }, [when])
  return null
}

/**
 * R3F fires onClick even after the pointer moved, so an orbit drag that ends over a cup
 * also poured (B-103). Only a press that stayed still (a few px) counts as a tap.
 */
const isTap = (e: ThreeEvent<MouseEvent>) => e.delta <= TAP_SLOP_PX

/**
 * Where a world-space ray meets the plane a held item is steered on (`liftMm` above the
 * tray), in tray millimetres, kept on the tray. The tray may be moved and turned (AR).
 */
export function rayToTray(
  worldRay: Ray,
  trayMatrixWorld: Matrix4,
  liftMm: number,
  layout: Pick<BenchLayout, 'tray'>,
): { x: number; z: number } | null {
  const local = worldRay.clone().applyMatrix4(new Matrix4().copy(trayMatrixWorld).invert())
  const hit = local.intersectPlane(new Plane(new Vector3(0, 1, 0), -liftMm * MM), new Vector3())
  if (!hit) return null
  const w = layout.tray.width / 2
  const d = layout.tray.depth / 2
  return {
    x: Math.max(-w, Math.min(w, hit.x / MM)),
    z: Math.max(-d, Math.min(d, hit.z / MM)),
  }
}

/**
 * The height (mm) a held item is steered on (`rayToTray`): the rims, so the student points
 * at a cup's mouth and the held mouth hangs over it. 30 mm above them aimed ~50 mm toward
 * the camera, past the pour zone (B-193).
 */
export const steerLiftMm = (rims: readonly number[]) => (rims.length ? Math.max(...rims) : 80)

/** Imperative drag API, so AR (which raycasts touches itself) drives the same logic. */
export interface BottleDragApi {
  begin: (sourceId: string) => void
  /** Move the dragged item under a world-space ray. */
  move: (worldRay: Ray) => void
  end: () => void
  /** Drop the drag without pouring (a cancelled pointer, P8-153). */
  cancel: () => void
  dragging: () => boolean
  /** Tip the held source to `deg` from upright (P8-198): the hand's wrist, a wheel, keys. */
  tilt: (deg: number) => void
  /** The held source's tilt now, degrees (0 when nothing is held). */
  tiltNow: () => number
}

const BASE_TABLE = liquidTable()
const AXIS = new Vector3()
const rgbColor = (rgb: readonly number[]) =>
  new Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, 'srgb')

const qSpill = new Quaternion()
const vSpill = new Vector3()
const aSpill = new Vector3()

/**
 * What spilled: a thin pool on the tray that starts at the rim's lowest point, where the
 * mouth really lies (Quirky's lean or the engine's body), and runs on along the vessel's
 * axis, kept inside the tray (B-174). Drawn a hair above the tray with a polygon offset,
 * so no camera angle or mat scale makes it flicker through the tray.
 */
export function Spill3D({
  item,
  ml,
  rgb,
  inner,
  group,
  tray,
}: {
  item: ItemId
  ml: number
  rgb: readonly number[]
  /** The vessel's own frame (base centre, axis up). */
  inner: { current: Group | null }
  /** The vessel's spot on the tray (its parent is the tray's frame, mm × MM). */
  group: { current: Group | null }
  tray?: { width: number; depth: number }
}) {
  const ref = useRef<Group>(null)
  const spec = CATALOG[item]
  const r = spillRadius(ml)
  useFrame(() => {
    const pool = ref.current
    const it = inner.current
    const g = group.current
    if (!pool || !it || !g || !g.parent) return
    it.updateWorldMatrix(true, false)
    it.getWorldQuaternion(qSpill)
    // The item's axis in world space, and its low side in its own frame.
    aSpill.set(0, 1, 0).applyQuaternion(qSpill)
    const up = vSpill.set(0, 1, 0).applyQuaternion(qSpill.invert())
    const sin = Math.hypot(up.x, up.z)
    const lx = sin > 1e-3 ? -up.x / sin : 1
    const lz = sin > 1e-3 ? -up.z / sin : 0
    const mouth = vSpill
      .set(lx * mouthRadius(spec) * MM, rimY(spec) * MM, lz * mouthRadius(spec) * MM)
      .applyMatrix4(it.matrixWorld)
    g.parent.worldToLocal(mouth)
    // Run on along the axis's direction on the tray.
    const ax = aSpill.x
    const az = aSpill.z
    const al = Math.hypot(ax, az) || 1
    let px = mouth.x / MM + (ax / al) * r * 0.7
    let pz = mouth.z / MM + (az / al) * r * 0.7
    if (tray) {
      const w = Math.max(0, tray.width / 2 - r)
      const d = Math.max(0, tray.depth / 2 - r * 0.6)
      px = Math.max(-w, Math.min(w, px))
      pz = Math.max(-d, Math.min(d, pz))
    }
    pool.position.set(px * MM - g.position.x, SPILL_Y, pz * MM - g.position.z)
    pool.rotation.set(0, Math.atan2(-az, ax), 0)
  })
  return (
    <group ref={ref}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1, 0.6, 1]} renderOrder={ORDER.liquid}>
        <circleGeometry args={[r * MM, 24]} />
        <meshStandardMaterial
          color={rgbColor(rgb)}
          transparent
          opacity={0.55}
          roughness={0.15}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-4}
        />
      </mesh>
    </group>
  )
}

/** How high the pool lies above the tray, m (the polygon offset does the rest). */
const SPILL_Y = 0.0005

/**
 * A puddle a missed stream left on the tray (P8-199): an uneven blotch, one pool and a few
 * lobes (P8-241), the same every time for the same spill.
 */
function Puddle3D({ puddle }: { puddle: TrayPuddle }) {
  const blobs = useMemo(
    () => blotchShape(puddle.key, spillRadius(puddle.ml)),
    [puddle.key, puddle.ml],
  )
  // A wiped blotch leaves no pointer-out behind: put the cursor and the tip back.
  useEffect(
    () => () => {
      document.body.style.cursor = ''
      useSpills.getState().setHover(null)
    },
    [],
  )
  return (
    <group position={[puddle.x * MM, SPILL_Y, puddle.z * MM]} rotation={[-Math.PI / 2, 0, 0]}>
      {blobs.map((b, i) => (
        <mesh
          key={i}
          position={[b.dx * MM, -b.dz * MM, 0]}
          renderOrder={ORDER.liquid}
          // Click a blotch to wipe the tray; a tip follows the pointer (P8-253).
          onClick={(e) => {
            e.stopPropagation()
            useSpills.getState().wipe()
          }}
          onPointerMove={(e) => {
            e.stopPropagation()
            document.body.style.cursor = 'pointer'
            useSpills.getState().setHover({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY })
          }}
          onPointerOut={() => {
            document.body.style.cursor = ''
            useSpills.getState().setHover(null)
          }}
        >
          <circleGeometry args={[b.r * MM, 20]} />
          <meshStandardMaterial
            color={rgbColor(puddle.rgb)}
            transparent
            opacity={0.55}
            roughness={0.15}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-4}
          />
        </mesh>
      ))}
    </group>
  )
}

/** A cloth over a cup's mouth: a funnel with its rim at `y`, and the sand it caught once wet. */
function ClothFunnel({ mouth, wet, y }: { mouth: number; wet: boolean; y: number }) {
  const sag = clothSag(mouth)
  const base = mouth * 0.32
  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, (-sag / 2) * MM, 0]}>
        <cylinderGeometry args={[(mouth + 4) * MM, base * MM, sag * MM, 32, 1, true]} />
        <meshStandardMaterial color="#f3ead8" roughness={0.95} side={DoubleSide} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -sag * MM, 0]}>
        <circleGeometry args={[base * MM, 24]} />
        <meshStandardMaterial color="#efe4cf" roughness={0.95} side={DoubleSide} />
      </mesh>
      {wet && (
        <mesh
          data-testid="cloth-sand"
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, (-sag + 0.4) * MM, 0]}
        >
          <circleGeometry args={[base * 0.8 * MM, 20]} />
          <meshStandardMaterial color="#c8a265" roughness={1} side={DoubleSide} />
        </mesh>
      )}
    </group>
  )
}

/**
 * What passes a cup's cloth drips from under it onto the liquid below (P8-268), at
 * (`x`, `z`) mm; nothing when the cup has no cloth or the liquid reaches the cloth.
 */
function ClothDrip3D({
  vessel,
  liquid,
  x = 0,
  z = 0,
}: {
  vessel: BenchVessel
  liquid: LiquidState | null | undefined
  x?: number
  z?: number
}) {
  const drip = clothDrip(CATALOG[vessel.item], vessel.volumeMl, vessel.cover)
  const color = useMemo(() => (liquid ? rgbColor(liquid.rgb) : new Color('#cfe8ff')), [liquid])
  const from = useMemo(
    () => new Vector3(x * MM, (drip?.from ?? 0) * MM, z * MM),
    [x, z, drip?.from],
  )
  const to = useMemo(() => new Vector3(x * MM, (drip?.to ?? 0) * MM, z * MM), [x, z, drip?.to])
  if (!drip) return null
  return (
    <PourStream from={from} to={to} color={color} opacity={liquid?.opacity ?? 0.6} look="drops" />
  )
}

/** A vessel: its wall, liquid, effects, balloon and label. */
function Vessel({
  vessel,
  x,
  z,
  look,
  outline,
  event,
  showLabel,
  labelHeight,
  shortLabel = false,
  onTap,
  hold,
  hidden = false,
  motion,
  body,
  tray,
  filling = null,
}: {
  /** A held source's stream is entering this cup: what it pours (for the drip under a cloth). */
  filling?: LiquidState | null
  /** The tray's size, mm: a spill stays on it. */
  tray?: { width: number; depth: number }
  /** Real physics (P8-55): the body's pose, read every frame; null draws as before. */
  body?: (id: string) => BodyPose | null
  /** One label line's height, metres (larger on small screens). */
  labelHeight: number
  /** The name only, without what is in it (a narrow bench). */
  shortLabel?: boolean
  /** Wobble or tip (Job D): drawn as a lean about the base edge. */
  motion: MotionState
  vessel: BenchVessel
  x: number
  z: number
  look: ItemLook
  outline: 'target' | 'chosen' | null
  event: BenchEvent | null
  showLabel: boolean
  onTap?: () => void
  /** Pointer handlers of a cup that can be lifted and tipped to pour (P8-261). */
  hold?: {
    down: (e: ThreeEvent<PointerEvent>) => void
    move: (e: ThreeEvent<PointerEvent>) => void
    up: (e: ThreeEvent<PointerEvent>) => void
    cancel: (e: ThreeEvent<PointerEvent>) => void
  }
  /** The cup is in the hand: it stays mounted, unseen, so the pointer keeps its grip. */
  hidden?: boolean
}) {
  const spec = CATALOG[vessel.item]
  const mine = event && event.vessel === vessel.id ? event : null
  const level = levelForVolume(spec, vessel.volumeMl)
  const radius = liquidRadiusAt(vessel.item, level)
  const rim = rimY(spec)
  const precipitate = useMemo(() => {
    const st = mine?.precipitate ? BASE_TABLE.get(mine.precipitate) : undefined
    return st ? rgbColor(st.rgb) : null
  }, [mine?.precipitate])
  const g = useRef<Group>(null)
  const lean = useRef<Group>(null)
  const inner = useRef<Group>(null)
  // Its base edge (not `outer[0]`, the base centre on the axis, B-170).
  const baseR = pivotOf(vessel.item)
  // Ease into place when the layout changes (a step brings different sources).
  useFrame((st, dt) => {
    if (!g.current) return
    const bp = body?.(vessel.id)
    if (bp && lean.current && inner.current) {
      // The engine's pose: on the tray where it slid, turned about its base centre.
      g.current.position.set(bp.x * MM, 0, bp.z * MM)
      lean.current.position.set(0, bp.y * MM, 0)
      lean.current.quaternion.set(bp.q[0], bp.q[1], bp.q[2], bp.q[3])
      inner.current.position.set(0, 0, 0)
      return
    }
    if (look.still) g.current.position.set(x * MM, 0, z * MM)
    else if (easing.damp3(g.current.position, [x * MM, 0, z * MM], 0.12, dt)) st.invalidate()
    // Wobble or tip: turn about the base edge on the side it leans to (motion.ts).
    if (!lean.current || !inner.current) return
    const now = Date.now()
    const pose = poseAt(motion, now, look.still)
    const d = pose.dir
    // Lifted so its lowest drawn point rests on the tray, never under it (B-170).
    lean.current.position.set(d.x * baseR * MM, pose.lift * MM, d.z * baseR * MM)
    inner.current.position.set(-d.x * baseR * MM, 0, -d.z * baseR * MM)
    lean.current.quaternion.setFromAxisAngle(AXIS.set(d.z, 0, -d.x), (pose.tilt * Math.PI) / 180)
    if (isMoving(motion, now, look.still)) st.invalidate()
  })
  const labelY =
    (vessel.balloon ? rim + (vessel.balloon.inflated ? 165 : 60) : itemHeight(spec)) +
    labelHeight * 1000 +
    12
  return (
    <group
      ref={g}
      position={[x * MM, 0, z * MM]}
      userData={{ bench: { kind: vessel.balloon ? 'balloon' : 'cup', id: vessel.id } }}
      onClick={onTap && ((e) => isTap(e) && onTap())}
      onPointerDown={hold?.down}
      onPointerMove={hold?.move}
      onPointerUp={hold?.up}
      onPointerCancel={hold?.cancel}
      visible={!hidden}
    >
      {vessel.tipped && vessel.tipped.spilledMl > 0 && vessel.tipped.spill && (
        <Spill3D
          item={vessel.item}
          ml={vessel.tipped.spilledMl}
          rgb={vessel.tipped.spill.rgb}
          inner={inner}
          group={g}
          tray={tray}
        />
      )}
      <group ref={lean}>
        <group ref={inner}>
          <ItemShell item={vessel.item} look={look} outline={outline} />
          {vessel.item !== 'balloon' && (
            <Liquid3D
              item={vessel.item}
              volumeMl={vessel.volumeMl}
              liquid={vessel.liquid}
              event={mine}
              look={look}
            />
          )}
          {mine && vessel.liquid && !look.still && fallsIn(mine.action) && (
            <PourRipple key={mine.seq} event={mine} vessel={vessel} />
          )}
          {vessel.sediment &&
            (() => {
              // Sand lying at the bottom, under the liquid.
              const top = levelForVolume(spec, sedimentDrawMl(vessel.sediment.ml))
              const h = Math.max(0.6, top - spec.base)
              return (
                <mesh position={[0, (spec.base + h / 2) * MM, 0]}>
                  <cylinderGeometry
                    args={[
                      liquidRadiusAt(vessel.item, top) * MM * 0.98,
                      liquidRadiusAt(vessel.item, spec.base + 0.1) * MM * 0.98,
                      h * MM,
                      24,
                    ]}
                  />
                  <meshStandardMaterial
                    color={rgbColor(vessel.sediment.liquid.rgb)}
                    roughness={0.95}
                  />
                </mesh>
              )
            })()}
          {mine && (mine.effects.includes('bubbles') || mine.effects.includes('fizz')) && (
            <Bubbles
              event={mine}
              radius={radius}
              floor={spec.base + 1}
              level={level}
              fizz={mine.effects.includes('fizz')}
              bubbles={mine.effects.includes('bubbles')}
              still={look.still}
            />
          )}
          {mine?.effects.includes('evaporate') && (
            <Vapor3D
              event={mine}
              radius={radius || CATALOG[vessel.item].footprint * 0.8}
              level={level}
              still={look.still}
            />
          )}
          {mine?.effects.includes('stir') && (
            <Stir3D
              event={mine}
              radius={radius}
              floor={spec.base + 1}
              level={level}
              still={look.still}
            />
          )}
          {mine?.effects.includes('precipitate') && precipitate && (
            <Precipitate
              event={mine}
              color={precipitate}
              radius={radius}
              floor={spec.base}
              level={level}
              still={look.still}
            />
          )}
          {vessel.cover === 'cloth' && (
            // The cloth: one funnel from the rim down to a small base, sagging in the middle,
            // with no gap between the rim and the sag (a filter). Once liquid has passed
            // through, the grains it caught lie in the base (P8-243).
            <ClothFunnel mouth={mouthRadius(spec)} wet={vessel.volumeMl > 0} y={rim * MM} />
          )}
          {filling && !look.still && <ClothDrip3D vessel={vessel} liquid={filling} />}
          {vessel.balloon && (
            <Balloon3D
              inflated={vessel.balloon.inflated}
              event={mine}
              topY={rim}
              segments={look.segments}
              still={look.still}
            />
          )}
        </group>
      </group>
      {showLabel && (
        <Label3D
          text={
            shortLabel
              ? vessel.label
              : labelText(vessel.label, withAmount(vessel.stateName, vessel.volumeMl))
          }
          position={[0, labelY * MM, 0]}
          highlight={outline !== null}
          height={labelHeight}
        />
      )}
    </group>
  )
}

/** A brief ring at the surface after the accepted stream first makes contact. */
function PourRipple({ event, vessel }: { event: BenchEvent; vessel: BenchVessel }) {
  const ref = useRef<Mesh>(null)
  const clock = useEventClock(event.seq, false)
  useFrame((state) => {
    const mesh = ref.current
    if (!mesh) return
    const elapsed = clock() - (byHand(event) ? 0 : POUR_LIFT_MS)
    const t = Math.max(0, Math.min(1, elapsed / 500))
    mesh.visible = elapsed >= 0 && elapsed < 500
    mesh.scale.setScalar(0.3 + 0.7 * t)
    ;(mesh.material as MeshBasicMaterial).opacity = 0.45 * (1 - t)
    const ml = Math.max(0, vessel.volumeMl - event.addedMl * (1 - transferProgress(clock(), event)))
    mesh.position.y = (levelForVolume(CATALOG[vessel.item], ml) + 0.4) * MM
    if (elapsed < 500) state.invalidate()
  })
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={ORDER.front}>
      <ringGeometry args={[0.008, 0.009, 32]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.4} depthWrite={false} />
    </mesh>
  )
}

/**
 * What falls into a vessel after a tap or button action, in what went in: a stream,
 * powder from a spoon, drops from a dropper, or a pour from another vessel on the bench
 * (Cup A through the cloth into Cup B). A balloon put on, or a dish left in the sun,
 * shows nothing falling.
 */
function ButtonPour({
  event,
  vessel,
  x,
  z,
  look,
  source,
  fromAt,
}: {
  event: BenchEvent
  vessel: BenchVessel
  x: number
  z: number
  look: ItemLook
  source?: BenchSource
  /** Where the vessel it came from stands, and its rim height (mm). */
  fromAt?: { x: number; z: number; rim: number }
}) {
  const clock = useEventClock(event.seq, look.still)
  const [on, setOn] = useState(!look.still)
  const spec = CATALOG[vessel.item]
  const liquid =
    (event.from && event.liquid ? BASE_TABLE.get(event.liquid) : source?.liquid) ??
    source?.liquid ??
    vessel.liquid
  const color = useMemo(() => (liquid ? rgbColor(liquid.rgb) : new Color('#cfe8ff')), [liquid])
  const from = useMemo(
    () =>
      fromAt
        ? new Vector3(
            (fromAt.x + Math.sign(x - fromAt.x) * 20) * MM,
            (fromAt.rim + 30) * MM,
            fromAt.z * MM,
          )
        : new Vector3(x * MM, (rimY(spec) + 70) * MM, z * MM),
    [x, z, spec, fromAt],
  )
  // Onto the cloth when the cup has one (P8-268), else onto its liquid.
  const to = useMemo(
    () => new Vector3(x * MM, streamEndY(spec, vessel.volumeMl, vessel.cover) * MM, z * MM),
    [x, z, spec, vessel.volumeMl, vessel.cover],
  )
  useFrame((st) => {
    if (!on) return
    const p = eventPhase({ timing: { delayMs: 0, durationMs: 650, settleMs: 0 } }, clock())
    if (p.done) setOn(false)
    else st.invalidate()
  })
  if (!on || !fallsIn(event.action)) return null
  return (
    <>
      <PourStream
        from={from}
        to={to}
        color={color}
        opacity={liquid?.opacity ?? 0.6}
        look={streamLook(event.action)}
      />
      <ClothDrip3D vessel={vessel} liquid={liquid} x={x} z={z} />
    </>
  )
}

export function BenchScene({
  vessels,
  sources,
  layout,
  bench,
  event,
  interactive,
  dragEnabled,
  onDragChange,
  grabbedPointer,
  apiRef,
  trayRef,
  trayScaleRef,
  dark,
  seeThrough = true,
  labelHeight = 0.03,
  shortLabels = false,
  surface = 'tray',
  canChoose = interactive,
  stepId,
  physics = 'simple',
  onTiltChange,
}: {
  /** The held source's tilt, whole degrees, or null when nothing is held (the gauge). */
  onTiltChange?: (tilt: number | null) => void
  /** Physics engine (P8-55): 'rapier3d' for Realistic, else today's Quirky motion. */
  physics?: BenchBackend
  /** The lesson step: a new step drops any drag in progress. */
  stepId?: string
  /** Taps choose a source and stand a tipped vessel up (Touch & mouse, Hand and Buttons, not View
   *  only): the same as on the 2D bench. */
  canChoose?: boolean
  /** What the items stand on (P8-170): the tray, the real surface (no tray drawn: the
   *  mat, the AR plane or the camera picture) or a plain table top. */
  surface?: BenchSurface
  /** One label line's height, metres: the bench makes labels larger on small screens. */
  labelHeight?: number
  /** Too little room between the cups for "purple, 45 ml": each cup shows its name only. */
  shortLabels?: boolean
  vessels: BenchVessel[]
  sources: BenchSource[]
  layout: BenchLayout
  bench: BenchPour
  event: BenchEvent | null
  /** R3F taps and drags act (Direct mode, not inside an AR session). */
  interactive: boolean
  /** Sources can be dragged (Direct mode, with a liquid in this step). */
  dragEnabled: boolean
  onDragChange: (dragging: boolean) => void
  /** Pointer id a source took, so DOM gesture handlers leave it alone. */
  grabbedPointer: { current: number | null }
  apiRef: Ref<BottleDragApi>
  trayRef: { current: Group | null }
  /** AR pinch scales the tray only; the items keep their real size (BENCH-ART §9). */
  trayScaleRef?: { current: Group | null }
  dark: boolean
  /** False over the camera feed and in AR: real (transmission) glass can't see the feed. */
  seeThrough?: boolean
}) {
  const q = useQuality()
  const reduced = !q.animations
  const look: ItemLook = useMemo(
    () => ({
      segments: q.segments,
      realistic: q.glass === 'physical' && seeThrough,
      clear: q.detail === 'high' && !(q.glass === 'physical' && seeThrough),
      still: reduced,
    }),
    [q.segments, q.glass, q.detail, reduced, seeThrough],
  )
  const invalidate = useThree((s) => s.invalidate)
  // OrbitControls listens on the canvas itself, so React state is too late to stop it:
  // switch it off synchronously while an item is held, and restore it after.
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null
  const controlsWere = useRef(true)
  const press = useRef<{
    id: string
    pointerId: number
    x: number
    y: number
    target: Element
    trusted: boolean
  } | null>(null)
  const [held, setHeld] = useState<HeldSource | null>(null)
  // What the held source pours: a cup poured from carries its own contents (P8-261).
  const heldSource = held ? sources.find((s) => s.id === held.id) : undefined
  const heldLiquid = heldSource?.from
    ? (vessels.find((v) => v.id === heldSource.from)?.liquid ?? heldSource.liquid ?? null)
    : (heldSource?.liquid ?? null)
  const [shadowVersion, setShadowVersion] = useState(0)
  // The one-frame tray shadow is captured again once each bench model has loaded.
  const modelsLoaded = useBenchModelsLoaded()
  const physicsMoving = useRef(false)
  const [bodiesMoving, setBodiesMoving] = useState(false)

  const place = useMemo(() => new Map(layout.items.map((i) => [i.id, i])), [layout])
  // Real physics (P8-55): the world runs in tray millimetres (tray-local, real size); the
  // tray group's scale (the mat, the camera overlay, AR) only changes how it is drawn.
  const bodies = useMemo(() => benchBodies(vessels, sources, place), [vessels, sources, place])
  const host = useBenchPhysics({
    kind: physics,
    bodies,
    tray: layout.tray,
    bench,
    still: !q.animations,
    onChange: () => invalidate(),
  })
  // Rebuilt every render: with real physics a cup that slid is poured into where it is.
  const targets: Target[] = vessels.map((v) => {
    const p = place.get(v.id)
    const b = host.realistic ? host.pose(v.id) : null
    return { id: v.id, x: b?.x ?? p?.x ?? 0, z: b?.z ?? p?.z ?? 0, spec: CATALOG[v.item] }
  })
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
  drag.onChange = () => update()
  const [puddles, addPuddle] = usePuddles(stepId, sources)
  drag.onMiss = addPuddle
  const poured = usePoured(event)
  usePourSound(!!held?.streaming, sources.find((s) => s.id === held?.id)?.action)
  const puddleCount = useRef(0)
  puddleCount.current = puddles.length
  const tiltChange = useRef(onTiltChange)
  tiltChange.current = onTiltChange
  const tiltGesture = useMemo(() => new TiltGesture(), [])
  const update = () => {
    const pose = drag.pose()
    setHeld(
      pose && drag.source
        ? { ...pose, id: drag.source, target: drag.target, streaming: drag.streaming }
        : null,
    )
    tiltChange.current?.(drag.active ? Math.round(drag.tilt) : null)
    invalidate()
  }
  // While liquid flows the stream's time in a mouth counts even with the pointer still.
  useFrame((st) => {
    if (!drag.active) return
    drag.tick(Date.now())
    if (drag.streaming) st.invalidate()
  })
  // A new step, or the scene going away mid-drag (a canvas remount when the quality
  // steps down): drop the drag without pouring and give the camera back (B-142, B-143).
  const dragChange = useRef(onDragChange)
  dragChange.current = onDragChange
  useEffect(() => {
    host.hold(null)
    if (!drag.active) return
    drag.cancel()
    setHeld(null)
    dragChange.current(false)
  }, [stepId, drag, host])
  useEffect(
    () => () => {
      if (drag.active) {
        drag.cancel()
        dragChange.current(false)
      }
    },
    [drag],
  )
  const liftPlane = () => steerLiftMm(latest.current.targets.map((t) => rimY(t.spec))) * MM

  useImperativeHandle(apiRef, () => ({
    dragging: () => drag.active,
    begin(id) {
      const p = place.get(sources.find((x) => x.id === id)?.from ?? id)
      if (!p) return
      bench.setSource(id)
      drag.begin(id, { x: p.x, z: p.z })
      playSfx('pickup')
      update()
      onDragChange(true)
    },
    move(worldRay) {
      const tray = trayRef.current
      if (!drag.active || !tray) return
      const at = rayToTray(worldRay, tray.matrixWorld, liftPlane() / MM, layout)
      if (!at) return
      drag.move(at)
      update()
    },
    end() {
      drag.end()
      playSfx('putdown')
      host.hold(null)
      update()
      onDragChange(false)
      setShadowVersion((n) => n + 1)
    },
    cancel() {
      if (!drag.active) return
      drag.cancel()
      host.hold(null)
      update()
      onDragChange(false)
    },
    tilt(deg) {
      if (!drag.active) return
      drag.setTilt(deg)
      update()
    },
    tiltNow: () => drag.tilt,
  }))
  // Read lazily: the handle is attached after the first commit.
  const getApi = () => (apiRef as { current: BottleDragApi | null }).current

  // R3F pointer handlers for sources (mouse/touch on the canvas; AR uses the API directly).
  const onDown = (id: string) => (e: ThreeEvent<PointerEvent>) => {
    if (!interactive && !canChoose) return
    // A second finger while one holds a source tips it (below); it never grabs another.
    if (press.current) return
    e.stopPropagation()
    if (controls) {
      controlsWere.current = controls.enabled
      controls.enabled = false
    }
    grabbedPointer.current = e.pointerId
    press.current = {
      id,
      pointerId: e.pointerId,
      x: e.nativeEvent.clientX,
      y: e.nativeEvent.clientY,
      target: e.target as unknown as Element,
      trusted: e.nativeEvent.isTrusted,
    }
    scenePointerCapture(press.current.target, e.pointerId, 'set', press.current.trusted)
  }
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const p = press.current
    const api = getApi()
    if (!p || p.pointerId !== e.pointerId || !api) return
    const { clientX, clientY } = e.nativeEvent
    if (!api.dragging()) {
      if (!dragEnabled) return
      if (isTapPx(clientX - p.x, clientY - p.y)) return
      api.begin(p.id)
      tiltGesture.start(clientX, clientY, Date.now())
    }
    // Carry; or, after holding still, pull down to tip it (P8-198).
    // Hand input sends wrist rotation separately. Treat every hand pointer move as a
    // carry, including downward moves, instead of interpreting it as a pull-to-tilt.
    const tilt = p.trusted
      ? tiltGesture.point(clientX, clientY, Date.now(), api.tiltNow(), drag.mouthOver)
      : null
    if (tilt === null) api.move(e.ray)
    else api.tilt(tilt)
  }
  const onUp = (e: ThreeEvent<PointerEvent>) => {
    const p = press.current
    if (!p || p.pointerId !== e.pointerId) return
    e.stopPropagation()
    scenePointerCapture(p.target, e.pointerId, 'release', p.trusted)
    const api = getApi()
    if (api?.dragging()) api.end()
    else bench.setSource(p.id) // a tap chooses the source (tap-to-pour)
    press.current = null
    grabbedPointer.current = null
    if (controls) controls.enabled = controlsWere.current
  }
  // A cancelled pointer (a system gesture, a scroll taking over) drops the drag without
  // pouring and without choosing: only a real release pours (P8-153).
  const onCancel = (e: ThreeEvent<PointerEvent>) => {
    const p = press.current
    if (!p || p.pointerId !== e.pointerId) return
    scenePointerCapture(p.target, p.pointerId, 'release', p.trusted)
    getApi()?.cancel()
    press.current = null
    grabbedPointer.current = null
    if (controls) controls.enabled = controlsWere.current
  }

  // A system cancellation can arrive after the pointer has left every mesh. Listen on
  // the canvas as well as the picked object so it always clears a captured gesture.
  const canvas = useThree((s) => s.gl.domElement)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    const raycaster = new Raycaster()
    const point = new Vector2()
    const pick = (event: Event) => {
      if (!interactive || !dragEnabled) return
      const detail = (event as CustomEvent<HandPickDetail>).detail
      const rect = canvas.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      scene.updateMatrixWorld()
      camera.updateMatrixWorld()
      const roots: Object3D[] = []
      scene.traverse((object) => {
        const item = object.userData.bench as { kind?: string; id?: string } | undefined
        if (!object.visible || !item?.id) return
        if (item.kind === 'bottle' && sources.some((s) => s.id === item.id && !s.from))
          roots.push(object)
        if (
          item.kind === 'cup' &&
          carrySourceOf(item.id, sources) &&
          !vessels.find((v) => v.id === item.id)?.tipped
        )
          roots.push(object)
      })
      // In an overhead view the visible rim can be narrow and the tracked pinch point
      // jitters around the fingertips. Try the exact point first, then nearby pixels.
      const offsets = [
        [0, 0],
        [-18, 0],
        [18, 0],
        [0, -18],
        [0, 18],
        [-13, -13],
        [13, -13],
        [-13, 13],
        [13, 13],
      ]
      for (const [dx, dy] of offsets) {
        point.set(
          ((detail.x + dx - rect.left) / rect.width) * 2 - 1,
          1 - ((detail.y + dy - rect.top) / rect.height) * 2,
        )
        raycaster.setFromCamera(point, camera)
        let object: Object3D | null = raycaster.intersectObjects(roots, true)[0]?.object ?? null
        while (object && !roots.includes(object)) object = object.parent
        const item = object?.userData.bench as { kind: string; id: string } | undefined
        if (item) {
          detail.source =
            (item.kind === 'cup' ? carrySourceOf(item.id, sources)?.id : item.id) ?? null
          break
        }
      }
    }
    const hand = (event: Event) => {
      const api = (apiRef as { current: BottleDragApi | null }).current
      if (!api) return
      driveHandScene((event as CustomEvent<readonly BenchIntent[]>).detail, api, (x, y) => {
        const rect = canvas.getBoundingClientRect()
        if (!rect.width || !rect.height) return null
        point.set(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2)
        scene.updateMatrixWorld()
        camera.updateMatrixWorld()
        raycaster.setFromCamera(point, camera)
        return raycaster.ray
      })
    }
    canvas.addEventListener(HAND_PICK_EVENT, pick)
    canvas.addEventListener(HAND_SCENE_EVENT, hand)
    return () => {
      canvas.removeEventListener(HAND_PICK_EVENT, pick)
      canvas.removeEventListener(HAND_SCENE_EVENT, hand)
    }
  }, [canvas, scene, camera, interactive, dragEnabled, sources, vessels, apiRef])
  useEffect(() => {
    const cancel = (e: PointerEvent) => {
      const p = press.current
      if (!p || p.pointerId !== e.pointerId) return
      // OrbitControls listens on the parent and cannot release a simulated pointer.
      if (!e.isTrusted) e.stopPropagation()
      scenePointerCapture(p.target, p.pointerId, 'release', p.trusted)
      getApi()?.cancel()
      press.current = null
      grabbedPointer.current = null
      if (controls) controls.enabled = controlsWere.current
    }
    const stopHandRelease = (e: PointerEvent) => {
      const p = press.current
      if (e.isTrusted || !p || p.pointerId !== e.pointerId) return
      // Complete the hand gesture here before preventing OrbitControls from seeing it.
      e.stopPropagation()
      scenePointerCapture(p.target, p.pointerId, 'release', false)
      const api = getApi()
      if (api?.dragging()) api.end()
      else bench.setSource(p.id)
      press.current = null
      grabbedPointer.current = null
      if (controls) controls.enabled = controlsWere.current
    }
    canvas.addEventListener('pointercancel', cancel)
    canvas.addEventListener('pointerup', stopHandRelease)
    return () => {
      canvas.removeEventListener('pointercancel', cancel)
      canvas.removeEventListener('pointerup', stopHandRelease)
    }
  })

  // Other ways to tip a held source (P8-198): the wheel, the ↑/↓ keys, a second finger
  // dragged up or down anywhere on the canvas, and the wrist in Hand mode (P8-202).
  useEffect(() => {
    const nudge = (deg: number) => {
      const api = getApi()
      if (api?.dragging()) api.tilt(api.tiltNow() + deg)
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
        getApi()?.cancel()
        press.current = null
        grabbedPointer.current = null
        if (controls) controls.enabled = controlsWere.current
        return
      }
      if (!drag.active || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
      e.preventDefault()
      nudge(e.key === 'ArrowDown' ? TILT_STEP_DEG : -TILT_STEP_DEG)
    }
    let second: { id: number; y: number } | null = null
    const down = (e: PointerEvent) => {
      const p = press.current
      if (drag.active && p && e.pointerId !== p.pointerId)
        second = { id: e.pointerId, y: e.clientY }
    }
    const move = (e: PointerEvent) => {
      if (!second || e.pointerId !== second.id) return
      nudge((e.clientY - second.y) * DEG_PER_PX)
      second.y = e.clientY
    }
    const up = (e: PointerEvent) => {
      if (second?.id === e.pointerId) second = null
    }
    // Hand mode: the wrist's tilt, bridged from the hand tracker (pointerBridge.ts).
    const wrist = (e: Event) => {
      const api = getApi()
      if (api?.dragging()) api.tilt((e as CustomEvent<BenchTiltDetail>).detail.deg)
    }
    canvas.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', key)
    window.addEventListener(BENCH_TILT_EVENT, wrist)
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', up)
    return () => {
      canvas.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', key)
      window.removeEventListener(BENCH_TILT_EVENT, wrist)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads the latest API through its ref
  }, [canvas, drag])

  // The physics loop: steps the world each frame while anything moves; render on demand
  // goes idle once every body sleeps.
  useFrame((st, dt) => {
    if (!host.realistic) return
    const awake = host.frame(Math.min(100, dt * 1000))
    if (awake) st.invalidate()
    // Shadows follow the bodies: live while they move, drawn once more where they rest.
    if (awake !== physicsMoving.current) {
      physicsMoving.current = awake
      setBodiesMoving(awake)
      if (!awake) setShadowVersion((n) => n + 1)
    }
  })

  // Tests drive the 3D bench by item position (navigator.webdriver is set by Playwright).
  const gl = useThree((s) => s.gl)
  const frames = useRef(0)
  useFrame(() => {
    frames.current++
  })
  useEffect(() => {
    if (!navigator.webdriver) return
    const w = window as unknown as { __bench3d?: unknown }
    w.__bench3d = {
      /** Frames the scene has rendered (the frame-rate check counts real renders). */
      frames: () => frames.current,
      /** Puddles missed streams left on the tray (P8-199). */
      puddles: () => puddleCount.current,
      /** Current drag position, for interaction tests. */
      held: () => (drag.active ? { ...drag.at, source: drag.source } : null),
      /** Screen point above an item: a vessel's mouth, a source's middle; `lift` in mm. */
      screen(id: string, lift = 0) {
        const p = place.get(id)
        const tray = trayRef.current
        if (!p || !tray) return null
        const h = p.kind === 'vessel' ? rimY(CATALOG[p.item]) : itemHeight(CATALOG[p.item]) / 2
        const v = new Vector3(p.x * MM, (h + lift) * MM, p.z * MM)
          .applyMatrix4(tray.matrixWorld)
          .project(camera)
        const r = gl.domElement.getBoundingClientRect()
        return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }
      },
      /** Screen points around every item's footprint on the tray (the mat-fit check). */
      footprints() {
        const tray = trayRef.current
        if (!tray) return []
        const r = gl.domElement.getBoundingClientRect()
        return [...place.values()].flatMap((p) =>
          Array.from({ length: 8 }, (_, k) => {
            const a = (k / 8) * Math.PI * 2
            const v = new Vector3((p.x + Math.cos(a) * p.r) * MM, 0, (p.z + Math.sin(a) * p.r) * MM)
              .applyMatrix4(tray.matrixWorld)
              .project(camera)
            return {
              x: r.left + ((v.x + 1) / 2) * r.width,
              y: r.top + ((1 - v.y) / 2) * r.height,
            }
          }),
        )
      },
    }
    return () => {
      delete w.__bench3d
    }
  }, [place, camera, gl, trayRef, drag])

  // Where each item is on the canvas, for the label cards over it (P8-291). Builds with the
  // full-screen camera flag only; on-demand rendering means this runs only when it draws.
  const publishAnchors = useLabelAnchors((s) => s.publish)
  const anchorTmp = useMemo(() => new Vector3(), [])
  useFrame(() => {
    if (!flags.fullscreenCamera) return
    const tray = trayRef.current
    if (!tray) return
    const el = gl.domElement
    const points: Record<string, Point> = {}
    for (const p of place.values()) {
      const top = p.kind === 'vessel' ? rimY(CATALOG[p.item]) : itemHeight(CATALOG[p.item])
      const v = anchorTmp
        .set(p.x * MM, top * MM, p.z * MM)
        .applyMatrix4(tray.matrixWorld)
        .project(camera)
      if (v.z > 1) continue
      points[p.id] = {
        x: ((v.x + 1) / 2) * el.clientWidth,
        y: ((1 - v.y) / 2) * el.clientHeight,
      }
    }
    publishAnchors(points, { width: el.clientWidth, height: el.clientHeight })
  })
  useEffect(() => () => useLabelAnchors.getState().clear(), [])

  useKick(vessels)
  const moving = held !== null || bodiesMoving
  const pouringInto = held?.target ? targets.find((t) => t.id === held.target) : undefined

  return (
    <>
      <group ref={trayScaleRef}>
        {surface === 'tray' && (
          <Tray
            width={layout.tray.width}
            depth={layout.tray.depth}
            dark={dark}
            segments={look.segments}
          />
        )}
        {surface === 'table' && (
          <TableTop width={layout.tray.width} depth={layout.tray.depth} dark={dark} />
        )}
        {surface === 'surface' && (
          <WorkArea width={layout.tray.width} depth={layout.tray.depth} visible={held !== null} />
        )}
      </group>
      {q.tier === 'low' ? (
        layout.items
          .filter((i) => i.id !== held?.id)
          .map((i) => {
            // With real physics, where the body rests now (redrawn when it settles).
            const b = host.realistic && !bodiesMoving ? host.pose(i.id) : null
            if (host.realistic && bodiesMoving && i.kind === 'vessel') return null
            return (
              <group key={`s-${i.id}`} position={[(b?.x ?? i.x) * MM, 0, (b?.z ?? i.z) * MM]}>
                <BakedShadow radius={i.r} />
              </group>
            )
          })
      ) : (
        <TrayShadows
          width={layout.tray.width}
          depth={layout.tray.depth}
          moving={moving}
          soft={q.detail === 'high'}
          version={shadowVersion + modelsLoaded * 1000 + vessels.length * 7 + sources.length}
        />
      )}
      {puddles.map((p) => (
        <Puddle3D key={p.key} puddle={p} />
      ))}
      {vessels.map((v) => {
        if (!place.get(v.id)) return null
        // A tipped vessel shifts so its lying body stays on the tray (Job D).
        const p = vesselSpot(v, place, vessels, layout.tray)
        const outline = held?.target === v.id ? 'target' : bench.lastCup === v.id ? 'chosen' : null
        return (
          <Vessel
            key={v.id}
            vessel={v}
            x={p.x}
            z={p.z}
            look={look}
            outline={outline}
            event={event ?? null}
            showLabel={q.labels3d}
            labelHeight={labelHeight}
            shortLabel={shortLabels}
            motion={bench.motion(v.id)}
            body={host.realistic ? host.pose : undefined}
            tray={layout.tray}
            filling={held?.streaming && held.target === v.id ? heldLiquid : null}
            hold={
              interactive && !v.tipped && carrySourceOf(v.id, sources)
                ? {
                    down: onDown(carrySourceOf(v.id, sources)!.id),
                    move: onMove,
                    up: onUp,
                    cancel: onCancel,
                  }
                : undefined
            }
            hidden={held ? sources.find((x) => x.id === held.id)?.from === v.id : false}
            onTap={
              v.tipped
                ? canChoose
                  ? () => {
                      bench.standUp(v.id)
                      host.standUp(v.id)
                      invalidate()
                    }
                  : undefined
                : interactive
                  ? () => {
                      const own = carrySourceOf(v.id, sources)
                      // A cup that is poured from is chosen by a tap, not poured into.
                      if (own) bench.setSource(own.id)
                      else bench.pour(v.id, undefined, 'tap')
                    }
                  : undefined
            }
          />
        )
      })}
      {event &&
        !held &&
        !byHand(event) &&
        !sources.some((s) => s.id === event.source && !s.from) &&
        (() => {
          // Where the cups are now (with real physics, where they slid: B-195).
          const v = vessels.find((x) => x.id === event.vessel)
          const p = v && targets.find((t) => t.id === v.id)
          const fv = event.from ? vessels.find((x) => x.id === event.from) : undefined
          const fp = fv && targets.find((t) => t.id === fv.id)
          return v && p ? (
            <ButtonPour
              key={event.seq}
              event={event}
              vessel={v}
              x={p.x}
              z={p.z}
              look={look}
              source={sources.find((s) => s.id === event.source)}
              fromAt={fv && fp ? { x: fp.x, z: fp.z, rim: rimY(CATALOG[fv.item]) } : undefined}
            />
          ) : null
        })()}
      {sources.map((s) => {
        // A cup that is poured from is drawn here only while it is held, as the cup with
        // what it holds; the real cup waits, unseen, in its place (P8-261).
        const cup = s.from ? vessels.find((v) => v.id === s.from) : undefined
        const p = place.get(cup ? cup.id : s.id)
        if (!p) return null
        if (cup && held?.id !== s.id) return null
        return (
          <SourceItem
            key={s.id}
            source={cup ? { ...s, item: cup.item, liquid: cup.liquid ?? s.liquid } : s}
            home={[p.x, p.z]}
            pose={held?.id === s.id ? held : null}
            volumeMl={cup ? cup.volumeMl : sourceVolume(s.item ?? 'bottle', poured.get(s.id))}
            into={
              held?.id === s.id && held.target
                ? (() => {
                    const t = targets.find((x) => x.id === held.target)
                    const v = vessels.find((x) => x.id === held.target)
                    return t && v ? { x: t.x, z: t.z, vessel: v } : null
                  })()
                : null
            }
            chosen={bench.source === s.id}
            event={event?.source === s.id ? event : null}
            destination={
              event?.source === s.id
                ? (() => {
                    // Where the cup is now: with real physics, where it slid (B-195).
                    const v = vessels.find((v) => v.id === event.vessel)
                    const t = targets.find((t) => t.id === event.vessel)
                    return v && t ? { x: t.x, z: t.z, vessel: v } : null
                  })()
                : null
            }
            look={look}
            onPointerDown={onDown(s.id)}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onCancel}
          />
        )
      })}
      {held && pouringInto && (
        <mesh
          position={[pouringInto.x * MM, (rimY(pouringInto.spec) + 1.5) * MM, pouringInto.z * MM]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry
            args={[(pourZone(pouringInto).radius - 6) * MM, pourZone(pouringInto).radius * MM, 48]}
          />
          <meshBasicMaterial
            color="#ffcb4a"
            transparent
            opacity={0.55}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      )}
    </>
  )
}

/** A held source: its pose, the mouth its stream falls into, and whether liquid flows. */
type HeldSource = HeldPose & { id: string; target: string | null; streaming: boolean }

/** A hand-poured stream keeps falling this long after the source is tipped back, ms. */
const STREAM_TAIL_MS = 150

/**
 * A source standing at home, or held and tipped by the student (eased, never jumping).
 * Held past the pour angle, a stream leaves the lowest point of its lip and falls into
 * the mouth below it or onto the tray, ending with a short tail (P8-198). A tap or button
 * pour plays the scripted lift, pour and return instead. Its liquid stays level as it
 * tips and drops by what the engine says it poured, on the receiving cup's timing.
 */
function SourceItem({
  source,
  home,
  pose,
  volumeMl,
  into,
  chosen,
  event,
  destination,
  look,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: {
  source: BenchSource
  home: [number, number]
  pose: HeldSource | null
  /** The liquid drawn in it, mL (`sourceVolume`). */
  volumeMl: number
  /** Where a held source's stream falls (null: onto the tray). */
  into: { x: number; z: number; vessel: BenchVessel } | null
  chosen: boolean
  event: BenchEvent | null
  destination: { x: number; z: number; vessel: BenchVessel } | null
  look: ItemLook
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void
  onPointerMove: (e: ThreeEvent<PointerEvent>) => void
  onPointerUp: (e: ThreeEvent<PointerEvent>) => void
  onPointerCancel: (e: ThreeEvent<PointerEvent>) => void
}) {
  const item = source.item ?? 'bottle'
  const spec = CATALOG[item]
  const pivot = itemHeight(spec) / 2
  const lip = mouthRadius(spec)
  const outer = useRef<Group>(null)
  const tip = useRef<Group>(null)
  const goalQ = useMemo(() => new Quaternion(), [])
  const clock = useEventClock(event?.seq, look.still)
  const from = useMemo(() => new Vector3(), [])
  const to = useMemo(() => new Vector3(), [])
  const [flowing, setFlowing] = useState(false)
  // A hand-poured stream: when it started, and when it stopped (for the tail).
  const hand = useRef({ on: false, start: 0, stop: -Infinity })
  const handStream = !!pose?.streaming && fallsIn(source.action) && !look.still
  useFrame((st, dt) => {
    if (!outer.current || !tip.current) return
    const elapsed = clock()
    const now = performance.now()
    const scripted =
      !pose &&
      !!event &&
      !!destination &&
      !byHand(event) &&
      fallsIn(event.action) &&
      !look.still &&
      elapsed < POUR_LIFT_MS + POUR_FLOW_MS + POUR_RETURN_MS
    const weight = scripted ? pourPoseWeight(elapsed) : 0
    const dx = (destination?.x ?? home[0]) - home[0]
    const dz = (destination?.z ?? home[1]) - home[1]
    const length = Math.hypot(dx, dz) || 1
    const dir = pose?.dir ?? { x: dx / length, z: dz / length }
    const angle = (105 * Math.PI) / 180
    const target: [number, number, number] = pose
      ? [pose.x * MM, (pose.y + pivot) * MM, pose.z * MM]
      : destination && scripted
        ? [
            (home[0] + (destination.x - dir.x * Math.sin(angle) * pivot - home[0]) * weight) * MM,
            // Hung clear of the rim, as a hand pour is: never into the cup (B-194).
            (pivot +
              (heldMiddleY(spec, 105, rimY(CATALOG[destination.vessel.item])) - pivot) * weight) *
              MM,
            (home[1] + (destination.z - dir.z * Math.sin(angle) * pivot - home[1]) * weight) * MM,
          ]
        : [home[0] * MM, pivot * MM, home[1] * MM]
    tiltQuaternion(dir.x, dir.z, pose?.tilt ?? 105 * weight, goalQ)
    // The hand-poured stream and its tail.
    const h = hand.current
    if (handStream && !h.on) Object.assign(h, { on: true, start: now })
    if (!handStream && h.on) Object.assign(h, { on: false, stop: now })
    const tail = !h.on && now - h.stop < STREAM_TAIL_MS
    const show =
      h.on ||
      tail ||
      (scripted &&
        !!source.liquid &&
        elapsed >= POUR_LIFT_MS &&
        elapsed < POUR_LIFT_MS + POUR_FLOW_MS)
    if (show !== flowing) setFlowing(show)
    if (look.still) {
      outer.current.position.set(...target)
      tip.current.quaternion.copy(goalQ)
    } else if (scripted) {
      // The scripted pose is already eased by its timeline. Do not filter it again:
      // under slow rendering that lag can leave the mouth behind the stream.
      outer.current.position.set(...target)
      tip.current.quaternion.copy(goalQ)
    } else {
      const moved = easing.damp3(outer.current.position, target, pose ? 0.035 : 0.16, dt)
      const turned = easing.dampQ(tip.current.quaternion, goalQ, pose ? 0.04 : 0.14, dt)
      if (moved || turned) st.invalidate()
    }
    if (scripted || h.on || tail) st.invalidate()
    if (!show) return
    if (pose || tail) {
      // From the lowest point of the lip, down into the mouth below or onto the tray.
      from
        .set(dir.x * lip * MM, pivot * MM, dir.z * lip * MM)
        .applyQuaternion(tip.current.quaternion)
      if (into) {
        const v = into.vessel
        const pending =
          event && event.vessel === v.id
            ? event.addedMl * (1 - transferProgress(elapsed, event))
            : 0
        to.set(
          into.x * MM - outer.current.position.x,
          streamEndY(CATALOG[v.item], v.volumeMl - pending, v.cover) * MM -
            outer.current.position.y,
          into.z * MM - outer.current.position.z,
        )
      } else to.set(from.x, -outer.current.position.y, from.z)
      return
    }
    from.set(0, pivot * MM, 0).applyQuaternion(tip.current.quaternion)
    if (destination && event) {
      const v = destination.vessel
      const amount = Math.max(
        0,
        v.volumeMl - event.addedMl * (1 - transferProgress(elapsed, event)),
      )
      to.set(
        destination.x * MM - outer.current.position.x,
        streamEndY(CATALOG[v.item], amount, v.cover) * MM - outer.current.position.y,
        destination.z * MM - outer.current.position.z,
      )
    }
  })
  const strength = () => {
    const h = hand.current
    const now = performance.now()
    if (h.on) return Math.min(1, (now - h.start) / 100)
    if (now - h.stop < STREAM_TAIL_MS) return 1 - (now - h.stop) / STREAM_TAIL_MS
    return Math.min(
      1,
      Math.max(0, (clock() - POUR_LIFT_MS) / 100),
      Math.max(0, (POUR_LIFT_MS + POUR_FLOW_MS - clock()) / 140),
    )
  }
  return (
    <group
      ref={outer}
      position={[home[0] * MM, pivot * MM, home[1] * MM]}
      userData={{ bench: { kind: 'bottle', id: source.id } }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      {/* Tip about the middle so the spout swings over the target. */}
      <group ref={tip}>
        <group position={[0, -pivot * MM, 0]}>
          <ItemShell item={item} look={look} outline={chosen && !pose ? 'chosen' : null} />
          {source.liquid && spec.capacityMl > 0 && spec.receives && (
            <Liquid3D
              item={item}
              volumeMl={volumeMl}
              liquid={source.liquid}
              event={event}
              look={look}
            />
          )}
        </group>
      </group>
      {flowing && (
        <PourStream
          from={from}
          to={to}
          color={rgbColor(source.liquid?.rgb ?? [207, 232, 255]).multiplyScalar(0.72)}
          opacity={source.liquid?.opacity ?? 0.5}
          prominent
          look={streamLook(source.action)}
          strength={strength}
        />
      )}
    </group>
  )
}
