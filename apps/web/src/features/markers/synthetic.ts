/**
 * Test helper: a synthetic camera photo of any printed plane (the reference mat, the
 * Paper Mode sheet) seen through a perspective transform. No canvas needed. Used only
 * by unit tests.
 */
import { invert, project, solveHomography, type Homography, type Point } from './homography'
import { markerCells } from './markers'

export type RGB = readonly [number, number, number]

export interface PlanePhoto {
  width: number
  height: number
  /** Plane size, mm. */
  plane: { w: number; h: number }
  /** Where the plane's corners (TL, TR, BR, BL) land in the photo, px. */
  corners: [Point, Point, Point, Point]
  /** Colour of the plane at a point in mm, or null outside anything drawn (white). */
  shade: (p: Point) => RGB | null
  /** Colour around the plane. */
  background?: RGB
  /** Multiplies every colour (a warm or dim light), per channel. */
  light?: RGB
}

export function planeToPhoto(o: Pick<PlanePhoto, 'plane' | 'corners'>): Homography {
  const { w, h } = o.plane
  const H = solveHomography(
    [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ],
    o.corners,
  )
  if (!H) throw new Error('bad test plane corners')
  return H
}

/** Render the photo (2×2 supersampling for anti-aliased edges), RGBA. */
export function photoOfPlane(o: PlanePhoto) {
  const inv = invert(planeToPhoto(o))!
  const { width, height, plane } = o
  const bg = o.background ?? [90, 90, 90]
  const light = o.light ?? [1, 1, 1]
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0]
      for (const [dx, dy] of [
        [0.25, 0.25],
        [0.75, 0.25],
        [0.25, 0.75],
        [0.75, 0.75],
      ]) {
        const p = project(inv, { x: x + dx, y: y + dy })
        const inside = p.x >= 0 && p.y >= 0 && p.x <= plane.w && p.y <= plane.h
        const c = inside ? (o.shade(p) ?? [245, 245, 245]) : bg
        for (let i = 0; i < 3; i++) sum[i] += c[i] * (inside ? light[i] : 1)
      }
      const i4 = (y * width + x) * 4
      data[i4] = sum[0] / 4
      data[i4 + 1] = sum[1] / 4
      data[i4 + 2] = sum[2] / 4
      data[i4 + 3] = 255
    }
  }
  return { width, height, data }
}

/** Shade of a marker drawn at `origin` with side `size` (mm), or null outside it. */
export function markerShade(id: number, origin: Point, size: number, p: Point): RGB | null {
  if (p.x < origin.x || p.y < origin.y || p.x >= origin.x + size || p.y >= origin.y + size)
    return null
  const cells = markerCells(id)
  const n = cells.length
  const black =
    cells[Math.floor(((p.y - origin.y) / size) * n)][Math.floor(((p.x - origin.x) / size) * n)]
  return black ? [20, 20, 20] : [245, 245, 245]
}
