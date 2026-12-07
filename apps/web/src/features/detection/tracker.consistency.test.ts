/**
 * Consistency (docs/plans/detection-accuracy.md §A): the appearance cue (P8-127), stable
 * labels (P8-128), time-based timing (P8-129), blurred frames (P8-130) and the pan from
 * overlapping matches (B-178).
 */
import type { Fused } from './fusion'
import { Tracker } from './tracker'

const RED = [...Array(28)].map((_, i) => (i === 0 ? 1 : 0))
const BLUE = [...Array(28)].map((_, i) => (i === 16 ? 1 : 0))

const box = (x: number, app?: number[], votes: Record<string, number> = { cup: 0.8 }): Fused => ({
  x1: x,
  y1: 200,
  x2: x + 90,
  y2: 330,
  score: 0.8,
  family: 'glass-container',
  votes,
  ...(app ? { app } : {}),
})

describe('appearance cue (P8-127)', () => {
  it('a red and a blue cup that cross never swap ids', () => {
    const t = new Tracker()
    let now = 0
    // Red moves right, blue moves left, past each other in big jumps (a slow phone).
    for (let i = 0; i < 8; i++) {
      t.update([box(100 + i * 40, RED), box(500 - i * 40, BLUE)], (now += 300))
    }
    const red = t.all().filter((x) => x.app?.[0] === 1)
    expect(red).toHaveLength(1)
    expect(t.tally().get('cup')).toBe(2)
  })

  it('a far box that looks different is a new item, not the old one moved', () => {
    const t = new Tracker()
    let now = 0
    for (let i = 0; i < 4; i++) t.update([box(100, RED)], (now += 100))
    // Out of view for a moment, then something blue appears close by (no overlap).
    t.update([], (now += 100))
    for (let i = 0; i < 4; i++) t.update([box(160, BLUE)], (now += 100))
    expect(t.tally().get('cup')).toBe(2)
  })

  it('without signatures it matches as before (old dumps, tiles)', () => {
    const t = new Tracker()
    let now = 0
    for (let i = 0; i < 6; i++) t.update([box(100 + i * 20)], (now += 100))
    expect(t.tally().get('cup')).toBe(1)
  })
})

describe('re-identifying a lost item (P8-137)', () => {
  it('an item missed for a few frames and seen again a little further on is the same item', () => {
    const t = new Tracker()
    let now = 0
    for (let i = 0; i < 4; i++) t.update([box(100 + i * 10, RED)], (now += 100))
    // Missed for 5 frames while the camera pans on (no other item shows the pan).
    for (let i = 0; i < 5; i++) t.update([], (now += 100))
    // Seen again 90 px further: past the matching reach, but where it should be.
    for (let i = 0; i < 4; i++) t.update([box(220 + i * 10, RED)], (now += 100))
    expect(t.tally().get('cup')).toBe(1)
  })

  it('two ids that took turns on one item are merged into the older one', () => {
    // Matching made strict so a lost cup is not matched again: a second id confirms on it.
    const strict = { iou: 0.99, centre: 0.01, reidentify: false }
    const run = (dedupe: boolean) => {
      const t = new Tracker({ ...strict, dedupe })
      let now = 0
      for (let i = 0; i < 4; i++) t.update([box(100, RED)], (now += 100))
      t.update([], (now += 100))
      for (let i = 0; i < 4; i++) t.update([box(105, RED)], (now += 100))
      return t.tally().get('cup')
    }
    expect(run(false)).toBe(2)
    expect(run(true)).toBe(1)
  })

  it('a different-coloured item there is a new item', () => {
    const t = new Tracker()
    let now = 0
    for (let i = 0; i < 4; i++) t.update([box(100, RED)], (now += 100))
    for (let i = 0; i < 5; i++) t.update([], (now += 100))
    for (let i = 0; i < 4; i++) t.update([box(220, BLUE)], (now += 100))
    expect(t.tally().get('cup')).toBe(2)
  })
})

describe('stable labels (P8-128)', () => {
  it('a confirmed label does not flip on one frame that prefers another', () => {
    const t = new Tracker()
    let now = 0
    for (let i = 0; i < 5; i++) t.update([box(100, RED, { cup: 0.8 })], (now += 100))
    t.update([box(100, RED, { 'wine glass': 0.95 })], (now += 100))
    t.update([box(100, RED, { 'wine glass': 0.95 })], now + 100)
    expect(t.all()[0].label).toBe('cup')
    expect(t.all()[0].flips ?? 0).toBe(0)
  })

  it('a label that clearly leads for several updates does take over', () => {
    const t = new Tracker({ labelMargin: 0.1, switchAfter: 2 })
    let now = 0
    for (let i = 0; i < 4; i++) t.update([box(100, RED, { cup: 0.5 })], (now += 100))
    for (let i = 0; i < 12; i++) t.update([box(100, RED, { 'wine glass': 0.99 })], (now += 100))
    expect(t.all()[0].label).toBe('wine glass')
    expect(t.all()[0].flips).toBe(1)
  })
})

describe('time-based timing (P8-129)', () => {
  it('a slow phone confirms an item seen over the same time as a fast one', () => {
    const fast = new Tracker()
    const slow = new Tracker()
    // Each phone runs a while at its own pace first (the tracker learns the frame gap).
    for (let now = 100; now <= 1500; now += 100) fast.update([], now)
    for (let now = 300; now <= 1500; now += 300) slow.update([], now)
    // Then about 300 ms of one cup: three frames at 100 ms, or two at 300 ms.
    for (const now of [1600, 1700, 1800]) fast.update([box(100)], now)
    for (const now of [1800, 2100]) slow.update([box(100)], now)
    expect(fast.tally().get('cup')).toBe(1)
    expect(slow.tally().get('cup')).toBe(1)
  })

  it('a single frame never confirms an item, however slow the phone', () => {
    const t = new Tracker()
    t.update([], 0)
    t.update([], 1000)
    t.update([box(100)], 2000)
    expect(t.tally().get('cup')).toBeUndefined()
  })

  it('a slow phone still matches an item that moved further between frames', () => {
    const t = new Tracker()
    let now = 0
    // 80 px jumps every 300 ms: past the 0.5 × diagonal reach of a fast phone's frame.
    for (let i = 0; i < 6; i++) t.update([box(100 + i * 85)], (now += 300))
    expect(new Set(t.all().map((x) => x.id)).size).toBe(1)
  })
})

describe('blurred frames (P8-130)', () => {
  it('a blurred frame neither confirms nor misses', () => {
    const t = new Tracker()
    let now = 0
    t.update([box(100)], (now += 100))
    // Two blurred frames with the cup in them do not confirm it.
    t.update([box(100)], (now += 100), undefined, true, true)
    t.update([box(100)], (now += 100), undefined, true, true)
    expect(t.tally().get('cup')).toBeUndefined()
    // Sharp again: it confirms on its own sharp frames.
    t.update([box(100)], (now += 100))
    t.update([box(100)], now + 100)
    expect(t.tally().get('cup')).toBe(1)
  })
})
