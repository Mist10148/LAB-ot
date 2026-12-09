// One camera for the marker and the hand model (P8-295).
import { markCapture, markerHas, SHARE_MS } from './frameShare'

describe('frameShare (P8-295)', () => {
  it('leaves a frame the marker just took to it, and takes every other frame', () => {
    const video = {}
    expect(markerHas(video, 100)).toBe(false)
    markCapture(video, 1000)
    expect(markerHas(video, 1000)).toBe(true)
    expect(markerHas(video, 1000 + SHARE_MS - 1)).toBe(true)
    expect(markerHas(video, 1000 + SHARE_MS)).toBe(false)
    expect(markerHas(video, 990)).toBe(false)
  })
  it('keeps each video apart', () => {
    const a = {}
    const b = {}
    markCapture(a, 50)
    expect(markerHas(b, 50)).toBe(false)
  })
})
