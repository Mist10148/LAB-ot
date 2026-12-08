import { act, renderHook } from '@testing-library/react'
import { Vector3 } from 'three'
import { trayMatrix, useMatTracking } from './useMatTracking'
import { planeToPhoto } from '@/features/markers/synthetic'
import { project } from '@/features/markers/homography'
import { MAT } from '@/features/print/matLayout'

class FakeWorker {
  static last: FakeWorker | null = null
  onmessage: ((e: MessageEvent) => void) | null = null
  onerror: ((e: Event) => void) | null = null
  onmessageerror: ((e: Event) => void) | null = null
  terminate = vi.fn()
  postMessage = vi.fn()
  constructor() {
    FakeWorker.last = this
  }
}

describe('useMatTracking', () => {
  const RealWorker = globalThis.Worker
  let getContext: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    globalThis.Worker = FakeWorker as unknown as typeof Worker
    // jsdom has no 2D canvas: hand the hook a stand-in context.
    getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({} as unknown as CanvasRenderingContext2D)
  })
  afterEach(() => {
    globalThis.Worker = RealWorker
    getContext.mockRestore()
  })

  it('says the mat is unavailable when no 2D canvas can be made (P8-156)', () => {
    getContext.mockReturnValue(null)
    const video = document.createElement('video')
    const { result } = renderHook(() => useMatTracking(video, true))
    expect(result.current.status).toBe('unavailable')
    expect(FakeWorker.last!.terminate).toHaveBeenCalled()
  })

  it('says the mat is unavailable when its worker fails, instead of searching forever (B-156)', () => {
    const video = document.createElement('video')
    const { result, unmount } = renderHook(() => useMatTracking(video, true))
    expect(result.current.status).toBe('searching')
    act(() => FakeWorker.last!.onerror!(new Event('error')))
    expect(result.current.status).toBe('unavailable')
    expect(result.current.matrix).toBeNull()
    unmount()
    expect(FakeWorker.last!.terminate).toHaveBeenCalled()
  })
})

it('projects the same asymmetric mat coordinates from opposite camera poses', () => {
  const front = trayMatrix([1, 0, 0], [0, 1, 0], [0, 0, 500])
  const opposite = trayMatrix([-1, 0, 0], [0, -1, 0], [0, 0, 500])
  const cup = new Vector3(-0.105, 0, 0.02)
  const a = cup.clone().applyMatrix4(front)
  const b = cup.clone().applyMatrix4(opposite)
  expect(a.x).toBeCloseTo(-b.x)
  expect(a.clone().applyMatrix4(front.clone().invert()).distanceTo(cup)).toBeLessThan(1e-8)
  expect(b.clone().applyMatrix4(opposite.clone().invert()).distanceTo(cup)).toBeLessThan(1e-8)

  const frontPhoto = planeToPhoto({
    plane: MAT.page,
    corners: [
      { x: 120, y: 110 },
      { x: 520, y: 110 },
      { x: 600, y: 420 },
      { x: 40, y: 420 },
    ],
  })
  const backPhoto = planeToPhoto({
    plane: MAT.page,
    corners: [
      { x: 520, y: 420 },
      { x: 120, y: 420 },
      { x: 40, y: 110 },
      { x: 600, y: 110 },
    ],
  })
  const matCup = { x: MAT.page.w / 2 - 105, y: MAT.page.h / 2 + 20 }
  const matCenter = { x: MAT.page.w / 2, y: MAT.page.h / 2 }
  expect(project(frontPhoto, matCup).x).toBeLessThan(project(frontPhoto, matCenter).x)
  expect(project(backPhoto, matCup).x).toBeGreaterThan(project(backPhoto, matCenter).x)
})
