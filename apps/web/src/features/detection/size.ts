/**
 * Real size from the printed mat or size card (docs/plans/scan-accuracy.md §7). Once its
 * markers are found, a homography maps the table (mm) to the image (px). An item's width
 * is the distance on the table between its box's bottom corners; its height is the box's
 * height at the scale of its base (mm per px along that bottom edge). Exact for a camera
 * looking straight at the item, an estimate otherwise (shown with "≈").
 * Pure, relative imports only.
 */
import { invert, project, type Homography } from '../markers/homography.ts'
import type { Box } from './tracker.ts'

export interface SizeMm {
  w: number
  h: number
}

/** An item's width and height, mm, from its box and the table → image homography. */
export function measure(box: Box, tableToImage: Homography): SizeMm | null {
  const inv = invert(tableToImage)
  if (!inv) return null
  const a = project(inv, { x: box.x1, y: box.y2 })
  const b = project(inv, { x: box.x2, y: box.y2 })
  const w = Math.hypot(b.x - a.x, b.y - a.y)
  const px = box.x2 - box.x1
  if (!(w > 0) || !(px > 0) || !Number.isFinite(w)) return null
  return { w, h: (box.y2 - box.y1) * (w / px) }
}

export interface KnownSize {
  /** What it is, e.g. "beaker250". */
  id: string
  /** Width (widest diameter) and height, mm. */
  w: number
  h: number
}

/**
 * The items a size can tell apart, mm (bench/catalog.ts references, plus a 100 mL
 * low-form beaker, Ø 50 × 70 mm, from DIN ISO 3819 tables).
 */
export const KNOWN_SIZES: readonly KnownSize[] = [
  { id: 'cup9oz', w: 95.3, h: 73 },
  { id: 'beaker100', w: 50, h: 70 },
  { id: 'beaker250', w: 70, h: 95 },
  { id: 'flask250', w: 85, h: 140 },
  { id: 'bottle500', w: 65, h: 205 },
  { id: 'jar', w: 68, h: 90 },
  { id: 'testTube', w: 16, h: 150 },
]

/**
 * The known item closest to a measured size (mean relative error of width and height),
 * when within `tolerance`; null when nothing fits.
 */
export function matchSize(
  size: SizeMm,
  candidates: readonly KnownSize[] = KNOWN_SIZES,
  tolerance = 0.2,
): { id: string; error: number } | null {
  let best: { id: string; error: number } | null = null
  for (const k of candidates) {
    const error = (Math.abs(size.w - k.w) / k.w + Math.abs(size.h - k.h) / k.h) / 2
    if (error <= tolerance && (!best || error < best.error)) best = { id: k.id, error }
  }
  return best
}

/** The detector labels a known size stands for (P8-134). */
const SIZE_LABELS: Readonly<Record<string, readonly string[]>> = {
  cup9oz: ['cup'],
  beaker100: ['lab_beaker'],
  beaker250: ['lab_beaker'],
  flask250: ['lab_conical_flask'],
  bottle500: ['bottle', 'lab_reagent_bottle'],
}

/**
 * Settles a look-alike question ("Is this a beaker or a cup?") from the item's measured
 * size, when the printed mat or size card is in view: the asked label its size stands
 * for, or null when the size does not tell them apart (the question stays).
 */
export function settleBySize(ask: readonly [string, string], sizeId: string | null): string | null {
  if (!sizeId) return null
  const fits = ask.filter((l) => SIZE_LABELS[sizeId]?.includes(l))
  return fits.length === 1 ? fits[0] : null
}
