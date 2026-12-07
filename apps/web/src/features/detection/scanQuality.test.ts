import {
  BLUR_MIN,
  CLEAR_MS,
  measureQuality,
  problemOf,
  QualityMonitor,
  SHOW_MS,
  type FrameQuality,
} from './scanQuality'

const SIZE = 64
/** A square RGBA image from a grey function. */
function image(f: (x: number, y: number) => number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const v = f(x, y)
      px.set([v, v, v, 255], (y * SIZE + x) * 4)
    }
  return px
}
const ALL = { x: 0, y: 0, w: SIZE, h: SIZE }
const good: FrameQuality = { blur: 1500, mean: 130, dark: 0.03, bright: 0.02 }

describe('scan quality (P8-130)', () => {
  it('measures sharp edges as sharp and a flat image as blurred', () => {
    const checks = measureQuality(
      image((x, y) => (((x >> 2) + (y >> 2)) % 2 ? 230 : 40)),
      SIZE,
      ALL,
    )
    const flat = measureQuality(
      image(() => 128),
      SIZE,
      ALL,
    )
    expect(checks.blur).toBeGreaterThan(BLUR_MIN * 10)
    expect(flat.blur).toBeLessThan(1)
    expect(flat.mean).toBeCloseTo(128, 0)
  })

  it('measures a dark and a bright picture', () => {
    expect(
      measureQuality(
        image(() => 10),
        SIZE,
        ALL,
      ).dark,
    ).toBe(1)
    expect(
      measureQuality(
        image(() => 250),
        SIZE,
        ALL,
      ).bright,
    ).toBe(1)
  })

  it('names light before sharpness, and items cut by the edge last', () => {
    expect(problemOf({ ...good, mean: 30, blur: 20 }, 0, 0)).toBe('moreLight')
    expect(problemOf({ ...good, bright: 0.6 }, 0, 0)).toBe('tooBright')
    expect(problemOf({ ...good, blur: 60 }, 0, 0)).toBe('holdStill')
    expect(problemOf({ ...good, blur: 400 }, 2000, 0)).toBe('holdStill')
    expect(problemOf(good, 2000, 0.6)).toBe('stepBack')
    expect(problemOf(good, 2000, 0.2)).toBeNull()
  })

  it('shows a hint only after the problem lasts, and clears it only after it is gone a while', () => {
    const m = new QualityMonitor()
    let t = 0
    for (; t < 1000; t += 100) m.update(good, t)
    // One blurred frame: no hint.
    expect(m.update({ ...good, blur: 50 }, (t += 100)).hint).toBeNull()
    expect(m.update(good, (t += 100)).hint).toBeNull()
    // Blurred for longer than SHOW_MS: "Hold still".
    const start = (t += 100)
    expect(m.update({ ...good, blur: 50 }, start).blurred).toBe(true)
    for (; t < start + SHOW_MS; t += 100) m.update({ ...good, blur: 50 }, t)
    expect(m.update({ ...good, blur: 50 }, t).hint).toBe('holdStill')
    // Sharp again: the hint stays until CLEAR_MS have passed.
    const back = t + 100
    expect(m.update(good, back).hint).toBe('holdStill')
    expect(m.update(good, back + CLEAR_MS).hint).toBeNull()
  })

  it('counts items cut by the edge only with two or more boxes', () => {
    const m = new QualityMonitor()
    for (let t = 0; t <= SHOW_MS + 100; t += 100) m.update(good, t, 1, 1)
    expect(m.hint).toBeNull()
    for (let t = 2000; t <= 2000 + SHOW_MS; t += 100) m.update(good, t, 2, 3)
    expect(m.hint).toBe('stepBack')
  })
})
