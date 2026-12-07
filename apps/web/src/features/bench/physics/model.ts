/**
 * The physical model of the bench items (P8-51), shared by both physics engines: real
 * masses from the catalog shapes and materials, the liquid's mass and its lower centre of
 * mass, inertia, collider outlines, material pairs and the tipping angle. Pure maths, no
 * engine and no three.js. Inside the engines everything is SI (m, kg, s); the catalog is in
 * millimetres, so values are converted here, at the boundary.
 * Spec and sources: docs/plans/bench-physics.md §3–5
 */
import { CATALOG, itemHeight, type ItemId, type ItemSpec, type Surface } from '../catalog'
import { innerRadiusAt, levelForVolume, outerRadiusAt, rimY } from '../profile'
import { combinedCom, tiltTippingAngle, type Shell } from '../tilt'

/** Millimetres to metres. */
export const MM = 0.001
/** Standard gravity, m/s². */
export const GRAVITY = 9.81
/** Fixed physics step, s. */
export const STEP_S = 1 / 60
/** Most steps run in one frame when catching up (a slow frame never spirals). */
export const MAX_STEPS_PER_FRAME = 5
/** The held item never moves more than this in one sub-step (no tunnelling), mm. */
export const MAX_HELD_STEP_MM = 5

/**
 * The hand holding a source: the held item is a real body pushed towards the pointer by at
 * most this force and torque (a gentle grip, about 2 kg-force). On contact, masses decide
 * what happens: a light, nearly empty bottle bounces off a full cup that it would knock
 * over if the cup were empty.
 */
export const HAND_FORCE_N = 20
export const HAND_TORQUE_NM = 2
/** The fastest the hand moves an item: a quick flick of the wrist, m/s. */
export const HAND_MAX_SPEED = 8
/** A held source with an unknown fill is taken as half full. */
export const SOURCE_FILL = 0.5

/** What a shell is made of. Glassware is borosilicate; the jar is soda-lime glass. */
export type Material = 'borosilicate' | 'sodaLime' | 'pet' | 'pp' | 'steel' | 'latex'

/** Density, kg/m³ (sources in the plan, §3). */
export const DENSITY: Readonly<Record<Material, number>> = {
  borosilicate: 2230, // SCHOTT Borofloat 33
  sodaLime: 2500, // Wikipedia "Soda–lime glass"; NIST RP507
  pet: 1380, // Engineering Toolbox, densities of solids
  pp: 905,
  steel: 7900,
  latex: 920,
}

/** Water at 20 °C, kg/m³ (Engineering Toolbox). Lesson liquids are dilute and aqueous. */
export const WATER_DENSITY = 998

export function materialOf(id: ItemId): Material {
  const s: Surface = CATALOG[id].surface
  if (s === 'glass') return id === 'jar' ? 'sodaLime' : 'borosilicate'
  return s
}

/** Contact family for friction and restitution. */
export type Contact = 'glass' | 'plastic' | 'steel' | 'rubber' | 'tray'

export function contactOf(id: ItemId): Contact {
  const m = materialOf(id)
  return m === 'borosilicate' || m === 'sodaLime'
    ? 'glass'
    : m === 'pet' || m === 'pp'
      ? 'plastic'
      : m === 'steel'
        ? 'steel'
        : 'rubber'
}

/**
 * One friction value and one restitution per pair (the engines have a single friction
 * coefficient, so it sits between the static and kinetic values; plan §3). The tray is a
 * wood-laminate lab tray.
 */
const PAIRS: Record<string, { friction: number; restitution: number }> = {
  'glass|tray': { friction: 0.4, restitution: 0.1 },
  'plastic|tray': { friction: 0.35, restitution: 0.2 },
  'steel|tray': { friction: 0.4, restitution: 0.1 },
  'rubber|tray': { friction: 0.6, restitution: 0.3 },
  'glass|glass': { friction: 0.4, restitution: 0.1 },
  'glass|plastic': { friction: 0.35, restitution: 0.15 },
  'plastic|plastic': { friction: 0.35, restitution: 0.2 },
  'glass|steel': { friction: 0.4, restitution: 0.1 },
  'plastic|steel': { friction: 0.35, restitution: 0.15 },
  'steel|steel': { friction: 0.4, restitution: 0.1 },
}

/** Friction and restitution for two contact families, either order. */
export function pair(a: Contact, b: Contact): { friction: number; restitution: number } {
  if (a === 'rubber' || b === 'rubber') return PAIRS['rubber|tray']
  return PAIRS[`${a}|${b}`] ?? PAIRS[`${b}|${a}`] ?? PAIRS['glass|tray']
}

/**
 * Items that can stand freely on a table. A round-bottomed test tube, a funnel on its
 * stem, a dropper and a spoon don't stand on their own in reality: the bench shows them
 * in a rack or lying ready, so physics keeps them fixed.
 */
export const FREE_STANDING: ReadonlySet<ItemId> = new Set([
  'cup',
  'jar',
  'bottle',
  'beaker',
  'flask',
])

/**
 * Rolling resistance and air drag, as damping (1/s). A rigid cylinder on a rigid plane
 * would roll for ever; real glass on a real tray stops within a few centimetres.
 */
export const LINEAR_DAMPING = 0.1
export const ANGULAR_DAMPING = 0.6

const SLICE = 0.5 // mm, integration step

interface Slices {
  /** Volume, mm³; centre-of-mass height, mm; and the integrals for inertia. */
  v: number
  my: number
  /** Σ dV·(R² + r²)/4 and Σ dV·y² (for Ixx about the base), Σ dV·(R² + r²)/2 (Iyy). */
  ix: number
  iy2: number
  iyy: number
}

const add = (a: Slices, dv: number, y: number, R: number, r: number) => {
  a.v += dv
  a.my += dv * y
  a.ix += (dv * (R * R + r * r)) / 4
  a.iy2 += dv * y * y
  a.iyy += (dv * (R * R + r * r)) / 2
}

const area = (spec: ItemSpec, r: number) => Math.PI * r * r * (spec.stretchX ?? 1)

/** The shell (walls and base) as slices of a solid of revolution. */
function shellSlices(spec: ItemSpec): Slices {
  const s: Slices = { v: 0, my: 0, ix: 0, iy2: 0, iyy: 0 }
  const top = rimY(spec)
  for (let y = spec.outer[0][1]; y < top; y += SLICE) {
    const dy = Math.min(SLICE, top - y)
    const mid = y + dy / 2
    const R = outerRadiusAt(spec, mid)
    const r = Math.min(R, innerRadiusAt(spec, mid))
    const dv = (area(spec, R) - area(spec, r)) * dy
    if (dv > 0) add(s, dv, mid, R, r)
  }
  if (spec.handle) {
    const { length, width, thickness } = spec.handle
    const dv = length * width * thickness
    add(s, dv, top, 0, 0)
  }
  return s
}

/** The liquid inside, from the inside floor up to its level. */
function liquidSlices(spec: ItemSpec, volumeMl: number): Slices {
  const s: Slices = { v: 0, my: 0, ix: 0, iy2: 0, iyy: 0 }
  if (volumeMl <= 0) return s
  const level = levelForVolume(spec, volumeMl)
  for (let y = spec.base; y < level; y += SLICE) {
    const dy = Math.min(SLICE, level - y)
    const mid = y + dy / 2
    const r = innerRadiusAt(spec, mid)
    const dv = area(spec, r) * dy
    if (dv > 0) add(s, dv, mid, r, 0)
  }
  return s
}

/** Mass properties in SI, about the item's base centre (its body origin). */
export interface MassProps {
  /** kg */
  mass: number
  /** Centre of mass above the base, m. */
  comY: number
  /** Principal inertia about the centre of mass, kg·m² (x = z by symmetry). */
  inertia: { x: number; y: number; z: number }
  /** Shell and liquid masses, kg (for tests and the plan). */
  shellKg: number
  liquidKg: number
}

/**
 * Mass, centre of mass and inertia of an item holding `volumeMl` of an aqueous liquid.
 * More liquid lowers the centre of mass (to a point) and adds mass, so a full cup is
 * harder to tip than an empty one.
 */
export function massProps(item: ItemId, volumeMl = 0, density = WATER_DENSITY): MassProps {
  const spec = CATALOG[item]
  const sh = shellSlices(spec)
  const lq = liquidSlices(spec, volumeMl)
  // mm³ × kg/m³ → kg is ×1e-9; mm² → m² is ×1e-6.
  const rho = DENSITY[materialOf(item)] * 1e-9
  const rl = density * 1e-9
  const ms = sh.v * rho
  const ml = lq.v * rl
  const m = ms + ml
  if (m <= 0) return { mass: 0, comY: 0, inertia: { x: 0, y: 0, z: 0 }, shellKg: 0, liquidKg: 0 }
  const cy = (sh.my * rho + lq.my * rl) / m // mm
  // About the base: Ixx = Σ dm·((R²+r²)/4 + y²); shift to the centre of mass.
  const ixBase = (sh.ix + sh.iy2) * rho + (lq.ix + lq.iy2) * rl
  const ix = Math.max(1e-12, (ixBase - m * cy * cy) * 1e-6)
  const iy = Math.max(1e-12, (sh.iyy * rho + lq.iyy * rl) * 1e-6)
  return { mass: m, comY: cy * MM, inertia: { x: ix, y: iy, z: ix }, shellKg: ms, liquidKg: ml }
}

/** Base radius: the edge the item pivots on when it tips, mm. */
export const baseRadius = (item: ItemId) =>
  Math.max(
    ...CATALOG[item].outer.filter((p) => p[1] <= CATALOG[item].outer[0][1] + 1).map((p) => p[0]),
  )

/** The empty item's shell: its mass (kg) and centre-of-mass height (mm), cached. */
const shells = new Map<ItemId, Shell>()
export function shellOf(item: ItemId): Shell {
  let s = shells.get(item)
  if (!s) {
    const m = massProps(item, 0)
    s = { kg: m.shellKg, y: m.comY / MM }
    shells.set(item, s)
  }
  return s
}

/**
 * The tipping angle (degrees from upright): past it the centre of mass is over the base
 * edge and the item falls by itself. Upright it is θc = atan(r_base / h_cm); since §11 the
 * liquid's level surface runs to the low side as the item leans, which brings θc down
 * (`tilt.ts`). Liquids are water-dense.
 */
export function tippingAngle(item: ItemId, volumeMl = 0): number {
  if (massProps(item, 0).comY <= 0) return 90
  return tiltTippingAngle(item, shellOf(item), volumeMl, baseRadius(item))
}

/**
 * Centre of mass (m, in the item's frame) of an item leaning by `tiltDeg`: on the axis
 * upright, moved toward the low side as the liquid's surface stays level. `x` is along
 * the item's own low side; the engines turn it into their local frame.
 */
export function leaningCom(
  item: ItemId,
  volumeMl: number,
  tiltDeg: number,
): { x: number; y: number } {
  const c = combinedCom(item, shellOf(item), volumeMl, tiltDeg)
  return { x: c.x * MM, y: c.y * MM }
}

/** A vessel counts as tipped once it has stayed past θc this long, s (plan §5). */
export const TIP_HOLD_S = 0.2
/** Past this it is lying down whatever happens next, degrees. */
export const LYING_DEG = 75
/** A contact that moves an upright vessel more than this is a wobble, degrees. */
export const WOBBLE_DEG = 1
/** Below this it counts as upright again, degrees. */
export const UPRIGHT_DEG = 0.5

const HEEL_MM = 2

/**
 * Radius of the flat foot an item stands on, mm: the widest point of its heel. The 3D
 * engine adds a thin cylinder of this radius under the hull so the item stands square
 * (a hull's triangulated base alone rested 0.1° crooked).
 */
export function footRadius(item: ItemId): number {
  const spec = CATALOG[item]
  const heel = spec.outer[0][1] + HEEL_MM
  return Math.max(...spec.outer.filter((p) => p[1] <= heel).map((p) => p[0]))
}

/** Outline points of the item for a 3D convex hull, metres, base centre at the origin. */
/**
 * Sides of each hull ring. A ring lies inside the drawn circle between its corners by
 * r·(1 − cos(π/sides)): 0.9 mm on the cup with 16 sides, so with the rim bead left out the
 * glass looked 1.6 mm sunk while lying (B-175); 32 sides keep it within 0.3 mm.
 */
export const HULL_SIDES = 32

export function hullPoints(item: ItemId, sides = HULL_SIDES): Float32Array {
  const spec = CATALOG[item]
  const prof = spec.outer
  const sx = spec.stretchX ?? 1
  const out: number[] = []
  const h = itemHeight(spec)
  // The rounded heel (the first few millimetres) as one flat ring at its widest: a hull
  // with many nearly flat facets there rested on one of them, 1.3° crooked.
  const heel = spec.outer[0][1] + HEEL_MM
  const foot = footRadius(item)
  // The rim bead (as drawn, `wallOutline`) stands out past the outline's top radius.
  const rTop = prof[prof.length - 1][0]
  const bead = rTop > 0.001 ? rTop - spec.wall / 2 + Math.max(spec.lip, spec.wall / 2) : 0
  const pts: (readonly [number, number])[] = [
    [foot, spec.outer[0][1]],
    ...prof.filter((p) => p[1] > heel),
    [Math.max(rTop, bead), h],
  ]
  for (const [r, y] of pts) {
    if (r < 1e-6) {
      out.push(0, y * MM, 0)
      continue
    }
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2
      out.push(Math.cos(a) * r * sx * MM, y * MM, Math.sin(a) * r * MM)
    }
  }
  return new Float32Array(out)
}

/** A convex polygon, metres, as [x, y] pairs. */
export type Polygon = [number, number][]

const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
  (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

function convex(p: Polygon): boolean {
  let sign = 0
  for (let i = 0; i < p.length; i++) {
    const c = cross(p[i], p[(i + 1) % p.length], p[(i + 2) % p.length])
    if (Math.abs(c) < 1e-12) continue
    const s = Math.sign(c)
    if (sign && s !== sign) return false
    sign = s
  }
  return true
}

/** Polygon from the right-hand chain of profile points (mirrored for the left side). */
const band = (pts: [number, number][]): Polygon => [
  ...pts.map(([r, y]) => [r, y] as [number, number]),
  ...[...pts].reverse().map(([r, y]) => [-r, y] as [number, number]),
]

/**
 * The item's front silhouette for the 2D engine, as convex polygons of at most 12 vertices
 * (planck's limit): consecutive bands of the profile are merged while they stay convex.
 */
export function silhouette(item: ItemId): Polygon[] {
  const spec = CATALOG[item]
  const sx = spec.stretchX ?? 1
  const h = itemHeight(spec)
  const pts: [number, number][] = [...spec.outer, [spec.outer[spec.outer.length - 1][0], h]]
    .map(([r, y]) => [Math.max(r * sx, 0.5) * MM, y * MM] as [number, number])
    // Repeated heights (a flat base drawn from the axis out): keep the widest point at
    // each height, or the base would be a shallow ridge and the item would rock on it.
    .reduce<[number, number][]>((out, p) => {
      const last = out[out.length - 1]
      if (last && Math.abs(p[1] - last[1]) < 1e-9) last[0] = Math.max(last[0], p[0])
      else out.push([p[0], p[1]])
      return out
    }, [])
  const out: Polygon[] = []
  let run: [number, number][] = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const next = [...run, pts[i]]
    if (run.length >= 2 && (next.length > 6 || !convex(band(next)))) {
      out.push(band(run))
      run = [run[run.length - 1], pts[i]]
    } else run = next
  }
  if (run.length >= 2) out.push(band(run))
  return out
}

/**
 * The tray as the engines see it: its top face at y = 0, mm. Its edges are walls as high
 * as the tallest item (invisible): the bench is a closed play area, so a cup hit hard
 * stops at the edge instead of flying off the table (plan §3).
 */
export const TRAY_THICKNESS = 12
export const WALL_HEIGHT = 300

/** The engines move a vessel's centre of mass again once its lean changed this much, °. */
export const LEAN_STEP_DEG = 1

/** The lean a vessel's mass properties were last set for. */
export interface LeanMark {
  deg: number
  /** Unit direction of the low side in the body's own frame (x, z; 2D uses x only). */
  x: number
  z: number
}

/** True when the lean moved by `LEAN_STEP_DEG` or more (or its low side turned by ~10°). */
export function leanMoved(prev: LeanMark | undefined, next: LeanMark): boolean {
  if (!prev) return true
  if (Math.abs(next.deg - prev.deg) >= LEAN_STEP_DEG) return true
  // Upright there is no low side to follow.
  if (next.deg < LEAN_STEP_DEG) return false
  return prev.x * next.x + prev.z * next.z < 0.985
}

/**
 * Centre of mass (m) in the body's own frame for a vessel leaning `mark.deg` toward its
 * low side `mark`: on the axis upright, moved toward the low side as its liquid stays level.
 */
export function leanCentre(
  item: ItemId,
  volumeMl: number,
  mark: LeanMark,
): { x: number; y: number; z: number } {
  const c = leaningCom(item, volumeMl, mark.deg)
  return { x: c.x * mark.x, y: c.y, z: c.x * mark.z }
}
