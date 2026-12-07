/**
 * Scan quality hints (P8-130, docs/plans/detection-accuracy.md §4): a short hint instead
 * of counting badly when the picture is blurred by motion, too dark, too bright, or cuts
 * items off at the frame's edge. Pure; the worker measures, this decides.
 *
 * Thresholds were measured on the evaluation sets (240 held-out images, 320 px, the grey
 * image at 160 px): the variance of the Laplacian (Pech-Pacheco et al. 2000) of sharp
 * images had a 10th percentile of 324, of a 15 px motion blur 77; a scene darkened to a
 * quarter had a mean of 32 with 43% of its pixels under 30; brightened 2.2× it had 63% of
 * its pixels over 225. Sharpness depends on the scene, so a frame also counts as blurred
 * when it falls well below this scan's recent sharpest frame.
 */

export interface FrameQuality {
  /** Variance of the Laplacian of the grey image (higher is sharper). */
  blur: number
  /** Mean grey level, 0–255. */
  mean: number
  /** Share of pixels under 30 and over 225. */
  dark: number
  bright: number
}

export type QualityHint = 'holdStill' | 'moreLight' | 'tooBright' | 'stepBack'

export const BLUR_MIN = 100
/** Blurred when under this share of the scan's sharpest recent frame. */
export const BLUR_DROP = 0.35
export const DARK_MEAN = 50
export const DARK_SHARE = 0.35
export const BRIGHT_SHARE = 0.4
/** Half or more of the boxes cut by the frame's edge (with at least two boxes). */
export const EDGE_SHARE = 0.5
/** A problem must last this long to show a hint, and be gone this long to clear it, ms. */
export const SHOW_MS = 800
export const CLEAR_MS = 1200
/** How long the sharpest recent frame is remembered, ms. */
const PEAK_MS = 3000

/** Measures a frame: `rgba` is the model's square input, `region` the picture inside it. */
export function measureQuality(
  rgba: ArrayLike<number>,
  size: number,
  region: { x: number; y: number; w: number; h: number },
): FrameQuality {
  // Grey at half resolution: about 160 × 160 samples at 320 px.
  const step = 2
  const x0 = Math.ceil(region.x)
  const y0 = Math.ceil(region.y)
  const nx = Math.max(0, Math.floor((region.w - 1) / step))
  const ny = Math.max(0, Math.floor((region.h - 1) / step))
  const g = new Float32Array(nx * ny)
  let sum = 0
  let dark = 0
  let bright = 0
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = Math.min(size - 1, x0 + i * step)
      const y = Math.min(size - 1, y0 + j * step)
      const k = (y * size + x) * 4
      const v = (rgba[k] * 299 + rgba[k + 1] * 587 + rgba[k + 2] * 114) / 1000
      g[j * nx + i] = v
      sum += v
      if (v < 30) dark++
      else if (v > 225) bright++
    }
  const n = nx * ny
  if (!n) return { blur: 0, mean: 0, dark: 0, bright: 0 }
  let lsum = 0
  let lsq = 0
  let m = 0
  for (let j = 1; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      const c = j * nx + i
      const l = 4 * g[c] - g[c - 1] - g[c + 1] - g[c - nx] - g[c + nx]
      lsum += l
      lsq += l * l
      m++
    }
  const mean = m ? lsum / m : 0
  return {
    blur: m ? lsq / m - mean * mean : 0,
    mean: sum / n,
    dark: dark / n,
    bright: bright / n,
  }
}

/** Whether one frame is blurred, judged against `peak`, the scan's recent sharpest. */
export function isBlurred(q: FrameQuality, peak: number): boolean {
  return q.blur < BLUR_MIN || (peak > 0 && q.blur < peak * BLUR_DROP)
}

/** The problem with one frame, most important first (light before sharpness). */
export function problemOf(q: FrameQuality, peak: number, edge: number): QualityHint | null {
  if (q.mean < DARK_MEAN || q.dark > DARK_SHARE) return 'moreLight'
  if (q.bright > BRIGHT_SHARE) return 'tooBright'
  if (isBlurred(q, peak)) return 'holdStill'
  if (edge >= EDGE_SHARE) return 'stepBack'
  return null
}

/**
 * Follows the scan's frames and gives at most one hint at a time, with hysteresis: a
 * problem shows after `SHOW_MS` and clears after `CLEAR_MS` without it, so one odd frame
 * never makes a hint flicker.
 */
export class QualityMonitor {
  private peaks: { at: number; blur: number }[] = []
  private since: { hint: QualityHint; at: number } | null = null
  private clearSince = -1
  hint: QualityHint | null = null

  reset() {
    this.peaks = []
    this.since = null
    this.clearSince = -1
    this.hint = null
  }

  /** The sharpest frame of the last few seconds. */
  peak(now: number): number {
    this.peaks = this.peaks.filter((p) => now - p.at <= PEAK_MS)
    return this.peaks.reduce((m, p) => Math.max(m, p.blur), 0)
  }

  /**
   * One frame: its quality, and the share of its boxes cut by the frame's edge (`boxes`
   * of them). Returns whether this frame is blurred (the tracker then neither confirms
   * nor misses anything on it) and the hint to show.
   */
  update(
    q: FrameQuality,
    now: number,
    cut = 0,
    boxes = 0,
  ): { blurred: boolean; hint: QualityHint | null } {
    const peak = this.peak(now)
    const blurred = isBlurred(q, peak)
    // A blurred frame does not raise the peak (a sharp one after it would look blurred).
    if (!blurred) this.peaks.push({ at: now, blur: q.blur })
    const edge = boxes >= 2 ? cut / boxes : 0
    const problem = problemOf(q, peak, edge)
    if (problem) {
      this.clearSince = -1
      if (this.since?.hint !== problem) this.since = { hint: problem, at: now }
      if (now - this.since.at >= SHOW_MS) this.hint = problem
    } else {
      this.since = null
      if (this.hint) {
        if (this.clearSince < 0) this.clearSince = now
        if (now - this.clearSince >= CLEAR_MS) {
          this.hint = null
          this.clearSince = -1
        }
      }
    }
    return { blurred, hint: this.hint }
  }
}
