/**
 * Printed ArUco markers, shared by everything LAB-ot prints and reads (P2-12, P3-05,
 * P5-04, and Paper Mode's sheet): one dictionary, the drawing of a marker, a detector
 * that only accepts close matches, and the plane fit from detected markers.
 *
 * Pure apart from the vendored detector, and imported with relative paths, so
 * `scripts/export-print.mjs` can draw markers in Node too.
 */
import { AR } from '../../vendor/js-aruco2/aruco.js'
import type {
  ArucoDetector,
  ArucoDictionary,
  ArucoImage,
  ArucoMarker,
} from '../../vendor/js-aruco2/aruco.js'
import {
  invert,
  isConvexQuad,
  polygonArea,
  project,
  reprojectionError,
  solveHomography,
  type Homography,
  type Point,
} from './homography.ts'

/** js-aruco2 dictionary: 6×6 data bits, minimum Hamming distance 12. */
export const DICTIONARY = 'ARUCO_MIP_36h12'

/**
 * The most wrong bits a marker may have and still count. The library's default accepts
 * anything under the dictionary's distance (11 of 36 bits), which lets noise read as a
 * real ID; 4 keeps a wide safety margin while tolerating blur and glare.
 */
export const MAX_HAMMING = 4

let dictionary: ArucoDictionary | null = null
/** The marker dictionary shared by every printer and detector. */
export function markerDictionary(): ArucoDictionary {
  dictionary ??= new AR.Dictionary(DICTIONARY)
  return dictionary
}

/**
 * Marker cells including the black border, row by row: true = black.
 * In the dictionary, a data bit of 1 is printed white.
 */
export function markerCells(id: number): boolean[][] {
  const dict = markerDictionary()
  const code = dict.codeList[id]
  if (code === undefined) throw new Error(`Marker ${id} is not in ${DICTIONARY}`)
  const n = dict.markSize
  const inner = n - 2
  return Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => {
      if (r === 0 || c === 0 || r === n - 1 || c === n - 1) return true
      return code[(r - 1) * inner + (c - 1)] !== '1'
    }),
  )
}

/**
 * One marker as SVG: a black square of side `size` (mm) at (x, y), one rect per run of
 * black cells (small and crisp). `attrs` is added to the group (escaped by the caller).
 */
export function markerSvg(id: number, x: number, y: number, size: number, attrs = ''): string {
  const cells = markerCells(id)
  const cell = size / cells.length
  const rects: string[] = []
  cells.forEach((row, r) => {
    let c = 0
    while (c < row.length) {
      if (!row[c]) {
        c++
        continue
      }
      const start = c
      while (c < row.length && row[c]) c++
      rects.push(
        `<rect x="${(x + start * cell).toFixed(3)}" y="${(y + r * cell).toFixed(3)}" width="${((c - start) * cell).toFixed(3)}" height="${cell.toFixed(3)}"/>`,
      )
    }
  })
  const lead = attrs ? `${attrs} ` : ''
  return `<g class="marker" ${lead}data-id="${id}" fill="#000" shape-rendering="crispEdges">${rects.join('')}</g>`
}

/** A detector for the shared dictionary that only accepts close matches. */
export function createDetector(maxHammingDistance = MAX_HAMMING): ArucoDetector {
  return new AR.Detector({ dictionaryName: DICTIONARY, maxHammingDistance })
}

const perimeter = (q: readonly Point[]) =>
  q.reduce(
    (s, p, i) => s + Math.hypot(q[(i + 1) % q.length].x - p.x, q[(i + 1) % q.length].y - p.y),
    0,
  )

/** Detected markers with the given IDs, keeping the largest detection of each. */
export function findMarkers(
  detector: ArucoDetector,
  img: ArucoImage,
  ids: ReadonlySet<number>,
): Map<number, ArucoMarker> {
  const out = new Map<number, ArucoMarker>()
  for (const m of detector.detect(img)) {
    if (!ids.has(m.id) || m.corners.length !== 4) continue
    const prev = out.get(m.id)
    if (!prev || perimeter(m.corners) > perimeter(prev.corners)) out.set(m.id, m)
  }
  return out
}

export interface PlaneFit {
  /** Plane (mm) → image (px). */
  homography: Homography
  /** RMS corner error, px. */
  errorPx: number
  /** How many markers the fit used. */
  markers: number
}

/**
 * Fits a printed plane from its detected markers: each marker's four corners in mm
 * (from `cornersMm(id)`) against where they were seen. Needs at least `minMarkers`
 * (two markers give eight points, enough for a homography). Checks the fit error and
 * that the plane's outline stays a convex, non-mirrored, big-enough quadrilateral.
 */
export function fitPlane(
  markers: ReadonlyMap<number, { corners: Point[] }>,
  cornersMm: (id: number) => Point[],
  outlineMm: readonly Point[],
  imageSize: { width: number; height: number },
  { minMarkers = 2, maxErrorShare = 0.06, minAreaShare = 0.04 } = {},
): PlaneFit | null {
  if (markers.size < minMarkers) return null
  const model: Point[] = []
  const seen: Point[] = []
  let sides = 0
  for (const [id, m] of markers) {
    model.push(...cornersMm(id))
    seen.push(...m.corners)
    sides += perimeter(m.corners) / 4
  }
  const H = solveHomography(model, seen)
  if (!H || !invert(H)) return null
  const errorPx = reprojectionError(H, model, seen)
  if (!(errorPx <= Math.max(1.5, maxErrorShare * (sides / markers.size)))) return null
  const outline = outlineMm.map((p) => project(H, p))
  if (!isConvexQuad(outline)) return null
  if (!(polygonArea(outline) > minAreaShare * imageSize.width * imageSize.height)) return null
  return { homography: H, errorPx, markers: markers.size }
}

export type { ArucoDetector, ArucoImage, ArucoMarker }
