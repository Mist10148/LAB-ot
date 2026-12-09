import { describe, expect, it } from 'vitest'
import { placeLabels, type Anchor } from './placeLabels'

const view = { width: 400, height: 800 }
const card = (id: string, x: number, y: number): Anchor => ({ id, x, y, w: 160, h: 60 })

describe('placeLabels (P8-290)', () => {
  it('a lone card sits just above its object, centred, with no leader line', () => {
    const [p] = placeLabels([card('a', 200, 400)], view)
    expect(p.left).toBe(120)
    expect(p.top + p.h).toBeLessThanOrEqual(400)
    expect(p.top + p.h).toBeGreaterThan(370)
    expect(p.leader).toBe(false)
  })

  it('cards never overlap', () => {
    const out = placeLabels(
      [card('a', 200, 400), card('b', 210, 405), card('c', 190, 410), card('d', 220, 395)],
      view,
    )
    for (const a of out)
      for (const b of out)
        if (a !== b)
          expect(
            a.left < b.left + b.w &&
              b.left < a.left + a.w &&
              a.top < b.top + b.h &&
              b.top < a.top + a.h,
          ).toBe(false)
    // The ones that moved get a leader line back to their object.
    expect(out.filter((p) => p.leader).length).toBeGreaterThan(0)
  })

  it('cards stay inside the view and its safe area', () => {
    const inset = { top: 40, right: 10, bottom: 30, left: 10 }
    const out = placeLabels(
      [card('l', 5, 10), card('r', 398, 790), card('m', 200, 50)],
      view,
      inset,
    )
    for (const p of out) {
      expect(p.left).toBeGreaterThanOrEqual(inset.left)
      expect(p.left + p.w).toBeLessThanOrEqual(view.width - inset.right)
      expect(p.top).toBeGreaterThanOrEqual(inset.top)
      expect(p.top + p.h).toBeLessThanOrEqual(view.height - inset.bottom)
    }
  })

  it('objects off screen get no card', () => {
    expect(
      placeLabels([card('gone', -20, 300), card('here', 100, 300)], view).map((p) => p.id),
    ).toEqual(['here'])
  })

  it('keeps the anchor point for the leader line', () => {
    const [p] = placeLabels([card('a', 150, 300)], view)
    expect([p.ax, p.ay]).toEqual([150, 300])
  })
})
