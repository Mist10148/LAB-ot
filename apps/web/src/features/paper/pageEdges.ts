/**
 * Plain-paper scan (P7-22): find an ordinary notebook or scratch-paper page in one still
 * photo, or take the four corners the students tap, and straighten that page.
 *
 * Runs entirely on the device, on the captured photo only: nothing is stored, sent or
 * tracked after the photo is taken. The printed ArUco sheet (scan.ts) stays the reliable
 * route; this is for groups without a printer.
 *
 * Edge finding is deliberately simple (no image library): the page is the largest bright
 * region against a darker background. Its corners are the region's extreme points, and the
 * result is "confident" only when the region fills that quadrilateral, has clear contrast and
 * does not run off the photo. Anything less is shown as a suggestion the students correct.
 */
import {
  invert,
  isConvexQuad,
  polygonArea,
  solveHomography,
  type Homography,
  type Point,
} from '../markers/homography'
import { PAPER_SHEET } from './sheet'
import type { PixelImage } from './scan'

/** A page outline in the photo, px: top left, top right, bottom right, bottom left. */
export type Quad = [Point, Point, Point, Point]

export type QuadProblem =
  /** Fewer than four corners were marked. */
  | 'too_few'
  /** Two corners (almost) coincide. */
  | 'too_close'
  /** The corners do not make a convex page shape. */
  | 'not_convex'
  /** The marked page is too small a part of the photo to read. */
  | 'too_small'

/** The page must cover at least this share of the photo (as for the printed sheet). */
export const MIN_PLAIN_PAGE_SHARE = 0.08
/** Corners closer than this share of the photo's shorter side count as one point. */
const MIN_CORNER_GAP = 0.04
/** Working size for edge finding: long side, px. */
const WORK_SIDE = 400
/** Least brightness difference between the page and its background (0–255). */
const MIN_CONTRAST = 40

/**
 * Put four points in page order (top left, top right, bottom right, bottom left), however
 * they were tapped: clockwise around their centre, starting at the one nearest the photo's
 * top-left. Tapping out of order can never cross the outline.
 */
export function orderCorners(pts: readonly Point[]): Quad {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length
  // Photo y points down, so increasing atan2 runs clockwise on screen.
  const sorted = [...pts].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx),
  )
  let start = 0
  sorted.forEach((p, i) => {
    if (p.x + p.y < sorted[start].x + sorted[start].y) start = i
  })
  return [0, 1, 2, 3].map((k) => sorted[(start + k) % 4]) as Quad
}

/** Why these corners cannot be a page, or null when they can. */
export function quadProblem(
  pts: readonly Point[],
  size: { width: number; height: number },
): QuadProblem | null {
  if (pts.length < 4) return 'too_few'
  const gap = MIN_CORNER_GAP * Math.min(size.width, size.height)
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++)
      if (Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) < gap) return 'too_close'
  const q = orderCorners(pts)
  if (!isConvexQuad(q)) return 'not_convex'
  if (!(polygonArea(q) > MIN_PLAIN_PAGE_SHARE * size.width * size.height)) return 'too_small'
  return null
}

/**
 * Page (mm) → photo (px) for a marked page. The page is mapped onto the sheet's A4
 * portrait frame, so recognition and the setup editor use the same coordinates as the
 * printed sheet; a page of another shape is stretched to fit.
 */
export function quadHomography(q: Quad): Homography | null {
  const { w, h } = PAPER_SHEET.page
  const H = solveHomography(
    [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ],
    q,
  )
  return H && invert(H) ? H : null
}

export interface PageGuess {
  /** Where the page seems to be in the photo, px. */
  corners: Quad
  /** True only when the outline is clear enough to use without the students checking it. */
  confident: boolean
}

/** Grey, downscaled copy of the photo (box average), and its scale. */
function workingGrey(img: PixelImage) {
  const s = Math.min(1, WORK_SIDE / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * s))
  const h = Math.max(1, Math.round(img.height * s))
  const sum = new Float32Array(w * h)
  const cnt = new Uint16Array(w * h)
  for (let y = 0; y < img.height; y++) {
    const gy = Math.min(h - 1, Math.floor(y * s))
    for (let x = 0; x < img.width; x++) {
      const o = (y * img.width + x) * 4
      const g = Math.min(w - 1, Math.floor(x * s))
      sum[gy * w + g] += 0.299 * img.data[o] + 0.587 * img.data[o + 1] + 0.114 * img.data[o + 2]
      cnt[gy * w + g]++
    }
  }
  const grey = new Float32Array(w * h)
  for (let i = 0; i < grey.length; i++) grey[i] = cnt[i] ? sum[i] / cnt[i] : 0
  // A light 3×3 blur, so ruled lines and pencil marks do not split the page.
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let t = 0
      let n = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          t += grey[yy * w + xx]
          n++
        }
      out[y * w + x] = t / n
    }
  return { grey: out, w, h, s: w / img.width }
}

/** Otsu's threshold of a grey image. */
function otsu(grey: Float32Array): number {
  const hist = new Array<number>(256).fill(0)
  for (const v of grey) hist[Math.max(0, Math.min(255, Math.round(v)))]++
  const total = grey.length
  let sumAll = 0
  for (let i = 0; i < 256; i++) sumAll += i * hist[i]
  let wB = 0
  let sumB = 0
  let best = 0
  let thr = 128
  for (let t = 0; t < 256; t++) {
    wB += hist[t]
    if (!wB) continue
    const wF = total - wB
    if (!wF) break
    sumB += t * hist[t]
    const mB = sumB / wB
    const mF = (sumAll - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > best) {
      best = between
      thr = t
    }
  }
  return thr
}

/**
 * Look for a page in the photo. Null when nothing page-like is there at all; otherwise the
 * best outline, marked confident only when it is clear.
 */
export function detectPageEdges(img: PixelImage): PageGuess | null {
  if (img.width < 16 || img.height < 16) return null
  const { grey, w, h, s } = workingGrey(img)
  const thr = otsu(grey)
  const bright = new Uint8Array(w * h)
  let nb = 0
  let sb = 0
  let sd = 0
  for (let i = 0; i < grey.length; i++) {
    if (grey[i] > thr) {
      bright[i] = 1
      nb++
      sb += grey[i]
    } else sd += grey[i]
  }
  if (!nb || nb === grey.length) return null
  const contrast = sb / nb - sd / (grey.length - nb)

  // Largest bright region (4-connected).
  const label = new Int32Array(w * h).fill(-1)
  const stack: number[] = []
  let bestId = -1
  let bestSize = 0
  let id = 0
  for (let i = 0; i < bright.length; i++) {
    if (!bright[i] || label[i] >= 0) continue
    let size = 0
    label[i] = id
    stack.push(i)
    while (stack.length) {
      const p = stack.pop()!
      size++
      const x = p % w
      const y = (p - x) / w
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, p + w]) {
        if (q < 0 || q >= bright.length || !bright[q] || label[q] >= 0) continue
        label[q] = id
        stack.push(q)
      }
    }
    if (size > bestSize) {
      bestSize = size
      bestId = id
    }
    id++
  }
  if (bestId < 0) return null

  // Filled area: the region plus any holes (the drawing itself), i.e. everything that the
  // outside cannot reach without crossing the region.
  const outside = new Uint8Array(w * h)
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x)
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1)
  while (stack.length) {
    const p = stack.pop()!
    if (outside[p] || label[p] === bestId) continue
    outside[p] = 1
    const x = p % w
    const y = (p - x) / w
    if (x > 0) stack.push(p - 1)
    if (x < w - 1) stack.push(p + 1)
    if (y > 0) stack.push(p - w)
    if (y < h - 1) stack.push(p + w)
  }
  let filled = 0
  let onBorder = 0
  const pts: Point[] = []
  for (let p = 0; p < label.length; p++) {
    if (outside[p]) continue
    filled++
    if (label[p] !== bestId) continue
    const x = p % w
    const y = (p - x) / w
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) onBorder++
    pts.push({ x: x + 0.5, y: y + 0.5 })
  }

  // Two candidate outlines: extremes along the diagonals (an upright page) and along the
  // axes (a page turned about 45°). The larger one fits the page.
  const ext = (f: (p: Point) => number, max: boolean) =>
    pts.reduce((a, b) => ((max ? f(b) > f(a) : f(b) < f(a)) ? b : a))
  const diagonal = [
    ext((p) => p.x + p.y, false),
    ext((p) => p.x - p.y, true),
    ext((p) => p.x + p.y, true),
    ext((p) => p.x - p.y, false),
  ]
  const axes = [
    ext((p) => p.y, false),
    ext((p) => p.x, true),
    ext((p) => p.y, true),
    ext((p) => p.x, false),
  ]
  const area = (q: Point[]) => Math.abs(polygonArea(orderCorners(q)))
  const best = orderCorners(area(axes) > area(diagonal) * 1.05 ? axes : diagonal)
  const corners = best.map((p) => ({ x: p.x / s, y: p.y / s })) as Quad

  const quadArea = Math.abs(polygonArea(best))
  const fill = quadArea > 0 ? filled / quadArea : 0
  const confident =
    contrast >= MIN_CONTRAST &&
    onBorder <= 0.01 * 2 * (w + h) &&
    fill >= 0.93 &&
    fill <= 1.06 &&
    quadProblem(corners, img) === null
  return { corners, confident }
}
