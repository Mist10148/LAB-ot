import type { Detection } from './decode'
import { FrameConfirmer, median } from './confirm'

const det = (label: string, score = 0.9): Detection => ({
  x1: 0,
  y1: 0,
  x2: 1,
  y2: 1,
  score,
  classId: 0,
  label,
})

describe('FrameConfirmer', () => {
  it('confirms a class only after it appears in 3 of the last 5 frames', () => {
    const c = new FrameConfirmer()
    c.push([det('cup')])
    c.push([])
    expect(c.confirmed().has('cup')).toBe(false)
    c.push([det('cup')])
    c.push([det('cup')])
    expect(c.confirmed().get('cup')).toBe(1)
  })

  it('uses the median count and ignores low-confidence detections', () => {
    const c = new FrameConfirmer()
    c.push([det('cup'), det('cup'), det('cup')])
    c.push([det('cup'), det('cup'), det('cup'), det('cup', 0.2)])
    c.push([det('cup'), det('cup'), det('cup'), det('cup'), det('cup')])
    expect(c.confirmed().get('cup')).toBe(3)
  })

  it('forgets classes that leave the window', () => {
    const c = new FrameConfirmer({ window: 3, need: 2 })
    c.push([det('bottle')])
    c.push([det('bottle')])
    expect(c.confirmed().has('bottle')).toBe(true)
    c.push([])
    c.push([])
    expect(c.confirmed().has('bottle')).toBe(false)
  })
})

describe('median', () => {
  it('handles odd, even and empty arrays', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([1, 2, 3, 4])).toBe(3)
    expect(median([])).toBe(0)
  })
})
