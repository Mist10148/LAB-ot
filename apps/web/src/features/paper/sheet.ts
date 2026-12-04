/**
 * Paper Mode lab setup sheet (P7-02): the one place that defines the printed sheet.
 *
 * The renderer (setupSheetSvg) and the scanner (scan.ts) both read PAPER_SHEET and the
 * same marker dictionary, so the printed markers and the detector can never disagree on
 * dictionary, IDs, size or position.
 *
 * Pure apart from the vendored dictionary, and imported with relative paths, so
 * `scripts/export-print.mjs` can render the sheet in Node too.
 *
 * A4 portrait, units in mm. Print at 100% ("actual size"), not "fit to page".
 */
import { AR } from '../../vendor/js-aruco2/aruco.js'
import type { ArucoDictionary } from '../../vendor/js-aruco2/aruco.js'

export type Corner = 'tl' | 'tr' | 'br' | 'bl'
export const CORNERS: readonly Corner[] = ['tl', 'tr', 'br', 'bl']

export interface Point {
  x: number
  y: number
}

export const PAPER_SHEET = {
  id: 'lab-setup',
  version: 1,
  /** A4 portrait, mm. */
  page: { w: 210, h: 297 },
  /** js-aruco2 dictionary: 6×6 data bits, minimum Hamming distance 12. */
  dictionary: 'ARUCO_MIP_36h12',
  /** Side of each marker's black square and its distance from the page edges, mm. */
  marker: { size: 24, inset: 10 },
  /** One distinct ID per corner, so the page orientation is always known. */
  markerIds: { tl: 0, tr: 1, br: 2, bl: 3 } as Record<Corner, number>,
  /** Drawing dots: top-left dot, number of dots across and down, and spacing, mm. */
  grid: { x0: 25, y0: 55, cols: 17, rows: 20, step: 10 },
} as const

let dictionary: ArucoDictionary | null = null
/** The marker dictionary shared by the renderer and the detector. */
export function markerDictionary(): ArucoDictionary {
  dictionary ??= new AR.Dictionary(PAPER_SHEET.dictionary)
  return dictionary
}

/** Top-left corner of a marker's black square on the page, mm. */
export function markerOrigin(corner: Corner): Point {
  const { w, h } = PAPER_SHEET.page
  const { size, inset } = PAPER_SHEET.marker
  return {
    x: corner === 'tl' || corner === 'bl' ? inset : w - inset - size,
    y: corner === 'tl' || corner === 'tr' ? inset : h - inset - size,
  }
}

/**
 * The four corners of a marker's black square on the page, in the order the detector
 * reports them: the marker's own top-left first, then clockwise.
 */
export function markerPageCorners(corner: Corner): Point[] {
  const { x, y } = markerOrigin(corner)
  const s = PAPER_SHEET.marker.size
  return [
    { x, y },
    { x: x + s, y },
    { x: x + s, y: y + s },
    { x, y: y + s },
  ]
}

/** Which corner an ID belongs to, or undefined for IDs that are not on this sheet. */
export function cornerForId(id: number): Corner | undefined {
  return CORNERS.find((c) => PAPER_SHEET.markerIds[c] === id)
}

/**
 * Marker cells including the black border, row by row: true = black.
 * In the dictionary, a data bit of 1 is printed white.
 */
export function markerCells(id: number): boolean[][] {
  const dict = markerDictionary()
  const code = dict.codeList[id]
  if (code === undefined) throw new Error(`Marker ${id} is not in ${PAPER_SHEET.dictionary}`)
  const n = dict.markSize
  const inner = n - 2
  return Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => {
      if (r === 0 || c === 0 || r === n - 1 || c === n - 1) return true
      return code[(r - 1) * inner + (c - 1)] !== '1'
    }),
  )
}

/** Centres of the drawing dots, mm. */
export function gridDots(): Point[] {
  const { x0, y0, cols, rows, step } = PAPER_SHEET.grid
  const dots: Point[] = []
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) dots.push({ x: x0 + c * step, y: y0 + r * step })
  return dots
}

export interface SetupSheetText {
  title: string
  /** Short drawing guidance, one line each (two or three lines fit). */
  steps: string[]
  /** e.g. "Print at 100% (actual size) on A4 paper." */
  footer: string
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function markerSvg(corner: Corner): string {
  const cells = markerCells(PAPER_SHEET.markerIds[corner])
  const cell = PAPER_SHEET.marker.size / cells.length
  const { x, y } = markerOrigin(corner)
  const rects: string[] = []
  // One rect per horizontal run of black cells keeps the SVG small and crisp.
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
  return `<g class="marker" data-corner="${corner}" data-id="${PAPER_SHEET.markerIds[corner]}" fill="#000" shape-rendering="crispEdges">${rects.join('')}</g>`
}

/** The printable sheet as an SVG string. All text is escaped. */
export function setupSheetSvg(text: SetupSheetText): string {
  const { w, h } = PAPER_SHEET.page
  const { size, inset } = PAPER_SHEET.marker
  const { x0, y0, cols, rows, step } = PAPER_SHEET.grid
  const textX = inset + size + 6
  const textW = w - 2 * textX
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" font-family="Inter, Arial, sans-serif">`,
    `<rect width="${w}" height="${h}" fill="#fff"/>`,
    ...CORNERS.map(markerSvg),
    `<text x="${w / 2}" y="${inset + 8}" font-size="6" font-weight="800" text-anchor="middle" fill="#0c6a60">${esc(text.title)}</text>`,
  ]
  text.steps.slice(0, 3).forEach((s, i) => {
    // Long lines are squeezed to fit between the two top markers instead of overlapping them.
    const fit = s.length > 64 ? ` textLength="${textW}" lengthAdjust="spacingAndGlyphs"` : ''
    parts.push(
      `<text x="${w / 2}" y="${inset + 16 + i * 5}" font-size="3.6" text-anchor="middle" fill="#333"${fit}>${esc(`${i + 1}. ${s}`)}</text>`,
    )
  })
  // Light frame around the drawing area, then the dots students draw between.
  const pad = step / 2
  parts.push(
    `<rect x="${x0 - pad}" y="${y0 - pad}" width="${(cols - 1) * step + 2 * pad}" height="${(rows - 1) * step + 2 * pad}" rx="2" fill="none" stroke="#c9d6d4" stroke-width="0.4"/>`,
    `<g fill="#7a8a88">${gridDots()
      .map((d) => `<circle cx="${d.x}" cy="${d.y}" r="0.7"/>`)
      .join('')}</g>`,
    `<text x="${w / 2}" y="${h - inset - size / 2 + 1.5}" font-size="3.4" text-anchor="middle" fill="#555">${esc(text.footer)}</text>`,
    `<text x="${w / 2}" y="${h - inset - size / 2 + 6.5}" font-size="2.6" text-anchor="middle" fill="#888">LAB-ot · ${PAPER_SHEET.id} v${PAPER_SHEET.version} · ${PAPER_SHEET.dictionary} ${CORNERS.map((c) => PAPER_SHEET.markerIds[c]).join(' ')}</text>`,
    '</svg>',
  )
  return parts.join('\n')
}
