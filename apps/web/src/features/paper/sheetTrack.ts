/**
 * Where the printed Paper Mode sheet is in a live camera frame (P7-07): the same marker
 * fit the scan and the printed mat use, with this sheet's marker IDs and geometry. Pure
 * functions, so the tracking can be tested without a camera.
 */
import { project, type Homography, type Point } from '@/features/markers/homography'
import { fitPlane } from '@/features/markers/markers'
import { CORNERS, PAPER_SHEET, cornerForId, markerPageCorners } from './sheet'

/** Marker IDs of the sheet, for the marker worker. */
export const SHEET_IDS: number[] = CORNERS.map((c) => PAPER_SHEET.markerIds[c])

/** The page's outline, mm (TL, TR, BR, BL). */
const OUTLINE: Point[] = [
  { x: 0, y: 0 },
  { x: PAPER_SHEET.page.w, y: 0 },
  { x: PAPER_SHEET.page.w, y: PAPER_SHEET.page.h },
  { x: 0, y: PAPER_SHEET.page.h },
]

/**
 * At least three of the four markers must be seen: two would stretch the page's far
 * corners out of a short baseline, and a live overlay on a guessed page would mislead.
 */
export const MIN_SHEET_MARKERS = 3

/**
 * The page (mm) → frame (px) homography from the markers seen in one frame, or null when
 * too few are seen or they do not fit a flat, unmirrored, big-enough page.
 */
export function fitSheet(
  markers: ReadonlyMap<number, { corners: Point[] }>,
  size: { width: number; height: number },
): Homography | null {
  const mine = new Map([...markers].filter(([id]) => cornerForId(id) !== undefined))
  const fit = fitPlane(
    mine,
    (id) => {
      const c = cornerForId(id)
      return c ? markerPageCorners(c) : []
    },
    OUTLINE,
    size,
    { minMarkers: MIN_SHEET_MARKERS, minAreaShare: 0.02 },
  )
  return fit?.homography ?? null
}

/**
 * Blend a new fit into the last one so the overlay does not jitter. Each matrix is
 * normalised so its last entry is 1, then averaged entry by entry: fine for the small
 * moves between frames, and a large jump (the page was moved) is followed at once.
 */
export function smoothHomography(
  prev: Homography | null,
  next: Homography,
  alpha = 0.5,
): Homography {
  const norm = (h: Homography) => h.map((v) => v / h[8])
  const b = norm(next)
  if (!prev) return b
  const a = norm(prev)
  // A move of a page corner bigger than a quarter of the page's diagonal is a new view,
  // not jitter, and is followed at once.
  const move = Math.max(
    ...OUTLINE.map((p) => {
      const pa = project(a, p)
      const pb = project(b, p)
      return Math.hypot(pa.x - pb.x, pa.y - pb.y)
    }),
  )
  const tl = project(b, OUTLINE[0])
  const br = project(b, OUTLINE[2])
  if (move > 0.25 * Math.hypot(br.x - tl.x, br.y - tl.y)) return b
  return b.map((v, i) => alpha * v + (1 - alpha) * a[i])
}

/** A page point (mm) in the frame, px. */
export const sheetToFrame = (h: Homography, p: Point): Point => project(h, p)
