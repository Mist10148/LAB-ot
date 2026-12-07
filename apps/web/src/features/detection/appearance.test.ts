import fixture from './appearance.fixture.json'
import { binOf, blend, signature, similarity, SIG_BINS, testImage } from './appearance'

/** `appearance.fixture.json` is shared with ml/tests/test_appearance.py: both agree. */
const BOXES = [
  { x1: 10, y1: 20, x2: 90, y2: 140 },
  { x1: 150.5, y1: 60.25, x2: 300, y2: 110 },
  { x1: 0, y1: 0, x2: 8, y2: 8 },
  { x1: 200, y1: 200, x2: 330, y2: 330 },
]

describe('appearance signature (P8-127)', () => {
  it('bins pure colours and greys apart', () => {
    const red = binOf(220, 20, 20)
    const blue = binOf(20, 20, 220)
    const white = binOf(250, 250, 250)
    const black = binOf(5, 5, 5)
    expect(new Set([red, blue, white, black]).size).toBe(4)
    expect(white).toBeGreaterThanOrEqual(24)
  })

  it('sums to 1 and compares like with like', () => {
    const px = testImage(320)
    const a = signature(px, 320, BOXES[0])
    expect(a).toHaveLength(SIG_BINS)
    expect(a.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 2)
    expect(similarity(a, a)).toBeCloseTo(1, 2)
    expect(similarity(a, signature(px, 320, BOXES[1]))).toBeLessThan(0.95)
    expect(similarity(a, undefined)).toBeNaN()
    expect(blend(undefined, a, 0.2)).toEqual(a)
  })

  it('matches the shared fixture (Python computes the same numbers)', () => {
    const px = testImage(320)
    expect(fixture.boxes).toEqual(BOXES)
    expect(BOXES.map((b) => signature(px, 320, b))).toEqual(fixture.sigs)
  })
})
