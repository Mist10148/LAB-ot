/**
 * 3D geometry for catalog items (P8-31, P8-32): each round item is spun from its real
 * outline (LatheGeometry), in metres, so the 3D bench and the 2D bench share one shape.
 * Wall geometries are cached per item and segment count; liquids and the balloon are
 * rebuilt when their level or fill changes. Spec: docs/BENCH-ART.md §7, §8
 */
import { BufferGeometry, Float32BufferAttribute, LatheGeometry, Vector2 } from 'three'
import type { ItemId, ItemSpec, Pt } from '@/features/bench/catalog'
import { CATALOG } from '@/features/bench/catalog'
import { balloonOutline, liquidOutline, wallOutline } from '@/features/bench/profile'

export const MM = 0.001

/**
 * The size the tray model (public/bench/tray.glb) is built at: the red-cabbage bench.
 * Within ±15 % it is stretched to the layout; further off the procedural tray is drawn so
 * the moulded corners never distort. bench-assets.test.ts keeps it equal to the model.
 */
export const MODEL_TRAY = { width: 726, depth: 244 } as const
export const trayModelFits = (width: number, depth: number) =>
  Math.abs(width / MODEL_TRAY.width - 1) <= 0.15 && Math.abs(depth / MODEL_TRAY.depth - 1) <= 0.15

/** Points (mm, r ≥ 0) as lathe points in metres; r is nudged off the axis to keep normals sane. */
export const toLathe = (pts: readonly Pt[]) =>
  pts.map(([r, y]) => new Vector2(Math.max(r, 1e-5) * MM, y * MM))

const cache = new Map<string, BufferGeometry>()

/** The wall of an item (outer, rim bead and inside), spun with `segments` around. */
export function wallGeometry(item: ItemId, segments: number): BufferGeometry {
  const key = `${item}:${segments}`
  let g = cache.get(key)
  if (!g) {
    const spec = CATALOG[item]
    g = new LatheGeometry(toLathe(wallOutline(spec)), segments)
    g.computeVertexNormals()
    if (spec.stretchX) g.scale(spec.stretchX, 1, 1)
    cache.set(key, g)
  }
  return g
}

/** The outer skin only (for the front-face shine and outlines). */
export function skinGeometry(item: ItemId, segments: number): BufferGeometry {
  const key = `${item}:skin:${segments}`
  let g = cache.get(key)
  if (!g) {
    const spec = CATALOG[item]
    g = new LatheGeometry(toLathe(spec.outer), segments)
    g.computeVertexNormals()
    if (spec.stretchX) g.scale(spec.stretchX, 1, 1)
    cache.set(key, g)
  }
  return g
}

/** The liquid for a surface at `level` mm (inset, with its meniscus), or null when empty. */
export function liquidGeometry(
  spec: ItemSpec,
  level: number,
  segments: number,
): BufferGeometry | null {
  const pts = liquidOutline(spec, level)
  if (pts.length < 3) return null
  const g = new LatheGeometry(toLathe(pts), segments)
  if (spec.stretchX) g.scale(spec.stretchX, 1, 1)
  return g
}

/**
 * A flat cap over a ring of points (mm, the item's frame), metres: the level surface of a
 * leaning vessel's liquid (`surfaceRing`). It faces `up` (world up in the item's frame).
 */
export function capGeometry(
  ring: readonly { x: number; y: number; z: number }[],
  up: { x: number; y: number; z: number },
): BufferGeometry {
  const g = new BufferGeometry()
  const n = ring.length
  let cx = 0
  let cy = 0
  let cz = 0
  for (const p of ring) {
    cx += p.x / n
    cy += p.y / n
    cz += p.z / n
  }
  const pos: number[] = [cx * MM, cy * MM, cz * MM]
  for (const p of ring) pos.push(p.x * MM, p.y * MM, p.z * MM)
  // Wind the fan so its face points along `up`: check the first triangle's normal.
  let flip = false
  if (n >= 2) {
    const ax = ring[0].x - cx
    const ay = ring[0].y - cy
    const az = ring[0].z - cz
    const bx = ring[1].x - cx
    const by = ring[1].y - cy
    const bz = ring[1].z - cz
    const nx = ay * bz - az * by
    const ny = az * bx - ax * bz
    const nz = ax * by - ay * bx
    flip = nx * up.x + ny * up.y + nz * up.z < 0
  }
  const idx: number[] = []
  for (let i = 0; i < n; i++) {
    const a = 1 + i
    const b = 1 + ((i + 1) % n)
    if (flip) idx.push(0, b, a)
    else idx.push(0, a, b)
  }
  const nrm: number[] = []
  for (let i = 0; i <= n; i++) nrm.push(up.x, up.y, up.z)
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nrm, 3))
  g.setIndex(idx)
  return g
}

/** The balloon at `fill` (0 flat … 1 full). */
export function balloonGeometry(fill: number, segments: number): BufferGeometry {
  const g = new LatheGeometry(toLathe(balloonOutline(CATALOG.balloon, fill)), segments)
  g.computeVertexNormals()
  return g
}

/** For tests and hot reload. */
export function clearGeometryCache() {
  for (const g of cache.values()) g.dispose()
  cache.clear()
}
