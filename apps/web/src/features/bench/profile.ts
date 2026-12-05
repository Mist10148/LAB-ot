/**
 * Shape maths for catalog items (P8-26): radius at a height, volume ↔ liquid height,
 * the closed wall outline that the 3D bench spins (LatheGeometry) and the 2D bench
 * mirrors, the liquid outline with its meniscus, and the balloon as it fills.
 * All in millimetres; no three.js. Spec: docs/BENCH-ART.md §7
 */
import type { ItemSpec, Pt, Surface } from './catalog'

/** Radius of the outer outline at height y (mm). Outlines must not overhang. */
export function outerRadiusAt(spec: ItemSpec, y: number): number {
  const o = spec.outer
  if (y <= o[0][1]) return Math.max(...o.filter((p) => p[1] === o[0][1]).map((p) => p[0]))
  for (let i = 1; i < o.length; i++) {
    const [r0, y0] = o[i - 1]
    const [r1, y1] = o[i]
    if (y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
  }
  return o[o.length - 1][0]
}

/** Top of the wall (where the rim bead sits), mm. */
export const rimY = (spec: ItemSpec) => spec.outer[spec.outer.length - 1][1]

/** Radius of the inside at height y (mm); 0 below the inside floor. */
export function innerRadiusAt(spec: ItemSpec, y: number): number {
  if (y < spec.base && !spec.openBottom) return 0
  return Math.max(0, outerRadiusAt(spec, y) - spec.wall)
}

/** The opening's inside radius at the rim: the centre of the pour zone. */
export const mouthRadius = (spec: ItemSpec) => innerRadiusAt(spec, rimY(spec))

const STEP = 0.2 // mm, integration step

/** Liquid volume (mL) when the surface is at height y (mm from the item's base). */
export function volumeAt(spec: ItemSpec, y: number): number {
  const top = Math.min(y, rimY(spec))
  let mm3 = 0
  for (let h = spec.base; h < top; h += STEP) {
    const dy = Math.min(STEP, top - h)
    const r = innerRadiusAt(spec, h + dy / 2) * (spec.stretchX ? Math.sqrt(spec.stretchX) : 1)
    mm3 += Math.PI * r * r * dy
  }
  return mm3 / 1000
}

/** Brim-full volume, mL. */
export const brimVolume = (spec: ItemSpec) => volumeAt(spec, rimY(spec))

/**
 * Height of the liquid surface (mm from the base) for a volume in mL. 50 mL in the
 * bench cup stands about 2 cm deep (BENCH-ART §7).
 */
export function levelForVolume(spec: ItemSpec, ml: number): number {
  if (ml <= 0) return spec.base
  let lo = spec.base
  let hi = rimY(spec)
  if (ml >= brimVolume(spec)) return hi
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (volumeAt(spec, mid) < ml) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** How far the liquid climbs the wall at the edge, mm (water wets glass more than PET). */
export const MENISCUS: Readonly<Record<Surface, number>> = {
  glass: 1.5,
  pet: 1,
  pp: 0.8,
  steel: 0.5,
  latex: 0,
}

/**
 * The closed wall outline (r ≥ 0, y up) that is spun around the axis in 3D and mirrored
 * in 2D: outer outline, the rim bead, then the inside back down to the floor. Closed
 * items (dropper, balloon) end on the axis and have no inside.
 */
export function wallOutline(spec: ItemSpec): Pt[] {
  const out: Pt[] = [...spec.outer]
  const [rTop, yTop] = out[out.length - 1]
  if (rTop <= 0.001) return out // closed: the outline already returns to the axis
  if (spec.lip > 0) {
    const rho = Math.max(spec.lip, spec.wall / 2)
    const rc = rTop - spec.wall / 2
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI
      out.push([rc + rho * Math.cos(a), yTop + rho * Math.sin(a)])
    }
  } else {
    out.push([rTop - spec.wall, yTop])
  }
  // The inside, from the rim down to the floor (or the open bottom).
  const floor = spec.openBottom ? 0 : spec.base
  const ys = spec.outer
    .map((p) => p[1])
    .filter((y) => y > floor && y < yTop)
    .reverse()
  for (const y of ys) out.push([innerRadiusAt(spec, y), y])
  out.push([innerRadiusAt(spec, floor), floor])
  if (!spec.openBottom) out.push([0, floor])
  return dedupe(out)
}

/**
 * The liquid as a closed outline for a surface at `level` (mm): it sits `inset` mm
 * inside the wall and its top curves up into a meniscus at the wall (BENCH-ART §7).
 */
export function liquidOutline(spec: ItemSpec, level: number, inset = 0.6): Pt[] {
  const floor = spec.base
  const top = Math.min(level, rimY(spec))
  if (top <= floor + 0.05) return []
  const pts: Pt[] = [[0, floor]]
  const r = (y: number) => Math.max(0, innerRadiusAt(spec, y) - inset)
  pts.push([r(floor + 0.01), floor])
  const ys = spec.outer.map((p) => p[1]).filter((y) => y > floor && y < top)
  for (const y of ys) pts.push([r(y), y])
  const rim = r(top)
  const m = Math.min(MENISCUS[spec.surface], Math.max(0, rimY(spec) - top))
  pts.push([rim, top + m])
  // Concave surface: flat in the middle, rising steeply near the wall.
  for (let i = 1; i <= 6; i++) {
    const f = 1 - i / 6
    pts.push([rim * f, top + m * f ** 4])
  }
  return dedupe(pts)
}

/**
 * The balloon outline at `fill` (0 flat, 1 full), mm. The neck stays put; the body
 * grows rounder and taller like a stretching balloon (BENCH-ART §7).
 */
export function balloonOutline(spec: ItemSpec, fill: number): Pt[] {
  const f = Math.max(0, Math.min(1, fill))
  const neckTop = 14
  const neckR = 5.5
  const R = 12 + (70 - 12) * f // widest radius, mm (a part-filled 9″ balloon on a bottle)
  const H = 41 + (150 - 41) * f // body height above the neck, mm
  const pts: Pt[] = spec.outer.filter((p) => p[1] <= neckTop).map((p) => [p[0], p[1]] as Pt)
  // An egg: an ellipse squeezed toward the neck, joined smoothly to the neck.
  const n = 16
  for (let i = 1; i <= n; i++) {
    const t = i / n
    const a = t * Math.PI // 0 at the neck, π at the tip
    const egg = Math.sin(a) * (1 - 0.18 * Math.cos(a))
    const join = Math.exp(-((a / 0.5) ** 2)) // keeps the start on the neck
    const r = i === n ? 0 : Math.max(neckR * (1 - t), R * egg * (1 - join) + neckR * join)
    pts.push([r, neckTop + (H * (1 - Math.cos(a))) / 2])
  }
  return dedupe(pts)
}

function dedupe(pts: Pt[]): Pt[] {
  return pts.filter(
    (p, i) =>
      i === 0 || Math.abs(p[0] - pts[i - 1][0]) > 1e-6 || Math.abs(p[1] - pts[i - 1][1]) > 1e-6,
  )
}
