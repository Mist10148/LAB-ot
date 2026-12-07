/**
 * A cheap colour signature per detected box (P8-127, docs/plans/detection-accuracy.md §1):
 * the tracker uses it with the box's place so a fast pan or a slow phone does not turn the
 * same cup into a new item, and two items of different colours side by side never swap.
 *
 * Read from the 320 px letterboxed RGBA image the model already got (no extra canvas
 * draw), over the box's inner 60% (less table), on a grid of at most 16 × 16 samples:
 * - 12 hues × 2 saturation levels for coloured pixels (saturation ≥ 0.2, value ≥ 0.15);
 * - 4 grey levels for the rest (glass, white, black);
 * L1-normalised, so 28 numbers that sum to 1. `ml/appearance.py` computes the same numbers
 * for the evaluation (a parity test keeps them equal).
 *
 * Pure, relative imports only (the evaluation harness runs it in Node). No image is kept.
 */

export const SIG_BINS = 28
const HUES = 12
const GREYS = 4
/** Share of the box's width and height sampled, around its centre. */
const INNER = 0.6
/** At most this many samples along each side. */
const GRID = 16

export interface LbBox {
  /** Box in the letterboxed image's pixels. */
  x1: number
  y1: number
  x2: number
  y2: number
}

/** The bin of one pixel. */
export function binOf(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const v = max / 255
  const s = max === 0 ? 0 : (max - min) / max
  if (s < 0.2 || v < 0.15) return HUES * 2 + Math.min(GREYS - 1, Math.floor(v * GREYS))
  const d = max - min
  let h: number
  if (max === r) h = ((g - b) / d + 6) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  const hue = Math.min(HUES - 1, Math.floor((h / 6) * HUES))
  return hue * 2 + (s < 0.5 ? 0 : 1)
}

/** The signature of a box in an RGBA image `size` pixels square. */
export function signature(rgba: ArrayLike<number>, size: number, box: LbBox): number[] {
  const out = new Array<number>(SIG_BINS).fill(0)
  const w = box.x2 - box.x1
  const h = box.y2 - box.y1
  const x0 = box.x1 + (w * (1 - INNER)) / 2
  const y0 = box.y1 + (h * (1 - INNER)) / 2
  const nx = Math.max(1, Math.min(GRID, Math.round(w * INNER)))
  const ny = Math.max(1, Math.min(GRID, Math.round(h * INNER)))
  let n = 0
  for (let j = 0; j < ny; j++) {
    const y = Math.floor(y0 + ((j + 0.5) * h * INNER) / ny)
    if (y < 0 || y >= size) continue
    for (let i = 0; i < nx; i++) {
      const x = Math.floor(x0 + ((i + 0.5) * w * INNER) / nx)
      if (x < 0 || x >= size) continue
      const k = (y * size + x) * 4
      out[binOf(rgba[k], rgba[k + 1], rgba[k + 2])]++
      n++
    }
  }
  if (n) for (let i = 0; i < SIG_BINS; i++) out[i] = Math.round((out[i] / n) * 1000) / 1000
  return out
}

/** Bhattacharyya coefficient: 1 for the same colours, 0 for none in common. */
export function similarity(
  a: readonly number[] | undefined,
  b: readonly number[] | undefined,
): number {
  if (!a || !b || a.length !== b.length) return NaN
  let s = 0
  for (let i = 0; i < a.length; i++) s += Math.sqrt(a[i] * b[i])
  return Math.min(1, s)
}

/** A weighted mix of two signatures (weight `w` for `b`). */
export function blend(a: readonly number[] | undefined, b: readonly number[], w: number): number[] {
  if (!a || a.length !== b.length) return [...b]
  return a.map((v, i) => v * (1 - w) + b[i] * w)
}

/** A deterministic test image (the parity fixture uses the same formula in Python). */
export function testImage(size: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4
      px[k] = (x * 7 + y * 3) % 256
      px[k + 1] = (x * 2 + y * 11) % 256
      px[k + 2] = (x * 13 + y * 5) % 256
      px[k + 3] = 255
    }
  return px
}
