import { describe, expect, it } from 'vitest'
import { project } from '../markers/homography'
import { fitPage, scanSheet, type PixelImage } from './scan'
import { CORNERS, PAPER_SHEET, markerCells, markerOrigin, markerPageCorners } from './sheet'
import { syntheticPhoto } from './synthetic'

// Synthetic photos are drawn in plain JS, so give these tests some time.
const slow = { timeout: 30000 }

const tilted = {
  width: 700,
  height: 900,
  pageCorners: [
    { x: 95, y: 70 },
    { x: 620, y: 105 },
    { x: 650, y: 840 },
    { x: 55, y: 800 },
  ] as [
    { x: number; y: number },
    { x: number; y: number },
    { x: number; y: number },
    { x: number; y: number },
  ],
}

/** Grey level of the straightened page at a point in mm. */
function shadeAt(img: PixelImage, pxPerMm: number, x: number, y: number) {
  const u = Math.floor(x * pxPerMm)
  const v = Math.floor(y * pxPerMm)
  return img.data[(v * img.width + u) * 4]
}

function mirror(img: PixelImage): PixelImage {
  const out = new Uint8ClampedArray(img.data.length)
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const s = (y * img.width + (img.width - 1 - x)) * 4
      out.set(img.data.subarray(s, s + 4), (y * img.width + x) * 4)
    }
  return { ...img, data: out }
}

describe('scanSheet with synthetic photos (P7-03)', () => {
  it('finds all four markers in a tilted photo and straightens the page', slow, () => {
    const result = scanSheet(syntheticPhoto(tilted), { pxPerMm: 3 })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.page.width).toBe(630)
    expect(result.page.height).toBe(891)
    expect(result.errorPx).toBeLessThan(2)
    // The printed sheet is found by its markers, and its outline is reported (P7-22).
    expect(result.method).toBe('markers')
    result.corners.forEach((p, i) => {
      expect(Math.hypot(p.x - tilted.pageCorners[i].x, p.y - tilted.pageCorners[i].y)).toBeLessThan(
        3,
      )
    })
    // Marker cells land where the sheet says they are: sample each cell centre.
    for (const c of CORNERS) {
      const cells = markerCells(PAPER_SHEET.markerIds[c])
      const cell = PAPER_SHEET.marker.size / cells.length
      const o = markerOrigin(c)
      let agree = 0
      cells.forEach((row, r) =>
        row.forEach((black, k) => {
          const v = shadeAt(result.page, 3, o.x + (k + 0.5) * cell, o.y + (r + 0.5) * cell)
          if (black === v < 128) agree++
        }),
      )
      expect(agree).toBe(cells.length ** 2)
    }
    // Blank paper between the markers stays light.
    expect(shadeAt(result.page, 3, 105, 150)).toBeGreaterThan(200)
  })

  it('restores the orientation of an upside-down page', slow, () => {
    const [a, b, c, d] = tilted.pageCorners
    const result = scanSheet(syntheticPhoto({ ...tilted, pageCorners: [c, d, a, b] }))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    // The page's top-left marker border is still at the top left after straightening.
    expect(shadeAt(result.page, 3, 11, 11)).toBeLessThan(128)
    expect(shadeAt(result.page, 3, 5, 5)).toBeGreaterThan(200)
  })

  it('reports a covered corner as missing instead of succeeding', slow, () => {
    const result = scanSheet(syntheticPhoto({ ...tilted, cover: ['br'] }))
    expect(result).toMatchObject({ ok: false, reason: 'missing_markers', missing: ['br'] })
    if (!result.ok) expect(result.found).toEqual(['tl', 'tr', 'bl'])
  })

  it('reports no markers for a photo without the sheet', () => {
    const width = 320
    const height = 240
    const data = new Uint8ClampedArray(width * height * 4).fill(180)
    expect(scanSheet({ width, height, data })).toMatchObject({
      ok: false,
      reason: 'no_markers',
      missing: ['tl', 'tr', 'br', 'bl'],
    })
  })

  it('never accepts a mirrored photo (front camera) as a valid page', slow, () => {
    expect(scanSheet(mirror(syntheticPhoto(tilted))).ok).toBe(false)
  })
})

describe('fitPage validation', () => {
  const size = { width: 700, height: 900 }
  const H = [2.5, 0.1, 100, 0.05, 2.6, 60, 0.0001, 0.0002, 1]
  const markersFrom = (map: (p: { x: number; y: number }) => { x: number; y: number }) =>
    Object.fromEntries(CORNERS.map((c) => [c, { corners: markerPageCorners(c).map(map) }]))

  it('accepts markers that agree with one flat page', () => {
    const fit = fitPage(
      markersFrom((p) => project(H, p)),
      size,
    )
    expect(fit.ok).toBe(true)
  })

  it('rejects markers that do not fit one flat page', () => {
    const good = markersFrom((p) => project(H, p))
    // Swap two markers, as if the corners were detected from two different sheets.
    const swapped = { ...good, tr: good.bl, bl: good.tr }
    expect(fitPage(swapped, size)).toMatchObject({ ok: false, reason: 'bad_geometry' })
  })

  it('rejects a page that is too small in the photo to read', () => {
    const tiny = markersFrom((p) => ({ x: 300 + p.x * 0.2, y: 300 + p.y * 0.2 }))
    expect(fitPage(tiny, size)).toMatchObject({ ok: false, reason: 'bad_geometry' })
  })

  it('rejects a mirrored page even when the geometry is consistent', () => {
    const flipped = markersFrom((p) => {
      const q = project(H, p)
      return { x: size.width - q.x, y: q.y }
    })
    expect(fitPage(flipped, size)).toMatchObject({ ok: false, reason: 'bad_geometry' })
  })
})
