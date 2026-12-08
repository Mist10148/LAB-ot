import type { Fused } from './fusion'
import { Tracker } from './tracker'

/** A cup at table position `x` (px), seen through a 640 px wide camera at `cam`. */
const cupAt = (x: number, cam: number, label = 'cup', score = 0.8): Fused => ({
  x1: x - cam,
  y1: 200,
  x2: x - cam + 90,
  y2: 330,
  score,
  family: 'glass-container',
  votes: { [label]: score },
})

const VIEW = 640
/** What the camera sees of cups at `table` positions when it looks from `cam`. */
const frame = (table: number[], cam: number) =>
  table.filter((x) => x - cam > -20 && x - cam + 90 < VIEW + 20).map((x) => cupAt(x, cam))

describe('tracker (P8-90)', () => {
  it('counts five cups once each while panning across the table and back', () => {
    const t = new Tracker()
    const table = [100, 400, 700, 1000, 1300]
    let now = 0
    const pans = [...Array(40).keys()].map((i) => i * 20) // 0 → 780 px
    for (const cam of [...pans, ...pans.slice().reverse()]) {
      t.update(frame(table, cam), (now += 100))
    }
    expect(t.tally().get('cup')).toBe(5)
  })

  it('keeps an item through a 5-frame occlusion (same id)', () => {
    const t = new Tracker()
    let now = 0
    for (let i = 0; i < 4; i++) t.update([cupAt(100, 0)], (now += 100))
    const id = t.all()[0].id
    for (let i = 0; i < 5; i++) t.update([], (now += 100))
    t.update([cupAt(100, 0)], now + 100)
    expect(t.all().filter((x) => !x.dropped)).toHaveLength(1)
    expect(t.all()[0].id).toBe(id)
    expect(t.tally().get('cup')).toBe(1)
  })

  it('an item that leaves the view and comes back keeps its id', () => {
    const t = new Tracker()
    const table = [100, 300]
    let now = 0
    // Both in view, then the camera pans right until the first cup leaves, then back.
    const path = [0, 0, 0, 0, 40, 80, 120, 160, 200, 240, 200, 160, 120, 80, 40, 0]
    for (const cam of path) t.update(frame(table, cam), (now += 100))
    expect(new Set(t.all().map((x) => x.id)).size).toBe(2)
    expect(t.tally().get('cup')).toBe(2)
  })

  it('two cups side by side are two', () => {
    const t = new Tracker()
    let now = 0
    for (let i = 0; i < 4; i++) t.update([cupAt(100, 0), cupAt(200, 0)], (now += 100))
    expect(t.tally().get('cup')).toBe(2)
  })

  it('needs 3 frames to confirm, so a one-frame mistake never counts', () => {
    const t = new Tracker()
    t.update([cupAt(100, 0)], 100)
    t.update([], 200)
    t.update([], 300)
    expect(t.tally().size).toBe(0)
  })

  it('live() forgets what left the table, tally() keeps the scan', () => {
    const t = new Tracker({ liveMs: 1500 })
    let now = 0
    for (let i = 0; i < 4; i++) t.update([cupAt(100, 0)], (now += 100))
    for (let i = 0; i < 20; i++) t.update([], (now += 100))
    expect(t.live(now).size).toBe(0)
    expect(t.tally().get('cup')).toBe(1)
  })

  it('a lab label seen on every 3rd frame still names the track between', () => {
    const t = new Tracker({ weight: (l) => (l.startsWith('lab_') ? 1.5 : 1) })
    let now = 0
    for (let i = 0; i < 6; i++) {
      const d = cupAt(100, 0, 'cup', 0.6)
      if (i % 3 === 0) d.votes.lab_beaker = 0.7
      t.update([d], (now += 100))
    }
    expect(t.tally().get('lab_beaker')).toBe(1)
  })

  it('asks when two look-alike labels are close, and the answer pins the label', () => {
    const t = new Tracker()
    let now = 0
    for (let i = 0; i < 4; i++) {
      const d = cupAt(100, 0, 'cup', 0.6)
      d.votes.lab_beaker = 0.58
      t.update([d], (now += 100))
    }
    const [q] = t.questions()
    expect(q.ask?.sort()).toEqual(['cup', 'lab_beaker'])
    t.answer(q.id, 'lab_beaker')
    expect(t.tally().get('lab_beaker')).toBe(1)
    expect(t.questions()).toHaveLength(0)
  })

  it('does not ask between two names for the same thing', () => {
    const t = new Tracker({
      askable: (a, b) =>
        !(a === 'cup' && b === 'wine glass') && !(b === 'cup' && a === 'wine glass'),
    })
    let now = 0
    for (let i = 0; i < 4; i++) {
      const d = cupAt(100, 0, 'cup', 0.6)
      d.votes['wine glass'] = 0.59
      t.update([d], (now += 100))
    }
    expect(t.questions()).toHaveLength(0)
  })

  it('"Neither" drops the item from the count', () => {
    const t = new Tracker()
    let now = 0
    for (let i = 0; i < 4; i++) t.update([cupAt(100, 0)], (now += 100))
    t.answer(t.all()[0].id, null)
    expect(t.tally().size).toBe(0)
  })

  it('forgets dropped items after a while, so a long scan stays small (P8-157)', () => {
    const t = new Tracker()
    let now = 0
    for (let i = 0; i < 4; i++) t.update([cupAt(100, 0)], (now += 100))
    t.answer(t.all()[0].id, null)
    for (let i = 0; i < 120; i++) t.update([], (now += 100)) // past forgetMs (10 s)
    expect(t.all()).toHaveLength(0)
    expect(t.tally().size).toBe(0)
  })

  it('an item outside the lesson needs one more hit', () => {
    const t = new Tracker({ extraNeed: () => 1 })
    let now = 0
    for (let i = 0; i < 3; i++) t.update([cupAt(100, 0)], (now += 100))
    expect(t.tally().size).toBe(0)
    t.update([cupAt(100, 0)], now + 100)
    expect(t.tally().get('cup')).toBe(1)
  })
})

describe('items cut by the edge of the frame (P8-90)', () => {
  const W = { width: 640, height: 480 }
  it('a half-seen item at the edge of a moving camera does not become a second item', () => {
    const t = new Tracker()
    let now = 0
    for (let i = 0; i < 3; i++) t.update([cupAt(100, 0)], (now += 100), W)
    // A second cup flickers in and out at the right edge, never seen whole.
    for (let i = 0; i < 4; i++) {
      const edge = { ...cupAt(600, 0), x2: 640 }
      t.update(i % 2 ? [cupAt(100, 0)] : [cupAt(100, 0), edge], (now += 100), W)
    }
    expect(t.tally().get('cup')).toBe(1)
  })
  it('an item at the edge of a still photo still counts', () => {
    const t = new Tracker()
    let now = 0
    const edge = { ...cupAt(0, 0), x1: 0 }
    for (let i = 0; i < 9; i++) t.update([edge], (now += 100), W)
    expect(t.tally().get('cup')).toBe(1)
  })
})

describe('items only the lab model sees (B-167)', () => {
  it('counts a beaker the lab model sees on every 3rd frame only', () => {
    const t = new Tracker()
    let now = 0
    for (let i = 0; i < 12; i++) {
      const labRan = i % 3 === 0
      t.update(labRan ? [cupAt(100, 0, 'lab_beaker', 0.8)] : [], (now += 100), undefined, labRan)
    }
    expect(t.tally().get('lab_beaker')).toBe(1)
  })
})
