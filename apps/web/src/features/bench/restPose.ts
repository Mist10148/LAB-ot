/**
 * Nothing passes through the tray (P8-117, docs/plans/bench-physics.md §12). Pure maths
 * in millimetres for drawing a leaning or knocked-over vessel, used by the 3D bench, the
 * 2D bench, AR, the camera overlay and the dev gallery:
 *
 * - `leanLift`: a vessel turned about its base edge by `tilt` is lifted so the lowest
 *   point of its *drawn* outline (rim bead included) touches the tray, never below it.
 *   A cup's mouth is far wider than its base, so turning it about the base edge alone put
 *   its mouth 18 mm under the tray (B-170).
 * - `restTilt`: the angle a knocked vessel really lies at (`restAngle`, tilt.ts), not 90°.
 * - `liquidSection` (2D) and `surfaceRing` (3D cap): the liquid kept inside a leaning
 *   vessel with a level surface, inside the inner wall.
 * - `mouthLow`: where the rim's lowest point lies, so the spill starts at the mouth.
 * - `lowestPoint`: the lowest drawn point of a posed vessel (shell and liquid), for tests.
 *
 * Frame (as tilt.ts): the item's own frame, y up its axis from the outside base, x across
 * it toward the side it leans to. A lean of θ about the base edge x = p, then the lift,
 * puts a point (x, y) at
 *   X = p + (x − p)·cosθ + y·sinθ   (along the lean, on the tray)
 *   H = y·cosθ − (x − p)·sinθ + lift   (height above the tray)
 */
import { CATALOG, type ItemId, type Pt } from './catalog.ts'
import { shellOf } from './physics/model.ts'
import { innerRadiusAt, mouthRadius, rimY, wallOutline } from './profile.ts'
import { restAngle, surfaceAt } from './tilt.ts'

const DEG = Math.PI / 180
/** The liquid is drawn this far inside the wall (as `liquidOutline`), mm. */
export const LIQUID_INSET = 0.6

/** A spill's radius on the tray, mm: it grows with what spilled. */
export const spillRadius = (ml: number) => 10 + Math.sqrt(Math.max(0, ml)) * 3

const pivotCache = new Map<ItemId, number>()

/**
 * The base edge a vessel turns about, mm from its axis: the widest point of the outline
 * on its lowest line. (`outer[0]` is the base centre, on the axis: turning about it, as the
 * benches did, sank a lying vessel by its whole radius, B-170.)
 */
export function pivotOf(item: ItemId): number {
  const hit = pivotCache.get(item)
  if (hit !== undefined) return hit
  const outer = CATALOG[item].outer
  const y0 = Math.min(...outer.map((p) => p[1]))
  const p = Math.max(...outer.filter((q) => q[1] <= y0 + 1e-6).map((q) => q[0]))
  pivotCache.set(item, p)
  return p
}

const drawnCache = new Map<ItemId, Pt[]>()

/**
 * Every point of the drawn outline (the wall outline with its rim bead, both sides of the
 * axis), mm. The 3D lathe and the 2D path are built from the same outline.
 */
export function drawnOutline(item: ItemId): Pt[] {
  const hit = drawnCache.get(item)
  if (hit) return hit
  const spec = CATALOG[item]
  const sx = spec.stretchX ?? 1
  const pts = wallOutline(spec)
  const out: Pt[] = []
  for (const [r, y] of pts) out.push([r * sx, y], [-r * sx, y])
  drawnCache.set(item, out)
  return out
}

/** Where a point (item frame) is after a lean of `deg` about the base edge, without lift. */
function turn(p: number, deg: number, x: number, y: number): { X: number; H: number } {
  const c = Math.cos(deg * DEG)
  const s = Math.sin(deg * DEG)
  return { X: p + (x - p) * c + y * s, H: y * c - (x - p) * s }
}

const liftMemo = new Map<string, number>()

/**
 * How far a vessel turned by `tiltDeg` about its base edge must be lifted so its lowest
 * drawn point rests on the tray, mm (0 when it already does). Memoised per tenth of a
 * degree.
 */
export function leanLift(item: ItemId, tiltDeg: number): number {
  const d = Math.round(Math.abs(tiltDeg) * 10) / 10
  if (d === 0) return 0
  const key = `${item}|${d}`
  const hit = liftMemo.get(key)
  if (hit !== undefined) return hit
  const p = pivotOf(item)
  let low = 0
  for (const [x, y] of drawnOutline(item)) low = Math.min(low, turn(p, d, x, y).H)
  const lift = -low
  if (liftMemo.size > 4096) liftMemo.clear()
  liftMemo.set(key, lift)
  return lift
}

const restMemo = new Map<string, number>()

/**
 * The lean a knocked-over vessel holding `volumeMl` (what it keeps) lies at on the tray,
 * degrees: about 75° for a flared cup (its wide mouth raised), 90° for a beaker or bottle,
 * about 100° for a conical flask (its neck lowered).
 */
export function restTilt(item: ItemId, volumeMl = 0): number {
  const ml = Math.max(0, Math.round(volumeMl))
  const key = `${item}|${ml}`
  const hit = restMemo.get(key)
  if (hit !== undefined) return hit
  const spec = CATALOG[item]
  // Items with no inside (a spoon, a dropper) lie flat.
  const deg = rimY(spec) > 0 && spec.capacityMl > 0 ? restAngle(item, shellOf(item), ml).deg : 90
  if (restMemo.size > 1024) restMemo.clear()
  restMemo.set(key, deg)
  return deg
}

const surfaceMemo = new Map<string, number>()

/**
 * The level surface's height for `ml` at a lean of `deg` (tilt.ts `surfaceAt`), memoised
 * per whole mL and half degree: the 3D bench asks every frame while a vessel falls.
 */
export function surfaceHeight(item: ItemId, ml: number, deg: number): number {
  const m = Math.round(ml)
  const d = Math.round(deg * 2) / 2
  const key = `${item}|${m}|${d}`
  const hit = surfaceMemo.get(key)
  if (hit !== undefined) return hit
  const s = surfaceAt(item, m, d)
  if (surfaceMemo.size > 2048) surfaceMemo.clear()
  surfaceMemo.set(key, s)
  return s
}

/** Sutherland–Hodgman: the part of a polygon where f(x, y) ≤ 0 (f linear). */
function clipBelow(poly: Pt[], f: (x: number, y: number) => number): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const fa = f(a[0], a[1])
    const fb = f(b[0], b[1])
    if (fa <= 0) out.push(a)
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) {
      const t = fa / (fa - fb)
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return out
}

/** The inside of the vessel cut through its axis (both walls and the floor), mm, inset. */
function insideSection(item: ItemId, inset: number): Pt[] {
  const spec = CATALOG[item]
  const floor = spec.base
  const top = rimY(spec)
  const ys = [floor, ...spec.outer.map((p) => p[1]).filter((y) => y > floor && y < top), top]
  const steps: number[] = []
  for (let i = 0; i < ys.length - 1; i++) {
    // Extra points on long sections so a curved wall (a flask's cone) stays curved.
    const n = Math.max(1, Math.ceil((ys[i + 1] - ys[i]) / 4))
    for (let k = 0; k < n; k++) steps.push(ys[i] + ((ys[i + 1] - ys[i]) * k) / n)
  }
  steps.push(top)
  const r = (y: number) => Math.max(0, innerRadiusAt(spec, y) - inset)
  const right: Pt[] = steps.map((y) => [r(y + 1e-6), y])
  const left: Pt[] = [...right].reverse().map(([x, y]) => [-x, y])
  return [...right, ...left]
}

/**
 * The liquid kept in a vessel leaning by `deg` toward +x, cut through its axis in the
 * plane of the lean, item frame, mm: the inside below the level surface. Empty when there
 * is no liquid. The 2D bench draws it inside the turned vessel.
 */
export function liquidSection(
  item: ItemId,
  volumeMl: number,
  deg: number,
  inset = LIQUID_INSET,
): Pt[] {
  if (volumeMl <= 0 || CATALOG[item].capacityMl <= 0) return []
  const s = surfaceHeight(item, volumeMl, deg)
  const c = Math.cos(deg * DEG)
  const sn = Math.sin(deg * DEG)
  return clipBelow(insideSection(item, inset), (x, y) => y * c - x * sn - s)
}

export interface Vec3 {
  x: number
  y: number
  z: number
}

/**
 * The level surface's outline where it meets the inside wall, item frame, mm, for a
 * vessel whose world "up" is `up` in its own frame (unit vector). Built from `n` slices
 * along the axis: each slice's chord across the surface gives a point on either wall,
 * so it stays level and inside the glass at any lean up to past horizontal (B-191). The
 * 3D bench fills it as the liquid's top. Empty when there is no liquid or it is upright.
 */
export function surfaceRing(
  item: ItemId,
  volumeMl: number,
  up: Vec3,
  n = 32,
  inset = LIQUID_INSET,
): Vec3[] {
  const spec = CATALOG[item]
  if (volumeMl <= 0 || spec.capacityMl <= 0) return []
  const cos = Math.max(-1, Math.min(1, up.y))
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos))
  if (sin < 1e-4) return []
  // The low side (the lean direction) in the item's horizontal plane.
  const lx = -up.x / sin
  const lz = -up.z / sin
  const deg = Math.acos(cos) / DEG
  const s = surfaceHeight(item, volumeMl, deg)
  const floor = spec.base
  const top = rimY(spec)
  const r = (y: number) => Math.max(0, innerRadiusAt(spec, y) - inset)
  // The surface cuts each slice of the inside along a chord at x = c along the low side
  // (as tilt.ts integrates it): its two ends, slice by slice, outline the cap exactly at
  // any lean, a lying or upturned source included (B-191).
  const right: Vec3[] = []
  const left: Vec3[] = []
  const at = (x: number, y: number, z: number): Vec3 => ({
    x: x * lx - z * lz,
    y,
    z: x * lz + z * lx,
  })
  // Only the band of the axis the plane can reach (|c| < widest radius): a slight lean
  // crosses just a few millimetres of it, and every slice should land there.
  let lo = floor + 0.01
  let hi = top
  if (Math.abs(cos) > 1e-3) {
    const R = Math.max(...spec.outer.map((p) => p[0]))
    const a = (s - R * sin) / cos
    const b = (s + R * sin) / cos
    lo = Math.max(lo, Math.min(a, b))
    hi = Math.min(hi, Math.max(a, b))
  }
  for (let i = 0; i <= n; i++) {
    const y = lo + ((hi - lo) * i) / n
    const ry = r(y)
    const c = (y * cos - s) / sin
    if (ry <= 0 || Math.abs(c) >= ry) continue
    const q = Math.sqrt(ry * ry - c * c)
    right.push(at(c, y, q))
    left.push(at(c, y, -q))
  }
  return [...right, ...left.reverse()]
}

/**
 * Where the rim's lowest point lies for a vessel leaning `deg` about its base edge and
 * lifted (Quirky and the 2D bench): along the lean from the axis's foot, and its height,
 * mm. The spill starts there.
 */
export function mouthLow(item: ItemId, deg: number): { X: number; H: number } {
  const spec = CATALOG[item]
  const p = pivotOf(item)
  const t = turn(p, deg, mouthRadius(spec), rimY(spec))
  return { X: t.X, H: t.H + leanLift(item, deg) }
}

/**
 * The lowest drawn point of a vessel leaning `deg` about its base edge, lifted, with
 * `volumeMl` kept inside, mm above the tray: its shell and its liquid. Both must be ≥ 0.
 */
export function lowestPoint(
  item: ItemId,
  deg: number,
  volumeMl: number,
): { shell: number; liquid: number } {
  const p = pivotOf(item)
  const lift = leanLift(item, deg)
  let shell = Infinity
  for (const [x, y] of drawnOutline(item)) shell = Math.min(shell, turn(p, deg, x, y).H + lift)
  let liquid = Infinity
  for (const [x, y] of liquidSection(item, volumeMl, deg))
    liquid = Math.min(liquid, turn(p, deg, x, y).H + lift)
  return { shell, liquid }
}
