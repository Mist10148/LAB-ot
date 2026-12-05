/**
 * Test helper: draws the Paper Mode sheet as a camera would see it, through a perspective
 * transform. Used only by unit tests (no canvas needed).
 */
import { invert, project, solveHomography, type Homography } from '../markers/homography'
import { CORNERS, PAPER_SHEET, markerCells, markerOrigin, type Corner, type Point } from './sheet'
import type { PixelImage } from './scan'

export interface PhotoOptions {
  width: number
  height: number
  /** Where the page's four corners (TL, TR, BR, BL) land in the photo, px. */
  pageCorners: [Point, Point, Point, Point]
  /** Corners to hide, as if a hand or shadow covered the marker. */
  cover?: Corner[]
  /** Grey level of the background around the page. */
  background?: number
}

/** Page brightness at a point in mm (0 = black, 255 = white). */
export function pageShade(p: Point, cover: Corner[] = []): number {
  const { w, h } = PAPER_SHEET.page
  if (p.x < 0 || p.y < 0 || p.x > w || p.y > h) return -1
  const size = PAPER_SHEET.marker.size
  for (const c of CORNERS) {
    const o = markerOrigin(c)
    if (p.x >= o.x && p.y >= o.y && p.x < o.x + size && p.y < o.y + size) {
      if (cover.includes(c)) return 205 // skin-tone grey patch over the marker
      const cells = markerCells(PAPER_SHEET.markerIds[c])
      const n = cells.length
      const col = Math.floor(((p.x - o.x) / size) * n)
      const row = Math.floor(((p.y - o.y) / size) * n)
      return cells[row][col] ? 20 : 245
    }
  }
  // Nearest drawing dot, found arithmetically (checking every dot per pixel is slow).
  const g = PAPER_SHEET.grid
  const col = Math.round((p.x - g.x0) / g.step)
  const row = Math.round((p.y - g.y0) / g.step)
  if (col >= 0 && row >= 0 && col < g.cols && row < g.rows) {
    const dx = p.x - (g.x0 + col * g.step)
    const dy = p.y - (g.y0 + row * g.step)
    if (dx * dx + dy * dy < 0.49) return 120
  }
  return 245
}

export function pageToPhoto(opts: PhotoOptions): Homography {
  const { w, h } = PAPER_SHEET.page
  const H = solveHomography(
    [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ],
    opts.pageCorners,
  )
  if (!H) throw new Error('bad test page corners')
  return H
}

/** Render a synthetic photo of the sheet (2×2 supersampling for anti-aliased edges). */
export function syntheticPhoto(opts: PhotoOptions): PixelImage {
  const H = pageToPhoto(opts)
  const inv = invert(H)!
  const { width, height } = opts
  const bg = opts.background ?? 90
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0
      for (const [dx, dy] of [
        [0.25, 0.25],
        [0.75, 0.25],
        [0.25, 0.75],
        [0.75, 0.75],
      ]) {
        const s = pageShade(project(inv, { x: x + dx, y: y + dy }), opts.cover)
        sum += s < 0 ? bg : s
      }
      const o = (y * width + x) * 4
      data[o] = data[o + 1] = data[o + 2] = sum / 4
      data[o + 3] = 255
    }
  }
  return { width, height, data }
}
