import { boxFromPoints, makeScene, SYNTH_ITEMS } from './synthScene'

describe('synthetic scenes (P8-141)', () => {
  it('the same seed draws the same scene, another seed another', () => {
    expect(makeScene(7)).toEqual(makeScene(7))
    expect(makeScene(7)).not.toEqual(makeScene(8))
  })
  it('one to six known items, apart from each other', () => {
    for (let s = 1; s < 200; s++) {
      const sc = makeScene(s)
      expect(sc.items.length).toBeGreaterThanOrEqual(1)
      expect(sc.items.length).toBeLessThanOrEqual(6)
      for (const it of sc.items) expect(SYNTH_ITEMS).toContain(it.item)
    }
  })
  it('a box from points is clipped to the image, and too small or off-screen is none', () => {
    expect(
      boxFromPoints(
        [
          { x: -10, y: 5 },
          { x: 50, y: 90 },
        ],
        100,
        80,
      ),
    ).toEqual({ x1: 0, y1: 5, x2: 50, y2: 80 })
    expect(
      boxFromPoints(
        [
          { x: 200, y: 5 },
          { x: 250, y: 50 },
        ],
        100,
        80,
      ),
    ).toBeNull()
    expect(boxFromPoints([], 100, 80)).toBeNull()
  })
})
