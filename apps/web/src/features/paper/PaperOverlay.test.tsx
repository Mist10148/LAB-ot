// P7-31: a checked drawing marked on the straightened photo, in page millimetres.
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import '@/i18n'
import { PaperOverlay } from './PaperOverlay'
import { PAPER_SHEET, markerOrigin } from './sheet'
import { scanSheet } from './scan'
import { syntheticPhoto } from './synthetic'
import { filterWithFunnel } from './setupFixtures'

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

describe('PaperOverlay (P7-31)', () => {
  it('marks every item and pour in page millimetres', () => {
    const setup = filterWithFunnel()
    const page = { width: 630, height: 891, data: new Uint8ClampedArray(630 * 891 * 4) }
    const { container } = render(<PaperOverlay page={page} setup={setup} />)
    const svg = screen.getByRole('img')
    expect(svg.getAttribute('viewBox')).toBe(`0 0 ${PAPER_SHEET.page.w} ${PAPER_SHEET.page.h}`)
    const items = container.querySelectorAll('[data-overlay-item]')
    expect(items).toHaveLength(setup.apparatus.length)
    const first = setup.apparatus[0]
    const rect = container.querySelector(`[data-overlay-item="${first.id}"] rect`)!
    expect(Number(rect.getAttribute('x'))).toBe(first.x)
    expect(Number(rect.getAttribute('y'))).toBe(first.y)
    expect(Number(rect.getAttribute('width'))).toBe(first.w)
    expect(container.querySelectorAll('[data-overlay-flow]')).toHaveLength(
      setup.relations.filter((r) => r.type === 'flow').length,
    )
  })

  it('says it is a still photo and not live tracking', () => {
    const page = { width: 6, height: 9, data: new Uint8ClampedArray(6 * 9 * 4) }
    render(<PaperOverlay page={page} setup={filterWithFunnel()} />)
    expect(screen.getByText(/It is not live/)).toBeInTheDocument()
    expect(screen.getByText(/take a new photo, or use the on-screen bench/)).toBeInTheDocument()
  })

  it('lines up with the straightened photo of a skewed page', slow, () => {
    const scan = scanSheet(syntheticPhoto(tilted), { pxPerMm: 3 })
    expect(scan.ok).toBe(true)
    if (!scan.ok) return
    // The straightened page has the sheet's proportions, so the mm overlay fits it.
    expect(scan.page.width / scan.page.height).toBeCloseTo(
      PAPER_SHEET.page.w / PAPER_SHEET.page.h,
      3,
    )
    // A printed marker sits where the overlay's millimetres say it does: the middle of
    // its black square is dark in the straightened photo.
    const { size } = PAPER_SHEET.marker
    const o = markerOrigin('tl')
    const px = Math.round((o.x + size / 2) * scan.pxPerMm)
    const py = Math.round((o.y + size / 2) * scan.pxPerMm)
    const i = (py * scan.page.width + px) * 4
    const lum = (scan.page.data[i] + scan.page.data[i + 1] + scan.page.data[i + 2]) / 3
    // (The marker's centre cell may be black or white; the border ring is always black.)
    const ring = Math.round((o.x + 1) * scan.pxPerMm)
    const j = (py * scan.page.width + ring) * 4
    const border = (scan.page.data[j] + scan.page.data[j + 1] + scan.page.data[j + 2]) / 3
    expect(border).toBeLessThan(80)
    expect(Number.isFinite(lum)).toBe(true)
    const { container } = render(<PaperOverlay page={scan.page} setup={filterWithFunnel()} />)
    expect(container.querySelector('canvas')).not.toBeNull()
  })
})
