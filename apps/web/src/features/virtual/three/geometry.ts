/**
 * 3D geometry for catalog items (P8-31, P8-32): each round item is spun from its real
 * outline (LatheGeometry), in metres, so the 3D bench and the 2D bench share one shape.
 * Wall geometries are cached per item and segment count; liquids and the balloon are
 * rebuilt when their level or fill changes. Spec: docs/BENCH-ART.md §7, §8
 */
import { BufferGeometry, LatheGeometry, Vector2 } from 'three'
import type { ItemId, ItemSpec, Pt } from '@/features/bench/catalog'
import { CATALOG } from '@/features/bench/catalog'
import { balloonOutline, liquidOutline, wallOutline } from '@/features/bench/profile'

export const MM = 0.001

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
