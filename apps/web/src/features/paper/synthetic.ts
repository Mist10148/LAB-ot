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

export interface PlainPhotoOptions {
  width: number
  height: number
  /** Where the page's four corners (TL, TR, BR, BL) land in the photo, px. */
  pageCorners: [Point, Point, Point, Point]
  /** Page size, mm (a notebook page by default). */
  page?: { w: number; h: number }
  /** Grey level of the paper and of the table around it. */
  paper?: number
  background?: number
  /** Draw faint notebook ruling every 8 mm. */
  ruled?: boolean
}

/**
 * Brightness of a plain notebook page at a point in mm: paper, optional ruling, and a
 * hand-drawn-looking setup (a cup, a cloth curve and an arrow) in dark pen.
 */
export function plainShade(p: Point, opts: Pick<PlainPhotoOptions, 'page' | 'paper' | 'ruled'>) {
  const { w, h } = opts.page ?? { w: 148, h: 210 }
  if (p.x < 0 || p.y < 0 || p.x > w || p.y > h) return -1
  const ink = 35
  const near = (d: number) => Math.abs(d) < 0.6
  // Cup: an open-topped box.
  if ((near(p.x - 40) || near(p.x - 70)) && p.y > 100 && p.y < 150) return ink
  if (near(p.y - 150) && p.x > 40 && p.x < 70) return ink
  // Cloth: a sagging curve over the cup.
  if (p.x > 35 && p.x < 75 && near(p.y - (95 + 0.02 * (p.x - 55) ** 2 * -1 + 8))) return ink
  // Arrow from another cup.
  if (near(p.y - 70) && p.x > 80 && p.x < 115) return ink
  if (opts.ruled && Math.abs(((p.y + 4) % 8) - 4) < 0.25) return 205
  return opts.paper ?? 240
}

/** Render a synthetic photo of a plain page (2×2 supersampling). */
export function plainPagePhoto(opts: PlainPhotoOptions): PixelImage {
  const { w, h } = opts.page ?? { w: 148, h: 210 }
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
  const inv = invert(H)!
  const bg = opts.background ?? 90
  const data = new Uint8ClampedArray(opts.width * opts.height * 4)
  for (let y = 0; y < opts.height; y++)
    for (let x = 0; x < opts.width; x++) {
      let sum = 0
      for (const [dx, dy] of [
        [0.25, 0.25],
        [0.75, 0.25],
        [0.25, 0.75],
        [0.75, 0.75],
      ]) {
        const s = plainShade(project(inv, { x: x + dx, y: y + dy }), opts)
        sum += s < 0 ? bg : s
      }
      const o = (y * opts.width + x) * 4
      data[o] = data[o + 1] = data[o + 2] = sum / 4
      data[o + 3] = 255
    }
  return { width: opts.width, height: opts.height, data }
}
