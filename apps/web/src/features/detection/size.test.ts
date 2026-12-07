import { solveHomography } from '../markers/homography'
import { CARD, cardMarkerCorners, sizeCardSvg } from '../print/cardLayout'
import { matchSize, measure, settleBySize } from './size'

describe('size from a printed marker (P8-93)', () => {
  // A camera looking straight down at 2 px per mm, the table's origin at (100, 50).
  const H = solveHomography(
    [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ],
    [
      { x: 100, y: 50 },
      { x: 300, y: 50 },
      { x: 300, y: 250 },
      { x: 100, y: 250 },
    ],
  )!

  it('measures a box’s width on the table and its height at the base’s scale', () => {
    const s = measure({ x1: 200, y1: 60, x2: 340, y2: 250 }, H)!
    expect(s.w).toBeCloseTo(70, 5)
    expect(s.h).toBeCloseTo(95, 5)
  })

  it('tells a 100 mL from a 250 mL beaker, and a cup from a beaker', () => {
    expect(matchSize({ w: 51, h: 69 })?.id).toBe('beaker100')
    expect(matchSize({ w: 69, h: 96 })?.id).toBe('beaker250')
    expect(matchSize({ w: 93, h: 75 })?.id).toBe('cup9oz')
    expect(matchSize({ w: 300, h: 20 })).toBeNull()
  })

  it('prints a card whose marker is 40 mm', () => {
    const c = cardMarkerCorners()
    expect(c[1].x - c[0].x).toBe(40)
    expect(CARD.marker.id).toBe(8)
    expect(sizeCardSvg('Size card', 'Lay it flat <here>')).toContain('&lt;here&gt;')
  })
})

describe('settling look-alikes by size (P8-134)', () => {
  it('a 9 oz cup and a 250 mL beaker are told apart by their size', () => {
    expect(settleBySize(['lab_beaker', 'cup'], 'cup9oz')).toBe('cup')
    expect(settleBySize(['lab_beaker', 'cup'], 'beaker250')).toBe('lab_beaker')
    expect(settleBySize(['bottle', 'lab_conical_flask'], 'flask250')).toBe('lab_conical_flask')
  })
  it('keeps the question when the size does not decide it', () => {
    expect(settleBySize(['lab_beaker', 'cup'], null)).toBeNull()
    expect(settleBySize(['lab_beaker', 'cup'], 'jar')).toBeNull()
  })
})
