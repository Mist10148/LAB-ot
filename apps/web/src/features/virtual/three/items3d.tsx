/**
 * Catalog items in 3D (P8-31, P8-32): the wall spun from the real outline, the liquid
 * inside at the height its volume reaches (with a meniscus), fading to the engine's
 * colour on the reaction's timing, and the liquid in a tipped bottle kept level by a
 * world-space clipping plane. Spec: docs/BENCH-ART.md §7, §8
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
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
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import type { LiquidState } from '@/features/bench/liquids'
import {
  innerRadiusAt,
  levelForVolume,
  mouthRadius,
  outerRadiusAt,
  rimY,
} from '@/features/bench/profile'
import { Slosh } from '@/features/bench/slosh'
import type { ReactionEvent } from '@/features/rules/reactions'
import { eventPhase, useEventClock } from './effects3d'
import { capGeometry, liquidGeometry, MM, skinGeometry, wallGeometry } from './geometry'
import { surfaceHeight, surfaceRing } from '@/features/bench/restPose'
import { makeLiquidMaterial, ORDER, RIM_INK, useGlassMaterials } from './materials3d'
import { easeLevel, transferProgress } from './pourTiming'
import type { PourVia } from '@/features/bench/interaction'
import { benchDirectionToWorld, findGravityFrame } from './gravityFrame'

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
// Each model (scripts/build-bench-assets.py) holds "<item>_outer", the outside and rim
// bead, and "<item>_inner", the inside: split so bench-assets.test.ts can check each
// against the catalog. Drawn merged, as wall and skin alike, so the front shine also
// shows the far inside wall and the rim. Geometry only: each instance keeps the bench
// glass materials. Medium uses the lighter "-mid" file.
const MODEL_ITEMS: ReadonlySet<string> = new Set<ItemId>([
  'cup',
  'bottle',
  'jar',
  'beaker',
  'flask',
  'testTube',
  'dropper',
])
const modelLoads = new Map<string, Promise<BufferGeometry>>()

// How many bench models have finished loading, for the tray's one-frame contact shadow:
// it is captured again once a model arrives, not left as the shadow of the stand-in shell.
let modelsLoaded = 0
const modelListeners = new Set<() => void>()
function subscribeModels(listener: () => void) {
  modelListeners.add(listener)
  return () => {
    modelListeners.delete(listener)
  }
}
/** A number that goes up each time a bench model finishes loading. */
export function useBenchModelsLoaded() {
  return useSyncExternalStore(subscribeModels, () => modelsLoaded)
}

function loadModel(file: string): Promise<BufferGeometry> {
  let load = modelLoads.get(file)
  if (!load) {
    load = new GLTFLoader()
      .loadAsync(`${import.meta.env.BASE_URL}bench/${file}.glb`)
      .then((gltf) => {
        gltf.scene.updateMatrixWorld(true)
        const parts: BufferGeometry[] = []
        gltf.scene.traverse((object) => {
          const mesh = object as Mesh
          if (mesh.isMesh && /_(outer|inner)$/.test(mesh.name))
            parts.push(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld))
        })
        const merged = parts.length ? mergeGeometries(parts) : null
        if (!merged) throw new Error(`Empty or mismatched bench model: ${file}`)
        // After every waiting item has swapped its shell for the model (next task).
        setTimeout(() => {
          modelsLoaded++
          modelListeners.forEach((l) => l())
        }, 0)
        return merged
      })
    modelLoads.set(file, load)
  }
  return load
}

/** The model file for a detail level, or null where the procedural shell is drawn (Low). */
export const modelFile = (name: string, segments: number) =>
  segments <= 16 ? null : segments >= 48 ? name : `${name}-mid`

/** A bench model once it has loaded; null while loading, offline or on any failure. */
export function useBenchModel(file: string | null) {
  const [asset, setAsset] = useState<{ file: string; model: BufferGeometry } | null>(null)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    if (!file) return
    let active = true
    loadModel(file).then(
      (model) => {
        if (active) {
          setAsset({ file, model })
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
  }, [file, invalidate])
  return file && asset?.file === file ? asset.model : null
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
  const asset = useBenchModel(MODEL_ITEMS.has(item) ? modelFile(item, look.segments) : null)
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
      {!opaque && <LipRing item={item} segments={look.segments} />}
      {spec.handle && <SpoonHandle item={item} />}
      {outline && <SelectionGlow item={item} kind={outline} />}
    </group>
  )
}

/**
 * A thin dark ring at the rim of see-through items, drawn after the glass: each container
 * keeps an outline on a light tray, in light and dark alike.
 */
function LipRing({ item, segments }: { item: ItemId; segments: number }) {
  const spec = CATALOG[item]
  const open = spec.outer[spec.outer.length - 1][0] > 0.001 && item !== 'balloon'
  if (!open) return null
  const r = outerRadiusAt(spec, rimY(spec))
  return (
    <mesh
      position={[0, rimY(spec) * MM, 0]}
      rotation={[Math.PI / 2, 0, 0]}
      scale={[spec.stretchX ?? 1, 1, 1]}
      renderOrder={ORDER.front}
    >
      <torusGeometry args={[r * MM, 0.45 * MM, 6, Math.max(24, segments * 2)]} />
      <meshBasicMaterial color={RIM_INK} transparent opacity={0.5} depthWrite={false} />
    </mesh>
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
 * A gentle glow for the chosen item (Direction E blue) or the drop target (sun yellow): a soft ring
 * on the tray around the base, plus a bright ring on a target's rim (BENCH-ART §9).
 * Flat rings, so they never show through glass the way a silhouette outline would.
 */
export function SelectionGlow({ item, kind }: { item: ItemId; kind: 'target' | 'chosen' }) {
  const spec = CATALOG[item]
  const r = Math.max(spec.footprint, 14)
  const color = kind === 'target' ? '#ffc83d' : '#2f5bea'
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
  event?: (ReactionEvent & { seq: number; via?: PourVia }) | null
  look: ItemLook
}) {
  const spec = CATALOG[item]
  const ref = useRef<Mesh>(null)
  const clock = useEventClock(event?.seq, look.still)
  const invalidate = useThree((s) => s.invalidate)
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
    /** The volume drawn now, eased from `from` to `volumeMl` on the event's timing. */
    ml: volumeMl,
    from: volumeMl,
    /** The volume being eased to, and how far (0 to 1); progress never goes back (B-192). */
    to: volumeMl,
    k: 1,
    shownMl: -1,
    fromColor: color?.clone() ?? new Color(1, 1, 1),
    /** Leaning: drawn full to the brim and cut by a level plane (B-173). */
    tilted: false,
    capUp: new Vector3(0, 1, 0),
    capMl: -1,
    slosh: new Slosh(),
    /** The steepest the surface may sway without reaching the rim, and for which volume. */
    headroom: 0,
    headMl: -1,
  })
  const gl = useThree((s) => s.gl)
  const capRef = useRef<Mesh>(null)
  const brim = useMemo(() => liquidGeometry(spec, rimY(spec), look.segments), [spec, look.segments])
  const plane = useMemo(() => new Plane(new Vector3(0, -1, 0), 0), [])
  useEffect(() => () => brim?.dispose(), [brim])
  // A new colour: ease from the one drawn now (the level eases in `easeLevel`).
  useEffect(() => {
    state.current.fromColor =
      (ref.current?.material as MeshStandardMaterial | undefined)?.color.clone() ??
      color?.clone() ??
      new Color()
    invalidate()
  }, [volumeMl, color, invalidate])
  useFrame((st, delta) => {
    const mesh = ref.current
    if (!mesh) return
    const s = state.current
    // Which way is up in the item's own frame: leaning, the surface stays level (B-173).
    mesh.updateWorldMatrix(true, false)
    mesh.getWorldPosition(positionTmp)
    // The camera overlay rotates the whole bench to match the printed mat. Gravity
    // follows that bench, rather than the fixed axes of the camera's scene.
    const gravityFrame = findGravityFrame(mesh)
    if (gravityFrame) gravityFrame.worldToLocal(positionTmp)
    const dt = Math.max(1 / 120, Math.min(delta, 0.05))
    if (Math.abs(s.ml - s.headMl) > 0.05) {
      s.headMl = s.ml
      s.headroom = (rimY(spec) - levelForVolume(spec, s.ml)) / Math.max(1, mouthRadius(spec))
    }
    // It sways when carried or knocked and settles (P8-200); never with reduced motion.
    if (look.still) s.slosh.reset()
    else if (s.slosh.step(positionTmp.x, positionTmp.z, dt, s.headroom * 0.8)) st.invalidate()
    normalTmp.set(-s.slosh.x, 1, -s.slosh.z).normalize()
    benchDirectionToWorld(normalTmp, gravityFrame, gravityQTmp)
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
      const lvl = surfaceHeight(item, s.ml, deg)
      // The plane a hair above the surface, so the cap is never cut by it.
      pTmp
        .copy(up)
        .multiplyScalar((lvl + 0.15) * MM)
        .applyMatrix4(mesh.matrixWorld)
      plane.setFromNormalAndCoplanarPoint(normalTmp.negate(), pTmp)
      const cap = capRef.current
      if (cap && (Math.abs(s.capMl - s.ml) > 0.3 || s.capUp.distanceToSquared(up) > 1e-5)) {
        s.capMl = s.ml
        s.capUp.copy(up)
        const ring = surfaceRing(item, s.ml, up, look.segments)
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
      s.shownMl = -1
      if (capRef.current) capRef.current.visible = false
    }
    const timing =
      event && !look.still
        ? event
        : { timing: { delayMs: 0, durationMs: look.still ? 0 : 500, settleMs: 0 } }
    const p = eventPhase(timing, clock())
    const k = look.still ? 1 : p.main * p.main * (3 - 2 * p.main)
    // The level rises with the pour (it starts at once); the colour waits for the delay.
    const pourK = look.still
      ? 1
      : event
        ? transferProgress(clock(), event)
        : Math.min(1, clock() / 500)
    easeLevel(s, volumeMl, pourK)
    if (color && k >= 1) s.fromColor.copy(color)
    if (!s.tilted && Math.abs(s.ml - s.shownMl) > 0.05) {
      s.shownMl = s.ml
      const g = liquidGeometry(spec, levelForVolume(spec, s.ml), look.segments)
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
    if (!look.still && (s.k < 1 || !p.done)) st.invalidate()
  })
  // The mesh comes and goes with the liquid (a tipped cup keeps none). A new mesh starts
  // with no geometry, so build it on the next frame even when the level is unchanged
  // (B-138: a cup stood back up looked empty), and free the last geometry on the way out.
  const meshRef = useCallback(
    (mesh: Mesh | null) => {
      if (mesh) {
        state.current.shownMl = -1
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

const qTmp = new Quaternion()
const gravityQTmp = new Quaternion()
const upTmp = new Vector3()
const pTmp = new Vector3()
const positionTmp = new Vector3()
const normalTmp = new Vector3()
/** Leaning more than 1.5° from upright: the liquid is drawn with a level surface. */
const LEVEL_COS = Math.cos((1.5 * Math.PI) / 180)

/** Radius of the liquid inside an item at a height, mm (effects stay inside the glass). */
export const liquidRadiusAt = (item: ItemId, y: number) =>
  Math.max(0, innerRadiusAt(CATALOG[item], y) - 0.6)
