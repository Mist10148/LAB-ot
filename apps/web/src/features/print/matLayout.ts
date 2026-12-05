/**
 * Where everything is on the printed reference mat (P2-12), in mm on A4 landscape. The
 * mat *is* the camera frame of the lesson's colour guide: a guide region at x = 0.43 of
 * the frame sits at 0.43 × 297 mm on the mat. So when the mat fills the camera frame
 * the on-screen guide boxes line up with it, and once its corner markers are found the
 * colour reader samples exactly the mat's own white strip and cup circles (P3-05).
 *
 * Four ArUco markers (IDs 4–7; the Paper Mode sheet uses 0–3) sit in the corners with
 * a quiet zone around them. Pure, imported with relative paths (Node prints it too).
 */
import type { ColorGuide, Rect } from '../../content/types.ts'
import type { Point } from '../markers/homography.ts'

export type MatCorner = 'tl' | 'tr' | 'br' | 'bl'
export const MAT_CORNERS: readonly MatCorner[] = ['tl', 'tr', 'br', 'bl']

export const MAT = {
  /** A4 landscape, mm. */
  page: { w: 297, h: 210 },
  /** Side of each marker's black square, its distance from the page edge, and the white
   *  margin kept clear around it (mm). */
  marker: { size: 20, inset: 5, quiet: 4 },
  markerIds: { tl: 4, tr: 5, br: 6, bl: 7 } as Record<MatCorner, number>,
} as const

export const MAT_IDS: ReadonlySet<number> = new Set(Object.values(MAT.markerIds))

/** Top-left of a marker's black square, mm. */
export function matMarkerOrigin(corner: MatCorner): Point {
  const { w, h } = MAT.page
  const { size, inset } = MAT.marker
  return {
    x: corner === 'tl' || corner === 'bl' ? inset : w - inset - size,
    y: corner === 'tl' || corner === 'tr' ? inset : h - inset - size,
  }
}

/** Which corner a marker ID belongs to on the mat. */
export const matCornerForId = (id: number): MatCorner | undefined =>
  MAT_CORNERS.find((c) => MAT.markerIds[c] === id)

/** A marker's four corners in mm, in the detector's order (its top-left, clockwise). */
export function matMarkerCorners(id: number): Point[] {
  const corner = matCornerForId(id)
  if (!corner) throw new Error(`Marker ${id} is not on the mat`)
  const { x, y } = matMarkerOrigin(corner)
  const s = MAT.marker.size
  return [
    { x, y },
    { x: x + s, y },
    { x: x + s, y: y + s },
    { x, y: y + s },
  ]
}

/** The page outline, mm (for the plane-fit checks). */
export const MAT_OUTLINE: readonly Point[] = [
  { x: 0, y: 0 },
  { x: MAT.page.w, y: 0 },
  { x: MAT.page.w, y: MAT.page.h },
  { x: 0, y: MAT.page.h },
]

/** A colour-guide rectangle (camera frame, 0–1) on the mat, mm. */
export const rectOnMat = (r: Rect): Rect => ({
  x: r.x * MAT.page.w,
  y: r.y * MAT.page.h,
  w: r.w * MAT.page.w,
  h: r.h * MAT.page.h,
})

/** The mat's parts for a lesson: the white strip and one circle per cup region. */
export function matParts(guide: ColorGuide) {
  return {
    white: rectOnMat(guide.white),
    cups: guide.regions.map((r) => {
      const m = rectOnMat(r)
      return {
        id: r.id,
        label: r.label.en,
        cx: m.x + m.w / 2,
        cy: m.y + m.h / 2,
        r: Math.min(m.w, m.h) * 0.45,
        rect: m,
      }
    }),
  }
}
