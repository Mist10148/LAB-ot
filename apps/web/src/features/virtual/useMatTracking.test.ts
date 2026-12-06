import { act, renderHook } from '@testing-library/react'
import { useMatTracking } from './useMatTracking'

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
  beforeEach(() => {
    globalThis.Worker = FakeWorker as unknown as typeof Worker
  })
  afterEach(() => {
    globalThis.Worker = RealWorker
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
