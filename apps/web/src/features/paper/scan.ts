/**
 * Find the four corner markers of the Paper Mode sheet and straighten the page (P7-03).
 *
 * Runs entirely on the device. The caller passes pixels in, gets pixels or a reason back,
 * and nothing is stored or sent.
 */
import { AR } from '../../vendor/js-aruco2/aruco.js'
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
} from './homography'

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

export interface ScanSuccess {
  ok: true
  /** The straightened page, PAPER_SHEET.page at `pxPerMm`. */
  page: PixelImage
  pxPerMm: number
  /** Page (mm) → photo (px). */
  homography: Homography
  /** RMS distance between the 16 detected marker corners and the fitted page, in pixels. */
  errorPx: number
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
  // Same dictionary name as the renderer (PAPER_SHEET), so print and scan always agree.
  detector ??= new AR.Detector({ dictionaryName: PAPER_SHEET.dictionary })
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

/** Detect, validate and straighten. Never reports success without all four markers. */
export function scanSheet(img: PixelImage, opts: ScanOptions = {}): ScanResult {
  const pxPerMm = opts.pxPerMm ?? 3
  const fit = fitPage(findSheetMarkers(img), img)
  if (!fit.ok) return fit
  return {
    ok: true,
    page: rectify(img, fit.homography, pxPerMm),
    pxPerMm,
    homography: fit.homography,
    errorPx: fit.errorPx,
  }
}
