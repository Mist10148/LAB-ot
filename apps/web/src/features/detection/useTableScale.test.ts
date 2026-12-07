import { CARD, cardMarkerCorners } from '@/features/print/cardLayout'
import { scaleFrom } from './useTableScale'
import { measure } from './size'

describe('scaleFrom (P8-93)', () => {
  it('measures from the size card’s one marker', () => {
    // The card's marker seen straight on at 3 px per mm, offset to (200, 300).
    const corners = cardMarkerCorners().map((p) => ({ x: 200 + p.x * 3, y: 300 + p.y * 3 }))
    const H = scaleFrom(new Map([[CARD.marker.id, { corners }]]), { width: 1280, height: 720 })
    expect(H).not.toBeNull()
    // A 70 mm wide item standing on the table is 210 px wide in this view.
    const s = measure({ x1: 500, y1: 100, x2: 710, y2: 385 }, H!)!
    expect(s.w).toBeCloseTo(70, 1)
    expect(s.h).toBeCloseTo(95, 1)
  })

  it('finds nothing without markers', () => {
    expect(scaleFrom(new Map(), { width: 1280, height: 720 })).toBeNull()
  })
})
