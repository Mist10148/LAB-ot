import type { Detection } from './decode'
import { fromTile, mergeTile, tileRect, tilesFit } from './tiles'

const d = (
  label: string,
  score: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Detection => ({
  label,
  score,
  x1,
  y1,
  x2,
  y2,
  classId: 0,
})

describe('tiles (P8-92)', () => {
  it('covers the frame with four overlapping tiles', () => {
    const t = [0, 1, 2, 3].map((i) => tileRect(i, 640, 480))
    expect(t[0]).toEqual({ x: 0, y: 0, w: 384, h: 288 })
    expect(t[3]).toEqual({ x: 256, y: 192, w: 384, h: 288 })
    // Neighbours overlap by 20% of the frame.
    expect(t[0].x + t[0].w - t[1].x).toBe(128)
  })

  it('maps a tile box back to the frame', () => {
    const [b] = fromTile([d('spoon', 0.6, 10, 20, 30, 60)], { x: 256, y: 192, w: 384, h: 288 })
    expect([b.x1, b.y1, b.x2, b.y2]).toEqual([266, 212, 286, 252])
  })

  it('drops a box the tile cut in half, which the frame sees whole', () => {
    const tile = { x: 256, y: 192, w: 384, h: 288 }
    const frame = { width: 640, height: 480 }
    // Touching the tile's left edge (inside the frame): cut. Inside the tile: kept.
    const out = fromTile(
      [d('cup', 0.6, 0, 20, 60, 120), d('spoon', 0.6, 40, 20, 80, 120)],
      tile,
      frame,
    )
    expect(out.map((x) => x.label)).toEqual(['spoon'])
    // Touching the frame's own right edge is fine.
    expect(fromTile([d('cup', 0.6, 300, 20, 384, 120)], tile, frame)).toHaveLength(1)
  })

  it('merges a tile box lying inside a frame box of its family', () => {
    const full = [d('lab_beaker', 0.9, 100, 20, 520, 380)]
    expect(mergeTile(full, [d('cup', 0.5, 150, 40, 400, 300)])).toHaveLength(1)
  })

  it('adds what the full frame missed and keeps one box per object', () => {
    const full = [d('cup', 0.7, 100, 100, 200, 260)]
    const tile = [d('cup', 0.6, 102, 100, 202, 262), d('spoon', 0.5, 400, 300, 420, 360)]
    const out = mergeTile(full, tile)
    expect(out.map((x) => x.label).sort()).toEqual(['cup', 'spoon'])
    expect(out.find((x) => x.label === 'cup')!.score).toBe(0.7)
  })

  it('runs only on fast devices', () => {
    expect(tilesFit('high', null)).toBe(true)
    expect(tilesFit('medium', 40)).toBe(true)
    expect(tilesFit('medium', 90)).toBe(false)
    expect(tilesFit('low', 10)).toBe(false)
  })
})
