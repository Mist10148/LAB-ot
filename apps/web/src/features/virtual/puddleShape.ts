/**
 * The outline of a spill on the tray (P8-241): not a neat circle but one main pool with
 * a few smaller lobes round it, spread unevenly. Fully decided by the puddle's number and
 * its radius, so the same spill always looks the same and it can be tested. Offsets and
 * radii are in the same unit as `radius` (mm on the tray). Nothing here moves: a still
 * blotch is also what reduced motion shows.
 */
export interface Blob {
  dx: number
  dz: number
  r: number
}

/** A small deterministic generator (the same sequence for the same seed). */
function lcg(seed: number) {
  let s = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function blotchShape(seed: number, radius: number): Blob[] {
  const rnd = lcg(seed)
  const main: Blob = { dx: 0, dz: 0, r: radius * (0.7 + rnd() * 0.12) }
  const lobes = 4 + Math.floor(rnd() * 3) // 4 to 6
  const out: Blob[] = [main]
  // The pool leans one way, like liquid that ran off a slight slope.
  const lean = rnd() * Math.PI * 2
  for (let i = 0; i < lobes; i++) {
    const a = lean + (i / lobes) * Math.PI * 2 + (rnd() - 0.5) * 1.1
    const reach = radius * (0.45 + rnd() * 0.55)
    out.push({
      dx: Math.cos(a) * reach,
      dz: Math.sin(a) * reach,
      r: radius * (0.22 + rnd() * 0.3),
    })
  }
  return out
}

/** The blotch's farthest edge from its centre, for keeping it on the tray. */
export const blotchExtent = (blobs: readonly Blob[]) =>
  Math.max(...blobs.map((b) => Math.hypot(b.dx, b.dz) + b.r))
