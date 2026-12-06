/**
 * Items as circles on the tray, and the push-apart that keeps them from overlapping and on
 * the tray (BENCH-ART §9). Used for a tipped item's lying place (motion.ts). Pure.
 */

export interface Footprint {
  id: string
  x: number
  z: number
  /** Radius of the item's footprint, mm (catalog `footprint`). */
  r: number
}

/**
 * Pushes overlapping items apart and keeps them on the tray (BENCH-ART §9: simple
 * circles). `pinned` (a held item, or a set of items that stay put) does not move; the
 * others make room for it. Returns new positions; the input is not changed.
 */
export function separate(
  items: readonly Footprint[],
  tray: { width: number; depth: number },
  pinned?: string | ReadonlySet<string>,
  gap = 4,
): Footprint[] {
  const fixed = (id: string) =>
    pinned === undefined ? false : typeof pinned === 'string' ? id === pinned : pinned.has(id)
  const out = items.map((i) => ({ ...i }))
  const clampToTray = (i: Footprint) => {
    i.x = Math.max(-tray.width / 2 + i.r, Math.min(tray.width / 2 - i.r, i.x))
    i.z = Math.max(-tray.depth / 2 + i.r, Math.min(tray.depth / 2 - i.r, i.z))
  }
  for (let iter = 0; iter < 24; iter++) {
    let moved = false
    for (let a = 0; a < out.length; a++)
      for (let b = a + 1; b < out.length; b++) {
        const A = out[a]
        const B = out[b]
        let dx = B.x - A.x
        let dz = B.z - A.z
        let d = Math.hypot(dx, dz)
        const min = A.r + B.r + gap
        if (d >= min) continue
        if (d < 1e-6) {
          dx = 1
          dz = 0
          d = 1
        }
        const push = min - d
        const nx = dx / d
        const nz = dz / d
        const af = fixed(A.id)
        const bf = fixed(B.id)
        if (af && bf) continue
        const aw = af ? 0 : bf ? 1 : 0.5
        const bw = 1 - aw
        A.x -= nx * push * aw
        A.z -= nz * push * aw
        B.x += nx * push * bw
        B.z += nz * push * bw
        moved = true
      }
    for (const i of out) if (!fixed(i.id)) clampToTray(i)
    if (!moved) break
  }
  return out
}
