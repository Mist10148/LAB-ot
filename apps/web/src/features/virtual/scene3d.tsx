/**
 * The 3D bench's scene (P5, P8-19, P8-23): procedural apparatus (no model files), the
 * source bottles you can drag and tilt to pour, and the drag logic shared by mouse,
 * touch and AR. Lazy-loaded with the rest of three.js.
 * Spec: docs/plans/bench-modes-graphics-ar.md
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
import {
  Color,
  DoubleSide,
  Matrix4,
  Plane,
  Quaternion,
  Ray,
  Vector3,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
} from 'three'
import type { Quality } from '@/lib/graphics'
import { isTap as isTapPx, pours, tiltFor, TAP_SLOP_PX } from '@/lib/gestures'
import { Label3D } from './Label3D'
import type { BenchPour, BenchSource } from './bench-shared'

/** A cup as the scene draws it (rebuilt from the catalog in P8-31). */
export interface BenchCup {
  id: string
  label: string
  color: string
  colorName?: string | null
}

/** Quality for the scene's meshes (segments, glass, labels, animations). */
export const QualityContext = createContext<Quality | null>(null)
const useQuality = () => useContext(QualityContext)!

/** Tray layout in metres. */
export const CUP_SPACING = 0.09
const BOTTLE_SPACING = 0.07
const BOTTLE_Z = 0.1
/** Height a dragged bottle is lifted to (its base), above the cup rims. */
const LIFT = 0.1
/** Within this distance (bottle centre to target, metres) the bottle starts to tilt. */
const REACH = 0.09
const BOTTLE_H = 0.09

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
  const controls = useThree((s) => s.controls) as {
    target: Vector3
    update: () => void
  } | null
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

function Liquid({ color }: { color: string }) {
  const q = useQuality()
  const ref = useRef<Mesh>(null)
  const target = useMemo(() => new Color(color), [color])
  // The material starts at the first colour only: binding `color` as a prop would set
  // every new colour at once and leave the fade nothing to do (B-109).
  const [initial] = useState(color)
  useKick(color)
  useFrame((state, dt) => {
    const mat = ref.current?.material as MeshStandardMaterial | undefined
    if (!mat) return
    if (!q.animations) return void mat.color.copy(target)
    mat.color.lerp(target, Math.min(1, dt * 3))
    const d =
      Math.abs(mat.color.r - target.r) +
      Math.abs(mat.color.g - target.g) +
      Math.abs(mat.color.b - target.b)
    if (d > 0.003) state.invalidate()
  })
  return (
    <mesh ref={ref} position={[0, 0.03, 0]}>
      <cylinderGeometry args={[0.029, 0.025, 0.05, q.segments]} />
      <meshStandardMaterial color={initial} transparent opacity={0.88} roughness={0.18} />
    </mesh>
  )
}

function Cup({
  cup,
  x,
  selected,
  target,
  onClick,
}: {
  cup: BenchCup
  x: number
  selected: boolean
  /** A dragged bottle is over this cup. */
  target: boolean
  onClick?: () => void
}) {
  const q = useQuality()
  const glassColor = target ? '#fbbf24' : selected ? '#fde68a' : '#e8f4ff'
  return (
    <group
      position={[x, 0, 0]}
      userData={{ bench: { kind: 'cup', id: cup.id } }}
      onClick={onClick && ((e) => isTap(e) && onClick())}
    >
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.034, 0.028, 0.08, q.segments, 1, true]} />
        {q.glass === 'physical' ? (
          <meshPhysicalMaterial
            color={glassColor}
            transparent
            opacity={target ? 0.45 : 0.28}
            roughness={0.12}
            side={DoubleSide}
          />
        ) : (
          <meshStandardMaterial
            color={glassColor}
            transparent
            opacity={target ? 0.5 : 0.3}
            side={DoubleSide}
          />
        )}
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.034, target ? 0.003 : 0.0018, 6, q.segments]} />
        <meshStandardMaterial
          color={target ? '#f59e0b' : selected ? '#fbbf24' : '#f8fafc'}
          roughness={0.2}
        />
      </mesh>
      <mesh position={[0, 0.002, 0]}>
        <cylinderGeometry args={[0.028, 0.028, 0.004, q.segments]} />
        <meshStandardMaterial color="#f1f5f9" transparent opacity={0.55} />
      </mesh>
      {cup.colorName && <Liquid color={cup.color} />}
      {q.labels3d && (
        <Label3D text={cup.label} position={[0, 0.11, 0]} highlight={selected || target} />
      )}
    </group>
  )
}

function Balloon({ inflated, target }: { inflated: boolean; target: boolean }) {
  const q = useQuality()
  const ref = useRef<Group>(null)
  useKick(inflated)
  useFrame((state, dt) => {
    const g = ref.current
    if (!g) return
    const goal = inflated ? 1 : 0.25
    if (!q.animations) return void g.scale.setScalar(goal)
    const s = g.scale.x + (goal - g.scale.x) * Math.min(1, dt * 1.5)
    g.scale.setScalar(s)
    if (Math.abs(goal - s) > 0.002) state.invalidate()
  })
  return (
    <group>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.03, 0.035, 0.12, q.segments]} />
        <meshStandardMaterial
          color={target ? '#fbbf24' : '#bae6fd'}
          transparent
          opacity={target ? 0.7 : 0.5}
        />
      </mesh>
      <group ref={ref} position={[0, 0.17, 0]} scale={0.25}>
        <mesh>
          <sphereGeometry args={[0.07, q.segments, Math.max(8, Math.round(q.segments * 0.75))]} />
          <meshStandardMaterial color="#ef4444" />
        </mesh>
      </group>
    </group>
  )
}

/** A source bottle: body, shoulder and neck, drawn upright from its base. */
function Bottle({ chosen, tint }: { chosen: boolean; tint: string }) {
  const q = useQuality()
  const seg = Math.max(8, Math.round(q.segments * 0.75))
  return (
    <>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.016, 0.016, 0.06, seg]} />
        <meshStandardMaterial color={tint} transparent opacity={0.75} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.067, 0]}>
        <cylinderGeometry args={[0.006, 0.016, 0.014, seg]} />
        <meshStandardMaterial color={tint} transparent opacity={0.75} />
      </mesh>
      <mesh position={[0, 0.082, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.016, seg]} />
        <meshStandardMaterial color={chosen ? '#b53418' : '#94a3b8'} />
      </mesh>
      {chosen && (
        <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.019, 0.024, seg]} />
          <meshBasicMaterial color="#b53418" />
        </mesh>
      )}
    </>
  )
}

/** A thin stream from a tilted bottle's mouth down into the target. */
function PourStream({ from, to }: { from: Vector3; to: Vector3 }) {
  const mid = from.clone().add(to).multiplyScalar(0.5)
  const dir = to.clone().sub(from)
  const len = dir.length()
  const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize())
  return (
    <mesh position={mid} quaternion={quat}>
      <cylinderGeometry args={[0.0025, 0.0035, len, 6]} />
      <meshStandardMaterial color="#38bdf8" transparent opacity={0.8} />
    </mesh>
  )
}

/** A colour per source, so bottles are told apart without labels. */
const TINTS = ['#fecaca', '#fde68a', '#bfdbfe', '#bbf7d0', '#e9d5ff', '#fed7aa']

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

interface Drag {
  id: string
  /** Bottle base, in tray coordinates. */
  x: number
  z: number
  tilt: number
  /** Direction the bottle tips (towards its target), in tray xz. */
  ax: number
  az: number
  /** Cup id, null for the balloon bottle, undefined for none. */
  target: string | null | undefined
}

/** Imperative drag API, so AR (which raycasts touches itself) drives the same logic. */
export interface BottleDragApi {
  begin: (sourceId: string) => void
  /** Move the dragged bottle under a world-space ray. */
  move: (worldRay: Ray) => void
  end: () => void
  dragging: () => boolean
}

export function BenchScene({
  cups,
  sources,
  balloon,
  bench,
  interactive,
  dragEnabled,
  onDragChange,
  grabbedPointer,
  apiRef,
  trayRef,
}: {
  cups: BenchCup[]
  sources: BenchSource[]
  balloon?: { inflated: boolean }
  bench: BenchPour
  /** R3F taps and drags act (Direct mode, not inside an AR session). */
  interactive: boolean
  /** Bottles can be dragged (Direct mode, with a liquid in this step). */
  dragEnabled: boolean
  onDragChange: (dragging: boolean) => void
  /** Pointer id a bottle took, so DOM gesture handlers leave it alone. */
  grabbedPointer: { current: number | null }
  apiRef: Ref<BottleDragApi>
  trayRef: { current: Group | null }
}) {
  const invalidate = useThree((s) => s.invalidate)
  // OrbitControls listens on the canvas itself, so React state is too late to stop it:
  // switch it off synchronously while a bottle is held, and restore it after.
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null
  const controlsWere = useRef(true)
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const poured = useRef(new Set<string>())
  const press = useRef<{ id: string; pointerId: number; x: number; y: number } | null>(null)

  const offset = ((cups.length - 1) * CUP_SPACING) / 2
  const cupX = (i: number) => i * CUP_SPACING - offset
  const balloonX = cups.length ? offset + CUP_SPACING : 0
  const bottleOffset = ((sources.length - 1) * BOTTLE_SPACING) / 2
  const homeX = (i: number) => i * BOTTLE_SPACING - bottleOffset
  const targets = useMemo(
    () => [
      ...cups.map((c, i) => ({ id: c.id as string | null, x: cupX(i) })),
      ...(balloon ? [{ id: null, x: balloonX }] : []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- positions follow the cup list
    [cups, balloon, balloonX],
  )

  const set = (d: Drag | null) => {
    dragRef.current = d
    setDrag(d)
    invalidate()
  }

  const key = (target: string | null) => target ?? '__bottle__'

  useImperativeHandle(apiRef, () => ({
    dragging: () => !!dragRef.current,
    begin(id) {
      const i = sources.findIndex((s) => s.id === id)
      if (i < 0) return
      poured.current = new Set()
      bench.setSource(id)
      set({ id, x: homeX(i), z: BOTTLE_Z, tilt: 0, ax: 1, az: 0, target: undefined })
      onDragChange(true)
    },
    move(worldRay) {
      const d = dragRef.current
      const tray = trayRef.current
      if (!d || !tray) return
      // Into tray coordinates (the tray may be moved, turned and scaled in AR).
      const local = worldRay.clone().applyMatrix4(new Matrix4().copy(tray.matrixWorld).invert())
      const hit = local.intersectPlane(new Plane(new Vector3(0, 1, 0), -LIFT), new Vector3())
      if (!hit) return
      const x = Math.max(-0.3, Math.min(0.3, hit.x))
      const z = Math.max(-0.14, Math.min(0.16, hit.z))
      let best: { id: string | null; dist: number; dx: number; dz: number } | null = null
      for (const t of targets) {
        const dx = t.x - x
        const dz = 0 - z
        const dist = Math.hypot(dx, dz)
        if (!best || dist < best.dist) best = { id: t.id, dist, dx, dz }
      }
      const tilt = best ? tiltFor(best.dist, REACH) : 0
      const target = best && tilt > 0 ? best.id : undefined
      // Right over a target the direction is undefined: keep the last one.
      const len = best ? Math.hypot(best.dx, best.dz) : 0
      const dir =
        len > 1e-4 && best ? { ax: best.dx / len, az: best.dz / len } : { ax: d.ax, az: d.az }
      // Tilt past the threshold over a target pours once per target per drag.
      if (target !== undefined && pours(tilt) && !poured.current.has(key(target))) {
        poured.current.add(key(target))
        bench.pour(target, d.id)
      }
      set({
        ...d,
        x,
        z,
        tilt,
        ...dir,
        target,
      })
    },
    end() {
      const d = dragRef.current
      // Letting go over a target that the bottle was leaning into also pours.
      if (d && d.target !== undefined && d.tilt > 0 && !poured.current.has(key(d.target)))
        bench.pour(d.target, d.id)
      set(null)
      onDragChange(false)
    },
  }))
  // Read lazily: the handle is attached after the first commit.
  const getApi = () => (apiRef as { current: BottleDragApi | null }).current

  // R3F pointer handlers for bottles (mouse/touch on the canvas; AR uses the API directly).
  const onDown = (id: string) => (e: ThreeEvent<PointerEvent>) => {
    if (!interactive) return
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
    }
    ;(e.target as unknown as Element).setPointerCapture?.(e.pointerId)
  }
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const p = press.current
    const api = getApi()
    if (!p || p.pointerId !== e.pointerId || !api) return
    if (!api.dragging()) {
      if (!dragEnabled) return
      if (isTapPx(e.nativeEvent.clientX - p.x, e.nativeEvent.clientY - p.y)) return
      api.begin(p.id)
    }
    api.move(e.ray)
  }
  const onUp = (e: ThreeEvent<PointerEvent>) => {
    const p = press.current
    if (!p || p.pointerId !== e.pointerId) return
    e.stopPropagation()
    ;(e.target as unknown as Element).releasePointerCapture?.(e.pointerId)
    const api = getApi()
    if (api?.dragging()) api.end()
    else bench.setSource(p.id) // a tap chooses the bottle (tap-to-pour)
    press.current = null
    grabbedPointer.current = null
    if (controls) controls.enabled = controlsWere.current
  }

  // Where the dragged bottle's mouth is, for the stream.
  let stream: { from: Vector3; to: Vector3 } | null = null
  const tiltQuat = new Quaternion()
  if (drag) {
    tiltQuaternion(drag.ax, drag.az, drag.tilt, tiltQuat)
    if (drag.target !== undefined && pours(drag.tilt)) {
      const centre = new Vector3(drag.x, LIFT + BOTTLE_H / 2, drag.z)
      const from = centre.clone().add(new Vector3(0, BOTTLE_H / 2, 0).applyQuaternion(tiltQuat))
      const tx = targets.find((t) => t.id === drag.target)?.x ?? drag.x
      stream = { from, to: new Vector3(tx, drag.target === null ? 0.12 : 0.06, 0) }
    }
  }

  return (
    <>
      {cups.map((c, i) => (
        <Cup
          key={c.id}
          cup={c}
          x={cupX(i)}
          selected={bench.lastCup === c.id}
          target={drag?.target === c.id}
          onClick={interactive ? () => bench.pour(c.id) : undefined}
        />
      ))}
      {balloon && (
        <group
          position={[balloonX, 0, 0]}
          userData={{ bench: { kind: 'balloon' } }}
          onClick={interactive ? (e) => isTap(e) && bench.pour(null) : undefined}
        >
          <Balloon inflated={balloon.inflated} target={drag?.target === null} />
        </group>
      )}
      {sources.map((s, i) => {
        const dragging = drag?.id === s.id
        return (
          <group
            key={s.id}
            userData={{ bench: { kind: 'bottle', id: s.id } }}
            position={dragging ? [drag.x, LIFT, drag.z] : [homeX(i), 0, BOTTLE_Z]}
            onPointerDown={onDown(s.id)}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            {/* Tilt about the bottle's middle so the mouth swings over the cup. */}
            <group position={[0, BOTTLE_H / 2, 0]} quaternion={dragging ? tiltQuat : undefined}>
              <group position={[0, -BOTTLE_H / 2, 0]}>
                <Bottle chosen={bench.source === s.id} tint={TINTS[i % TINTS.length]} />
              </group>
            </group>
          </group>
        )
      })}
      {stream && <PourStream from={stream.from} to={stream.to} />}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0.02]}>
        <planeGeometry args={[0.6, 0.34]} />
        <meshStandardMaterial color="#fff7ed" transparent opacity={0.18} />
      </mesh>
    </>
  )
}
