/**
 * Catalog items in 3D (P8-31, P8-32): the wall spun from the real outline, the liquid
 * inside at the height its volume reaches (with a meniscus), fading to the engine's
 * colour on the reaction's timing, and the liquid in a tipped bottle kept level by a
 * world-space clipping plane. Spec: docs/BENCH-ART.md §7, §8
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  CanvasTexture,
  Color,
  Plane,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Mesh,
  type MeshStandardMaterial,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import type { LiquidState } from '@/features/bench/liquids'
import { innerRadiusAt, levelForVolume, outerRadiusAt, rimY } from '@/features/bench/profile'
import type { ReactionEvent } from '@/features/rules/reactions'
import { eventPhase, useEventClock } from './effects3d'
import { capGeometry, liquidGeometry, MM, skinGeometry, wallGeometry } from './geometry'
import { surfaceHeight, surfaceRing } from '@/features/bench/restPose'
import { makeLiquidMaterial, ORDER, useGlassMaterials } from './materials3d'
import { transferProgress } from './pourTiming'

export interface ItemLook {
  segments: number
  /** Real glass (High) or the fake see-through look (Low, Medium). */
  realistic: boolean
  /**
   * High-poly where real glass can't refract a backdrop (AR, the camera overlay): clear,
   * glossy glass with reflections and a fresnel edge instead (P8-56).
   */
  clear?: boolean
  still: boolean
}

// Keep the catalog shell on screen while loading and on any fetch or parse failure.
// Cache the immutable geometry; each instance continues to use the bench glass materials.
const propLoads = new Map<ItemId, Promise<BufferGeometry>>()
function loadProp(item: ItemId): Promise<BufferGeometry> {
  let load = propLoads.get(item)
  if (!load) {
    load = new GLTFLoader()
      .loadAsync(`${import.meta.env.BASE_URL}bench/${item}.glb`)
      .then((gltf) => {
        gltf.scene.updateMatrixWorld(true)
        let geometry: BufferGeometry | undefined
        gltf.scene.traverse((object) => {
          const mesh = object as Mesh
          if (!geometry && mesh.isMesh)
            geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
        })
        if (!geometry) throw new Error(`Empty bench asset: ${item}`)
        return geometry
      })
    propLoads.set(item, load)
  }
  return load
}

function useProp(item: ItemId, enabled: boolean) {
  const [asset, setAsset] = useState<{ item: ItemId; geometry: BufferGeometry } | null>(null)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    if (!enabled || (item !== 'cup' && item !== 'bottle')) return
    let active = true
    loadProp(item).then(
      (geometry) => {
        if (active) {
          setAsset({ item, geometry })
          invalidate()
        }
      },
      () => {
        /* The procedural shell remains available offline and on errors. */
      },
    )
    return () => {
      active = false
    }
  }, [item, enabled, invalidate])
  return enabled && asset?.item === item ? asset.geometry : null
}

/** An item's wall in the fixed draw order (BENCH-ART §8), with an optional glow. */
export function ItemShell({
  item,
  look,
  outline,
}: {
  item: ItemId
  look: ItemLook
  /** A sun-coloured glow (drop target) or a coral one (chosen). */
  outline?: 'target' | 'chosen' | null
}) {
  const spec = CATALOG[item]
  const asset = useProp(item, look.segments > 16)
  const wall = asset ?? wallGeometry(item, look.segments)
  const skin = asset ?? skinGeometry(item, look.segments)
  const mats = useGlassMaterials(spec.surface, look.realistic, !!look.clear)
  const opaque = spec.surface === 'steel' || spec.surface === 'latex'
  return (
    <group>
      {opaque ? (
        <mesh geometry={wall} material={mats.body} />
      ) : look.realistic ? (
        <>
          <mesh geometry={wall} material={mats.body} />
          <mesh geometry={skin} material={mats.front} renderOrder={ORDER.front} />
        </>
      ) : (
        <>
          <mesh geometry={wall} material={mats.back!} renderOrder={ORDER.back} />
          <mesh geometry={skin} material={mats.front} renderOrder={ORDER.front} />
        </>
      )}
      {spec.handle && <SpoonHandle item={item} />}
      {outline && <SelectionGlow item={item} kind={outline} />}
    </group>
  )
}

/** A spoon's handle: a flat strip rising gently from the bowl's rim. */
function SpoonHandle({ item }: { item: ItemId }) {
  const spec = CATALOG[item]
  const h = spec.handle!
  const rim = rimY(spec)
  const start = outerRadiusAt(spec, rim) * (spec.stretchX ?? 1)
  const a = (12 * Math.PI) / 180
  const cx = (start + (Math.cos(a) * h.length) / 2) * MM
  const cy = (rim + (Math.sin(a) * h.length) / 2) * MM
  return (
    <mesh position={[cx, cy, 0]} rotation={[0, 0, a]}>
      <boxGeometry args={[h.length * MM, h.thickness * MM, h.width * MM]} />
      <meshStandardMaterial color="#c9d1d8" metalness={0.85} roughness={0.28} />
    </mesh>
  )
}

let glowTexture: CanvasTexture | null = null
/** A soft ring, drawn once: the glow under a chosen or targeted item. */
function ringTexture() {
  if (glowTexture) return glowTexture
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 30, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.55, 'rgba(255,255,255,0.95)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  glowTexture = new CanvasTexture(c)
  return glowTexture
}

/**
 * A gentle glow for the chosen item (coral) or the drop target (sun yellow): a soft ring
 * on the tray around the base, plus a bright ring on a target's rim (BENCH-ART §9).
 * Flat rings, so they never show through glass the way a silhouette outline would.
 */
export function SelectionGlow({ item, kind }: { item: ItemId; kind: 'target' | 'chosen' }) {
  const spec = CATALOG[item]
  const r = Math.max(spec.footprint, 14)
  const color = kind === 'target' ? '#ffb420' : '#f2592a'
  const rimR = outerRadiusAt(spec, rimY(spec))
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0012, 0]} renderOrder={ORDER.back}>
        <planeGeometry args={[r * 2.9 * MM, r * 2.9 * MM]} />
        <meshBasicMaterial
          map={ringTexture()}
          color={color}
          transparent
          opacity={0.85}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {kind === 'target' && spec.receives && (
        <mesh
          position={[0, (rimY(spec) + spec.lip) * MM, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          renderOrder={ORDER.front}
        >
          <torusGeometry args={[rimR * MM, 1.6 * MM, 8, 48]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      )}
    </>
  )
}

/**
 * The liquid in a vessel: level from the volume, colour from the table, both easing to
 * the engine's result on the event's timing (BENCH-ART §9).
 */
export function Liquid3D({
  item,
  volumeMl,
  liquid,
  event,
  look,
}: {
  item: ItemId
  volumeMl: number
  liquid: LiquidState | null
  /** The engine's last event for this vessel, if any. */
  event?: (ReactionEvent & { seq: number }) | null
  look: ItemLook
}) {
  const spec = CATALOG[item]
  const ref = useRef<Mesh>(null)
  const clock = useEventClock(event?.seq, look.still)
  const invalidate = useThree((s) => s.invalidate)
  const target = useMemo(() => levelForVolume(spec, volumeMl), [spec, volumeMl])
  const color = useMemo(
    () =>
      liquid
        ? new Color().setRGB(liquid.rgb[0] / 255, liquid.rgb[1] / 255, liquid.rgb[2] / 255, 'srgb')
        : null,
    [liquid],
  )
  const material = useMemo(
    () =>
      makeLiquidMaterial(
        liquid?.rgb ?? [255, 255, 255],
        liquid?.opacity ?? 0.3,
        liquid?.turbidity ?? 0,
      ),
    // The material is made once; colour and opacity then ease in the frame loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  useEffect(() => () => material.dispose(), [material])
  const state = useRef({
    level: target,
    from: target,
    shownLevel: -1,
    fromColor: color?.clone() ?? new Color(1, 1, 1),
    /** Leaning: drawn full to the brim and cut by a level plane (B-173). */
    tilted: false,
    capUp: new Vector3(0, 1, 0),
    capMl: -1,
    previous: new Vector3(),
    slosh: new Vector3(),
    sampled: false,
  })
  const gl = useThree((s) => s.gl)
  const capRef = useRef<Mesh>(null)
  const brim = useMemo(() => liquidGeometry(spec, rimY(spec), look.segments), [spec, look.segments])
  const plane = useMemo(() => new Plane(new Vector3(0, -1, 0), 0), [])
  useEffect(() => () => brim?.dispose(), [brim])
  // A new target: ease from where the surface is now.
  useEffect(() => {
    state.current.from = state.current.level
    state.current.fromColor =
      (ref.current?.material as MeshStandardMaterial | undefined)?.color.clone() ??
      color?.clone() ??
      new Color()
    invalidate()
  }, [target, color, invalidate])
  useFrame((st, delta) => {
    const mesh = ref.current
    if (!mesh) return
    const s = state.current
    // Which way is up in the item's own frame: leaning, the surface stays level (B-173).
    mesh.updateWorldMatrix(true, false)
    mesh.getWorldPosition(positionTmp)
    const dt = Math.max(1 / 120, Math.min(delta, 0.05))
    if (!s.sampled) {
      s.previous.copy(positionTmp)
      s.sampled = true
    }
    // A small lag in the surface follows lateral movement, then damps to level.
    // Clamp both speed and slope so a missed frame cannot throw liquid out of the vessel.
    const sx = look.still
      ? 0
      : Math.max(-0.08, Math.min(0.08, (-(positionTmp.x - s.previous.x) / dt) * 0.2))
    const sz = look.still
      ? 0
      : Math.max(-0.08, Math.min(0.08, (-(positionTmp.z - s.previous.z) / dt) * 0.2))
    s.previous.copy(positionTmp)
    const blend = look.still ? 1 : 1 - Math.exp(-8 * dt)
    s.slosh.x += (sx - s.slosh.x) * blend
    s.slosh.z += (sz - s.slosh.z) * blend
    if (
      !look.still &&
      (Math.abs(s.slosh.x) + Math.abs(s.slosh.z) > 0.001 || Math.abs(sx) + Math.abs(sz) > 0.001)
    )
      st.invalidate()
    normalTmp.set(s.slosh.x, 1, s.slosh.z).normalize()
    mesh.getWorldQuaternion(qTmp)
    const up = upTmp.copy(normalTmp).applyQuaternion(qTmp.invert())
    const lean = up.y < LEVEL_COS && volumeMl > 0 && !!brim
    if (lean) {
      gl.localClippingEnabled = true
      if (!s.tilted || mesh.geometry !== brim) {
        s.tilted = true
        mesh.geometry = brim
        mesh.visible = true
        ;(mesh.material as MeshStandardMaterial).clippingPlanes = [plane]
        s.capMl = -1
      }
      const deg = (Math.acos(Math.max(-1, Math.min(1, up.y))) * 180) / Math.PI
      const lvl = surfaceHeight(item, volumeMl, deg)
      // The plane a hair above the surface, so the cap is never cut by it.
      pTmp
        .copy(up)
        .multiplyScalar((lvl + 0.15) * MM)
        .applyMatrix4(mesh.matrixWorld)
      plane.setFromNormalAndCoplanarPoint(normalTmp.negate(), pTmp)
      const cap = capRef.current
      if (cap && (s.capMl !== volumeMl || s.capUp.distanceToSquared(up) > 1e-5)) {
        s.capMl = volumeMl
        s.capUp.copy(up)
        const ring = surfaceRing(item, volumeMl, up, look.segments)
        const old = cap.geometry as BufferGeometry | undefined
        if (ring.length >= 3) {
          cap.geometry = capGeometry(ring, up)
          cap.visible = true
        } else cap.visible = false
        old?.dispose()
      }
    } else if (s.tilted) {
      // Upright again: back to the level-from-volume lathe.
      s.tilted = false
      ;(mesh.material as MeshStandardMaterial).clippingPlanes = null
      s.shownLevel = -1
      if (capRef.current) capRef.current.visible = false
    }
    const timing =
      event && !look.still
        ? event
        : { timing: { delayMs: 0, durationMs: look.still ? 0 : 500, settleMs: 0 } }
    const p = eventPhase(timing, clock())
    const k = look.still ? 1 : p.main * p.main * (3 - 2 * p.main)
    // The level rises with the pour (it starts at once); the colour waits for the delay.
    const pourK = look.still ? 1 : event ? transferProgress(clock()) : Math.min(1, clock() / 500)
    s.level = s.from + (target - s.from) * pourK
    if (!s.tilted && Math.abs(s.level - s.shownLevel) > 0.15) {
      s.shownLevel = s.level
      const g = liquidGeometry(spec, s.level, look.segments)
      const old = mesh.geometry as BufferGeometry
      if (g) {
        mesh.geometry = g
        mesh.visible = true
      } else mesh.visible = false
      // The brim geometry is kept for the next lean.
      if (old && old !== brim) old.dispose()
    }
    const mat = mesh.material as MeshStandardMaterial
    if (color) mat.color.copy(s.fromColor).lerp(color, k)
    mat.opacity = Math.min(1, (liquid?.opacity ?? 0.3) + (liquid?.turbidity ?? 0) * 0.25)
    mat.transparent = mat.opacity < 0.999
    if (!look.still && (pourK < 1 || !p.done)) st.invalidate()
  })
  // The mesh comes and goes with the liquid (a tipped cup keeps none). A new mesh starts
  // with no geometry, so build it on the next frame even when the level is unchanged
  // (B-138: a cup stood back up looked empty), and free the last geometry on the way out.
  const meshRef = useCallback(
    (mesh: Mesh | null) => {
      if (mesh) {
        state.current.shownLevel = -1
        state.current.tilted = false
        invalidate()
      } else if (ref.current && ref.current.geometry !== brim) ref.current.geometry.dispose()
      ref.current = mesh
    },
    [invalidate, brim],
  )
  if (!liquid) return null
  return (
    <>
      <mesh ref={meshRef} material={material} renderOrder={ORDER.liquid} visible={false} />
      <mesh ref={capRef} material={material} renderOrder={ORDER.liquid} visible={false} />
    </>
  )
}

const tmp = new Vector3()
const qTmp = new Quaternion()
const upTmp = new Vector3()
const pTmp = new Vector3()
const positionTmp = new Vector3()
const normalTmp = new Vector3()
/** Leaning more than 1.5° from upright: the liquid is drawn with a level surface. */
const LEVEL_COS = Math.cos((1.5 * Math.PI) / 180)

/**
 * The liquid in a source item. Its geometry fills the inside to the rim and a plane in
 * world space cuts it at the surface, so the surface stays level when the item tips
 * (BENCH-ART §7). `fill` is the share of the capacity it holds.
 */
export function SourceLiquid({
  item,
  liquid,
  fill,
  segments,
  event,
  still,
}: {
  item: ItemId
  liquid: LiquidState
  fill: number
  segments: number
  event?: (ReactionEvent & { seq: number }) | null
  still: boolean
}) {
  const spec = CATALOG[item]
  const ref = useRef<Mesh>(null)
  const gl = useThree((s) => s.gl)
  const plane = useMemo(() => new Plane(new Vector3(0, -1, 0), 0), [])
  const clock = useEventClock(event?.seq, still)
  const transferred = useRef({ total: 0, from: 0, seq: -1 })
  const motion = useRef({ previous: new Vector3(), slope: new Vector3(), sampled: false })
  useEffect(() => {
    if (event && transferred.current.seq !== event.seq) {
      transferred.current.seq = event.seq
      transferred.current.from = transferred.current.total
      transferred.current.total += Math.max(0, event.addedMl)
    }
  }, [event])
  const geometry = useMemo(() => liquidGeometry(spec, rimY(spec) - 1, segments), [spec, segments])
  const material = useMemo(() => {
    const m = makeLiquidMaterial(liquid.rgb, liquid.opacity, liquid.turbidity)
    m.clippingPlanes = [plane]
    return m
  }, [liquid, plane])
  useEffect(() => {
    gl.localClippingEnabled = true
  }, [gl])
  useEffect(
    () => () => {
      material.dispose()
      geometry?.dispose()
    },
    [material, geometry],
  )
  useFrame((state, delta) => {
    const mesh = ref.current
    if (!mesh) return
    // The surface: the item's axis at the fill height, in world space; keep below it.
    mesh.updateWorldMatrix(true, false)
    const progress = still ? 1 : event ? transferProgress(clock()) : 1
    const removed =
      transferred.current.from + (transferred.current.total - transferred.current.from) * progress
    const level = levelForVolume(spec, Math.max(0, spec.capacityMl * fill - removed))
    mesh.getWorldPosition(positionTmp)
    const s = motion.current
    if (!s.sampled) {
      s.previous.copy(positionTmp)
      s.sampled = true
    }
    const dt = Math.max(1 / 120, Math.min(delta, 0.05))
    const sx = still
      ? 0
      : Math.max(-0.08, Math.min(0.08, (-(positionTmp.x - s.previous.x) / dt) * 0.2))
    const sz = still
      ? 0
      : Math.max(-0.08, Math.min(0.08, (-(positionTmp.z - s.previous.z) / dt) * 0.2))
    s.previous.copy(positionTmp)
    const blend = still ? 1 : 1 - Math.exp(-8 * dt)
    s.slope.x += (sx - s.slope.x) * blend
    s.slope.z += (sz - s.slope.z) * blend
    tmp.set(0, level * MM, 0).applyMatrix4(mesh.matrixWorld)
    plane.setFromNormalAndCoplanarPoint(normalTmp.set(-s.slope.x, -1, -s.slope.z).normalize(), tmp)
    if (!still && ((event && progress < 1) || Math.abs(s.slope.x) + Math.abs(s.slope.z) > 0.001))
      state.invalidate()
  })
  if (!geometry || spec.capacityMl <= 0) return null
  return <mesh ref={ref} geometry={geometry} material={material} renderOrder={ORDER.liquid} />
}

/** Radius of the liquid inside an item at a height, mm (effects stay inside the glass). */
export const liquidRadiusAt = (item: ItemId, y: number) =>
  Math.max(0, innerRadiusAt(CATALOG[item], y) - 0.6)
