/**
 * Liquid in a leaning vessel (Task 1, P8-81): the liquid's surface stays level, so when a
 * vessel leans by θ its liquid gathers on the low side and its centre of mass moves there.
 * Pure maths in millimetres; quasi-static (no slosh). No three.js, no engine.
 *
 * Frame: the item's own frame, y up its axis from the outside base, x across it. A lean of
 * θ tips the +x side down; a point (x, y) then stands at height h = y·cosθ − x·sinθ (from
 * the base centre). The liquid fills every inside point with h below its surface height s.
 *
 * The inside is cut into slices along the axis (as `physics/model.ts` does upright). In a
 * slice of radius r the surface is a chord x = c, c = (y·cosθ − s) / sinθ, and the liquid is
 * the circular segment x > c:
 *   area A = r²·acos(c/r) − c·√(r² − c²),   first moment Mx = (2/3)(r² − c²)^{3/2}.
 * The surface height for a volume is found by bisection.
 *
 * It also gives where a knocked-over vessel comes to rest (the edge of its outline's
 * convex hull under its centre of mass) and how much liquid it keeps there: everything
 * below the lowest point of its rim. Both benches and both motion styles use it, so
 * Quirky and Realistic spill the same.
 * Spec: docs/plans/bench-physics.md §11
 */
import { CATALOG, type ItemId, type ItemSpec, type Pt } from './catalog'
import { innerRadiusAt, mouthRadius, rimY } from './profile'

const SLICE = 0.5 // mm, as physics/model.ts
const DEG = Math.PI / 180
/** Water at 20 °C, kg/m³ (the lesson liquids are aqueous). */
const WATER = 998

interface Slice {
  /** Centre height of the slice, mm. */
  y: number
  dy: number
  /** Inside radius, mm. */
  r: number
}

const slicesCache = new Map<ItemId, Slice[]>()

/** The inside as slices from the inside floor to the rim (cached per item). */
function slicesOf(item: ItemId): Slice[] {
  const hit = slicesCache.get(item)
  if (hit) return hit
  const spec = CATALOG[item]
  const top = rimY(spec)
  const out: Slice[] = []
  for (let y = spec.base; y < top; y += SLICE) {
    const dy = Math.min(SLICE, top - y)
    const mid = y + dy / 2
    const r = innerRadiusAt(spec, mid) * Math.sqrt(spec.stretchX ?? 1)
    if (r > 0) out.push({ y: mid, dy, r })
  }
  slicesCache.set(item, out)
  return out
}

interface Moments {
  /** Volume, mm³, and its first moments Σx·dV and Σy·dV, mm⁴. */
  v: number
  mx: number
  my: number
}

/** The part of the inside below surface height `s` at lean θ (radians). */
function below(item: ItemId, theta: number, s: number): Moments {
  const sin = Math.sin(theta)
  const cos = Math.cos(theta)
  const m: Moments = { v: 0, mx: 0, my: 0 }
  for (const { y, dy, r } of slicesOf(item)) {
    let a: number
    let mx: number
    if (Math.abs(sin) < 1e-9) {
      // Upright (or upside down): the slice is all in or all out.
      if (y * cos >= s) continue
      a = Math.PI * r * r
      mx = 0
    } else {
      // Liquid where y·cosθ − x·sinθ < s, i.e. x > c when sinθ > 0.
      const c = (y * cos - s) / sin
      if (c >= r) continue
      if (c <= -r) {
        a = Math.PI * r * r
        mx = 0
      } else {
        const q = Math.sqrt(r * r - c * c)
        a = r * r * Math.acos(c / r) - c * q
        mx = (2 / 3) * q * q * q
      }
    }
    m.v += a * dy
    m.mx += mx * dy
    m.my += a * dy * y
  }
  return m
}

/** Height (in the leaning frame) of the lowest point of the rim's inside edge, mm. */
function rimLow(spec: ItemSpec, theta: number): number {
  return rimY(spec) * Math.cos(theta) - mouthRadius(spec) * Math.abs(Math.sin(theta))
}

/**
 * The level surface's height for `ml` at a lean of `deg` toward +x, in the leaning frame
 * (h = y·cosθ − x·sinθ from the base centre), mm. Drawing uses it (`restPose.ts`).
 */
export function surfaceAt(item: ItemId, ml: number, deg: number): number {
  return surfaceFor(item, deg * DEG, Math.max(0, ml))
}

/** mL the inside holds below surface height `s` at a lean of `deg` (toward +x). */
export function volumeBelow(item: ItemId, deg: number, s: number): number {
  return below(item, deg * DEG, s).v / 1000
}

/** The most the vessel can hold at this lean before liquid runs over the rim, mL. */
export function holdsAt(item: ItemId, deg: number): number {
  return volumeBelow(item, deg, rimLow(CATALOG[item], deg * DEG))
}

/**
 * The liquid's surface height for `ml` at lean θ: bisection on the volume below it. The
 * liquid stays in the vessel while it leans (it spills only when the vessel tips over,
 * `keptWhenTipped`), so a surface above the rim is allowed here.
 */
function surfaceFor(item: ItemId, theta: number, ml: number): number {
  const reach = rimY(CATALOG[item]) + 100
  const mm3 = ml * 1000
  let lo = -reach
  let hi = reach
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (below(item, theta, mid).v < mm3) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export interface LiquidAt {
  /** Centroid in the item's frame, mm (x toward the low side). */
  x: number
  y: number
  /** The liquid counted, mL (all of it, up to the brim-full volume). */
  ml: number
}

// Bounded memo: the engines ask once per degree of lean while a vessel moves.
const MEMO_MAX = 512
const memo = new Map<string, LiquidAt>()

/**
 * Where the liquid's centre of mass sits when the vessel leans by `deg` toward +x, in the
 * item's frame. Cached per item, whole mL and whole degree.
 */
export function liquidCentroid(item: ItemId, volumeMl: number, deg: number): LiquidAt {
  const ml = Math.max(0, Math.round(volumeMl))
  const d = Math.max(0, Math.min(180, Math.round(deg)))
  const key = `${item}|${ml}|${d}`
  const hit = memo.get(key)
  if (hit) {
    memo.delete(key)
    memo.set(key, hit)
    return hit
  }
  let out: LiquidAt = { x: 0, y: CATALOG[item].base, ml: 0 }
  if (ml > 0 && slicesOf(item).length) {
    const theta = d * DEG
    const m = below(item, theta, surfaceFor(item, theta, ml))
    if (m.v > 0) out = { x: m.mx / m.v, y: m.my / m.v, ml: m.v / 1000 }
  }
  memo.set(key, out)
  if (memo.size > MEMO_MAX) memo.delete(memo.keys().next().value as string)
  return out
}

export interface Shell {
  /** Shell mass, kg, and its centre of mass above the base on the axis, mm. */
  kg: number
  y: number
}

/** The combined centre of mass, mm, of a shell and its leaning liquid. */
export function combinedCom(
  item: ItemId,
  shell: Shell,
  volumeMl: number,
  deg: number,
): { x: number; y: number; kg: number } {
  const l = liquidCentroid(item, volumeMl, deg)
  const lk = l.ml * 1e-6 * WATER
  const kg = shell.kg + lk
  if (kg <= 0) return { x: 0, y: 0, kg: 0 }
  return { x: (l.x * lk) / kg, y: (shell.y * shell.kg + l.y * lk) / kg, kg }
}

/**
 * The tipping angle with the liquid moving: the smallest lean at which the combined centre
 * of mass passes over the base edge it pivots on (r_base at y = 0). Upright liquid gives
 * the old θc = atan(r_base / h_cm); a leaning one gets there sooner.
 */
export function tiltTippingAngle(
  item: ItemId,
  shell: Shell,
  volumeMl: number,
  rBase: number,
): number {
  // Horizontal distance of the centre of mass past the pivot, in the leaning pose.
  const past = (deg: number) => {
    const c = combinedCom(item, shell, volumeMl, deg)
    const t = deg * DEG
    return (c.x - rBase) * Math.cos(t) + c.y * Math.sin(t)
  }
  let prev = 0
  for (let deg = 1; deg <= 90; deg++) {
    if (past(deg) < 0) {
      prev = deg
      continue
    }
    // Between prev and deg: interpolate between the cached whole degrees.
    const a = past(prev)
    const b = past(deg)
    return prev + (deg - prev) * (a / (a - b))
  }
  return 90
}

/** The outline's convex hull, counter-clockwise from the right base corner (mm). */
function hull(spec: ItemSpec): Pt[] {
  const top = spec.outer[spec.outer.length - 1]
  const pts: Pt[] = [...spec.outer, [top[0] + spec.lip, top[1]] as Pt]
  const all = [...pts, ...pts.map(([r, y]) => [-r, y] as Pt)].sort((a, b) =>
    a[0] === b[0] ? a[1] - b[1] : a[0] - b[0],
  )
  const cross = (o: Pt, a: Pt, b: Pt) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: Pt[] = []
  for (const p of all) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0)
      lower.pop()
    lower.push(p)
  }
  const upper: Pt[] = []
  for (let i = all.length - 1; i >= 0; i--) {
    const p = all[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0)
      upper.pop()
    upper.push(p)
  }
  // Lower hull runs left → right along the base, upper right → left over the top.
  const ring = [...lower.slice(0, -1), ...upper.slice(0, -1)]
  // Start at the right base corner: the rightmost of the lowest points.
  let start = 0
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i]
    const [sx, sy] = ring[start]
    if (y < sy - 1e-9 || (Math.abs(y - sy) <= 1e-9 && x > sx)) start = i
  }
  return [...ring.slice(start), ...ring.slice(0, start)]
}

/** A knocked vessel rests only on a hull edge at least this long, mm. */
const MIN_EDGE_MM = 3

export interface Rest {
  /** Lean from upright where the vessel lies after a knock, degrees (90 = flat). */
  deg: number
  /** The hull edge it lies on, mm. */
  from: Pt
  to: Pt
}

/**
 * Where a knocked-over vessel comes to rest on the tray: it rolls over its base edge, then
 * from hull edge to hull edge, until its centre of mass stands over the edge it lies on.
 * A beaker or bottle lies flat (90°), a flared cup with its wide mouth raised (under 90°),
 * a conical flask with its narrow neck lowered (over 90°).
 */
export function restAngle(item: ItemId, shell: Shell, volumeMl = 0): Rest {
  const spec = CATALOG[item]
  const ring = hull(spec)
  // It was knocked past its tipping angle (pivoting on its widest base point), so it never
  // settles on a facet of its rounded heel short of that: it would only balance there.
  const minY = Math.min(...ring.map((p) => p[1]))
  const rBase = Math.max(...ring.filter((p) => p[1] <= minY + 1).map((p) => p[0]))
  const past = tiltTippingAngle(item, shell, volumeMl, rBase)
  let com = { x: 0, y: shell.y }
  let rest: Rest = { deg: 90, from: ring[0], to: ring[1] ?? ring[0] }
  // Twice: the liquid kept at the first guess moves the centre of mass a little.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]
      const b = ring[(i + 1) % ring.length]
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const len2 = dx * dx + dy * dy
      if (len2 < 1e-9) continue
      // Past the right side's top the vessel would be upside down: stop there.
      if (a[0] < 0 && b[0] < 0) break
      const t = ((com.x - a[0]) * dx + (com.y - a[1]) * dy) / len2
      // Behind this edge's first corner (t < 0) it would roll back: a knocked vessel has
      // passed that already (the base and its heel). Past its far corner (t > 1) it rolls on.
      const deg = Math.atan2(dy, dx) / DEG
      // Facets of a rounded heel or rim bead (a few mm) only roll it on to the next edge.
      if (t < 0 || deg <= past || len2 < MIN_EDGE_MM * MIN_EDGE_MM) continue
      rest = { deg, from: a, to: b }
      if (t <= 1) break
    }
    if (volumeMl <= 0) break
    const kept = keptAt(item, rest.deg, volumeMl)
    com = combinedCom(item, shell, kept, rest.deg)
  }
  return rest
}

/** Less than this stays as a film on the wall, not as liquid that can be poured, mL. */
export const FILM_ML = 1

/** mL left below the rim's lowest point at a lean of `deg`. */
function keptAt(item: ItemId, deg: number, volumeMl: number): number {
  const kept = Math.min(volumeMl, holdsAt(item, deg))
  return kept < FILM_ML ? 0 : kept
}

/**
 * mL a vessel keeps when it is knocked over with `volumeMl` in it: what stays below its
 * rim's lowest point where it comes to rest. A cup keeps nothing, a beaker a trace (its
 * lip lowers its mouth), a bottle the quarter of its body below its narrow neck.
 */
export function keptWhenTipped(item: ItemId, shell: Shell, volumeMl: number): number {
  if (volumeMl <= 0) return 0
  const { deg } = restAngle(item, shell, volumeMl)
  return keptAt(item, deg, volumeMl)
}
