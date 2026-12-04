import { describe, expect, it } from 'vitest'
import { AR } from '../../vendor/js-aruco2/aruco.js'
import {
  CORNERS,
  PAPER_SHEET,
  circuitGridSvg,
  cornerForId,
  gridDots,
  markerCells,
  markerDictionary,
  markerOrigin,
  markerPageCorners,
} from './sheet'

const text = { title: 'Grid <1> & co', steps: ['Draw', 'Wire', 'Corners'], footer: 'Print at 100%' }

describe('Paper Mode sheet config (P7-02)', () => {
  it('uses four distinct IDs that exist in the shared dictionary', () => {
    const ids = CORNERS.map((c) => PAPER_SHEET.markerIds[c])
    expect(new Set(ids).size).toBe(4)
    const dict = markerDictionary()
    expect(dict).toBe(markerDictionary()) // one shared instance
    for (const id of ids) expect(dict.codeList[id]).toMatch(/^[01]{36}$/)
    for (const c of CORNERS) expect(cornerForId(PAPER_SHEET.markerIds[c])).toBe(c)
    expect(cornerForId(99)).toBeUndefined()
  })

  it('derives marker cells from the same dictionary the detector loads', () => {
    const detectorDict = new AR.Dictionary(PAPER_SHEET.dictionary)
    for (const c of CORNERS) {
      const id = PAPER_SHEET.markerIds[c]
      const cells = markerCells(id)
      expect(cells).toHaveLength(detectorDict.markSize)
      // Border is black all round; inside, a data bit of 1 is white.
      const n = cells.length
      for (let i = 0; i < n; i++) {
        expect(cells[0][i] && cells[n - 1][i] && cells[i][0] && cells[i][n - 1]).toBe(true)
      }
      const inner = cells
        .slice(1, -1)
        .map((row) =>
          row
            .slice(1, -1)
            .map((black) => (black ? '0' : '1'))
            .join(''),
        )
        .join('')
      expect(inner).toBe(detectorDict.codeList[id])
    }
    expect(() => markerCells(100000)).toThrow()
  })

  it('keeps markers, quiet zones and the drawing grid apart and on the page', () => {
    const { w, h } = PAPER_SHEET.page
    const { size, inset } = PAPER_SHEET.marker
    const cell = size / markerDictionary().markSize
    expect(inset).toBeGreaterThanOrEqual(cell) // white quiet zone of at least one cell
    for (const c of CORNERS) {
      const corners = markerPageCorners(c)
      expect(corners[0]).toEqual(markerOrigin(c))
      expect(corners[2]).toEqual({ x: corners[0].x + size, y: corners[0].y + size })
      for (const p of corners) {
        expect(p.x).toBeGreaterThanOrEqual(inset)
        expect(p.x).toBeLessThanOrEqual(w - inset)
        expect(p.y).toBeGreaterThanOrEqual(inset)
        expect(p.y).toBeLessThanOrEqual(h - inset)
      }
    }
    const dots = gridDots()
    expect(dots).toHaveLength(PAPER_SHEET.grid.cols * PAPER_SHEET.grid.rows)
    const top = inset + size
    const bottom = h - inset - size
    for (const d of dots) {
      expect(d.y).toBeGreaterThan(top + 2 * cell)
      expect(d.y).toBeLessThan(bottom - 2 * cell)
      expect(d.x).toBeGreaterThan(0)
      expect(d.x).toBeLessThan(w)
    }
  })

  it('renders an A4 portrait SVG whose marker rects match the dictionary bits', () => {
    const svg = circuitGridSvg(text)
    expect(svg).toContain('width="210mm" height="297mm"')
    expect(svg).toContain('Grid &lt;1&gt; &amp; co')
    expect((svg.match(/<circle /g) ?? []).length).toBe(gridDots().length)
    for (const c of CORNERS) {
      const id = PAPER_SHEET.markerIds[c]
      const group = svg.match(
        new RegExp(`<g class="marker" data-corner="${c}" data-id="${id}"[^>]*>(.*?)</g>`),
      )
      expect(group).not.toBeNull()
      // Rebuild the cell grid from the printed rects.
      const cells = markerCells(id)
      const n = cells.length
      const size = PAPER_SHEET.marker.size / n
      const o = markerOrigin(c)
      const printed = Array.from({ length: n }, () => new Array<boolean>(n).fill(false))
      for (const m of group![1].matchAll(/x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/g)) {
        const col = Math.round((Number(m[1]) - o.x) / size)
        const row = Math.round((Number(m[2]) - o.y) / size)
        const span = Math.round(Number(m[3]) / size)
        for (let k = 0; k < span; k++) printed[row][col + k] = true
      }
      expect(printed).toEqual(cells)
    }
  })
})
