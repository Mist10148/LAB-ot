/**
 * Find the four corner markers of the Paper Mode sheet and straighten the page (P7-03),
 * or, on plain paper without markers, find the page edges or use the corners the students
 * mark (P7-22, pageEdges.ts).
 *
 * Runs entirely on the device, on one still photo. The caller passes pixels in, gets
 * pixels or a reason back, and nothing is stored or sent.
 */
import { createDetector } from '../markers/markers'
import type { ArucoDetector, ArucoMarker } from '../../vendor/js-aruco2/aruco.js'
import {
  CORNERS,
  PAPER_SHEET,
  cornerForId,
  markerPageCorners,
  type Corner,
  type Point,
} from './sheet'
import {
  invert,
  isConvexQuad,
  polygonArea,
  project,
  reprojectionError,
  solveHomography,
  type Homography,
} from '../markers/homography'
import {
  detectPageEdges,
  orderCorners,
  quadHomography,
  quadProblem,
  type Quad,
  type QuadProblem,
} from './pageEdges'

/** RGBA pixels, compatible with the browser's ImageData. */
export interface PixelImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

export type ScanFailureReason =
  /** None of the sheet's markers were seen. */
  | 'no_markers'
  /** Some, but not all four, corner markers were seen. */
  | 'missing_markers'
  /** All four were seen, but they do not fit a flat, unmirrored page well enough. */
  | 'bad_geometry'

/** How the page was found: printed markers, plain-page edges, or corners the students marked. */
export type ScanMethod = 'markers' | 'edges' | 'corners'

export interface ScanSuccess {
  ok: true
  method: ScanMethod
  /** The page's corners in the photo (TL, TR, BR, BL), px. */
  corners: Quad
  /** The straightened page, PAPER_SHEET.page at `pxPerMm`. */
  page: PixelImage
  pxPerMm: number
  /** Page (mm) → photo (px). */
  homography: Homography
  /** Markers only: RMS distance between the 16 marker corners and the fitted page, px. */
  errorPx?: number
}

export interface ScanFailure {
  ok: false
  reason: ScanFailureReason
  found: Corner[]
  missing: Corner[]
}

export type ScanResult = ScanSuccess | ScanFailure

export interface ScanOptions {
  /** Resolution of the straightened page. 3 px/mm gives 630 × 891 for A4. */
  pxPerMm?: number
}

/** Largest allowed RMS corner error, as a share of the mean marker side in the photo. */
export const MAX_ERROR_SHARE = 0.06
/** The page must cover at least this share of the photo to be readable. */
export const MIN_PAGE_SHARE = 0.08

let detector: ArucoDetector | null = null
function getDetector(): ArucoDetector {
  // The shared dictionary (as the renderer), accepting close matches only.
  detector ??= createDetector()
  return detector
}

const perimeter = (q: readonly Point[]) =>
  q.reduce(
    (s, p, i) => s + Math.hypot(q[(i + 1) % q.length].x - p.x, q[(i + 1) % q.length].y - p.y),
    0,
  )

/** Detect the sheet's markers, keeping the largest detection per corner. */
export function findSheetMarkers(img: PixelImage): Partial<Record<Corner, ArucoMarker>> {
  const out: Partial<Record<Corner, ArucoMarker>> = {}
  for (const m of getDetector().detect(img)) {
    const corner = cornerForId(m.id)
    if (!corner || m.corners.length !== 4) continue
    const prev = out[corner]
    if (!prev || perimeter(m.corners) > perimeter(prev.corners)) out[corner] = m
  }
  return out
}

/**
 * Fit the page from detected markers and check it is plausible. Exported for tests that
 * feed marker corners directly.
 */
export function fitPage(
  markers: Partial<Record<Corner, { corners: Point[] }>>,
  imageSize: { width: number; height: number },
): { ok: true; homography: Homography; errorPx: number } | ScanFailure {
  const found = CORNERS.filter((c) => markers[c])
  const missing = CORNERS.filter((c) => !markers[c])
  if (!found.length) return { ok: false, reason: 'no_markers', found, missing }
  if (missing.length) return { ok: false, reason: 'missing_markers', found, missing }

  const pagePts: Point[] = []
  const imgPts: Point[] = []
  for (const c of CORNERS) {
    pagePts.push(...markerPageCorners(c))
    imgPts.push(...markers[c]!.corners)
  }
  const bad: ScanFailure = { ok: false, reason: 'bad_geometry', found, missing }
  const H = solveHomography(pagePts, imgPts)
  if (!H || !invert(H)) return bad

  const errorPx = reprojectionError(H, pagePts, imgPts)
  const meanSide =
    CORNERS.reduce((s, c) => s + perimeter(markers[c]!.corners) / 4, 0) / CORNERS.length
  if (!(errorPx <= Math.max(1.5, MAX_ERROR_SHARE * meanSide))) return bad

  // The page outline must stay a convex, non-mirrored quadrilateral of a useful size.
  const { w, h } = PAPER_SHEET.page
  const outline = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ].map((p) => project(H, p))
  if (!isConvexQuad(outline)) return bad
  // Page and photo both have y pointing down, so a true view keeps a positive area.
  const area = polygonArea(outline)
  if (!(area > MIN_PAGE_SHARE * imageSize.width * imageSize.height)) return bad

  return { ok: true, homography: H, errorPx }
}

/** Resample the photo onto the flat page (bilinear). Pixels outside the photo are white. */
export function rectify(img: PixelImage, H: Homography, pxPerMm: number): PixelImage {
  const width = Math.round(PAPER_SHEET.page.w * pxPerMm)
  const height = Math.round(PAPER_SHEET.page.h * pxPerMm)
  const out = new Uint8ClampedArray(width * height * 4)
  const { data, width: sw, height: sh } = img
  for (let v = 0; v < height; v++) {
    for (let u = 0; u < width; u++) {
      const p = project(H, { x: (u + 0.5) / pxPerMm, y: (v + 0.5) / pxPerMm })
      const x = p.x - 0.5
      const y = p.y - 0.5
      const o = (v * width + u) * 4
      out[o + 3] = 255
      if (!(x >= 0 && y >= 0 && x <= sw - 1 && y <= sh - 1)) {
        out[o] = out[o + 1] = out[o + 2] = 255
        continue
      }
      const x0 = Math.floor(x)
      const y0 = Math.floor(y)
      const x1 = Math.min(x0 + 1, sw - 1)
      const y1 = Math.min(y0 + 1, sh - 1)
      const fx = x - x0
      const fy = y - y0
      for (let ch = 0; ch < 3; ch++) {
        const a = data[(y0 * sw + x0) * 4 + ch]
        const b = data[(y0 * sw + x1) * 4 + ch]
        const c = data[(y1 * sw + x0) * 4 + ch]
        const d = data[(y1 * sw + x1) * 4 + ch]
        out[o + ch] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
      }
    }
  }
  return { width, height, data: out }
}

const pageOutline = (H: Homography): Quad => {
  const { w, h } = PAPER_SHEET.page
  return [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ].map((p) => project(H, p)) as Quad
}

/** Detect, validate and straighten. Never reports success without all four markers. */
export function scanSheet(img: PixelImage, opts: ScanOptions = {}): ScanResult {
  const pxPerMm = opts.pxPerMm ?? 3
  const fit = fitPage(findSheetMarkers(img), img)
  if (!fit.ok) return fit
  return {
    ok: true,
    method: 'markers',
    corners: pageOutline(fit.homography),
    page: rectify(img, fit.homography, pxPerMm),
    pxPerMm,
    homography: fit.homography,
    errorPx: fit.errorPx,
  }
}

/**
 * Straighten a plain page from its four corners in the photo (found or marked), or say
 * why those corners cannot be a page. The corners may come in any order.
 */
export function straightenPage(
  img: PixelImage,
  points: readonly Point[],
  method: Exclude<ScanMethod, 'markers'>,
  opts: ScanOptions = {},
): ScanSuccess | { ok: false; problem: QuadProblem } {
  const problem = quadProblem(points, img)
  if (problem) return { ok: false, problem }
  const corners = orderCorners(points)
  const H = quadHomography(corners)
  if (!H) return { ok: false, problem: 'not_convex' }
  const pxPerMm = opts.pxPerMm ?? 3
  return { ok: true, method, corners, page: rectify(img, H, pxPerMm), pxPerMm, homography: H }
}

/** Shorter side a photo needs before it is worth scanning, px. */
export const MIN_PHOTO_SIDE = 200

/** What one photo gave: a straightened page, corners to check, or a reason it failed. */
export type PhotoScan =
  | { kind: 'page'; result: ScanSuccess }
  /** No markers, and the page edges are unclear or missing: the students mark the corners. */
  | { kind: 'corners'; guess: Quad | null }
  | { kind: 'failed'; failure: ScanFailure | { ok: false; reason: 'photo_small' } }

/**
 * Scan a photo of either paper (P7-22). The printed sheet's markers come first and are the
 * reliable route. A sheet with only some markers seen fails as before, so a covered marker
 * is never silently replaced by a guess. With no markers at all the page is treated as plain
 * paper: a clear outline is straightened at once; an unclear one is offered for checking.
 */
export function scanPhoto(img: PixelImage, opts: ScanOptions = {}): PhotoScan {
  if (Math.min(img.width, img.height) < MIN_PHOTO_SIDE)
    return { kind: 'failed', failure: { ok: false, reason: 'photo_small' } }
  const sheet = scanSheet(img, opts)
  if (sheet.ok) return { kind: 'page', result: sheet }
  if (sheet.reason !== 'no_markers') return { kind: 'failed', failure: sheet }
  const guess = detectPageEdges(img)
  if (guess?.confident) {
    const page = straightenPage(img, guess.corners, 'edges', opts)
    if (page.ok) return { kind: 'page', result: page }
  }
  return { kind: 'corners', guess: guess?.corners ?? null }
}
