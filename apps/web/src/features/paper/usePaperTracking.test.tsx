// P7-07: tracking the printed sheet from a camera stream: throttled frames to the marker
// worker, found / lost / found again, a failing worker, and clean-up.
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { project } from '@/features/markers/homography'
import { CORNERS, PAPER_SHEET, markerPageCorners } from './sheet'
import { pageToPhoto } from './synthetic'
import { FRAME_SIDE, INTERVAL_MS, LOST_MS, usePaperTracking } from './usePaperTracking'

class FakeWorker {
  static all: FakeWorker[] = []
  onmessage: ((e: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  onmessageerror: (() => void) | null = null
  posted: { id: number; width: number; height: number; ids?: number[] }[] = []
  terminated = false
  constructor() {
    FakeWorker.all.push(this)
  }
  postMessage(m: { id: number; width: number; height: number; ids?: number[] }) {
    this.posted.push(m)
  }
  terminate() {
    this.terminated = true
  }
  reply(markers: { id: number; corners: { x: number; y: number }[] }[]) {
    const last = this.posted[this.posted.length - 1]
    this.onmessage?.({ data: { id: last.id, markers } } as MessageEvent)
  }
}

const video = (w = 1280, h = 720) =>
  ({ videoWidth: w, videoHeight: h, readyState: 4 }) as unknown as HTMLVideoElement

/** What the worker would report for the sheet in a 640-wide frame of a 1280 px video. */
function sheetMarkers(scale: number) {
  const H = pageToPhoto({
    width: 1280,
    height: 720,
    pageCorners: [
      { x: 360, y: 80 },
      { x: 900, y: 110 },
      { x: 930, y: 660 },
      { x: 330, y: 640 },
    ],
  })
  return CORNERS.map((c) => ({
    id: PAPER_SHEET.markerIds[c],
    corners: markerPageCorners(c).map((p) => {
      const q = project(H, p)
      return { x: q.x * scale, y: q.y * scale }
    }),
  }))
}

beforeEach(() => {
  // Fake timers also move performance.now(), which the hook uses to time a lost sheet.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  FakeWorker.all = []
  vi.stubGlobal('Worker', FakeWorker)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        drawImage: () => {},
        getImageData: (_x: number, _y: number, w: number, h: number) => ({
          width: w,
          height: h,
          data: new Uint8ClampedArray(w * h * 4),
        }),
      }) as unknown as CanvasRenderingContext2D,
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// One element for the whole test: the hook restarts when the element changes.
const v = video()

const tick = () => act(() => vi.advanceTimersByTime(INTERVAL_MS + 5))

describe('usePaperTracking (P7-07)', () => {
  it('stays off until enabled, and starts no worker', () => {
    const { result } = renderHook(() => usePaperTracking(v, false))
    expect(result.current.status).toBe('off')
    expect(FakeWorker.all).toHaveLength(0)
  })

  it('sends small, throttled frames to the worker, asking for this sheet’s markers only', () => {
    renderHook(() => usePaperTracking(v, true))
    const w = FakeWorker.all[0]
    tick()
    expect(w.posted).toHaveLength(1)
    expect(Math.max(w.posted[0].width, w.posted[0].height)).toBeLessThanOrEqual(FRAME_SIDE)
    expect(w.posted[0].ids?.slice().sort()).toEqual(Object.values(PAPER_SHEET.markerIds).sort())
    // Another frame is sent only after the worker answers: never a pile of full frames.
    tick()
    tick()
    expect(w.posted).toHaveLength(1)
  })

  it('tracks, detaches when the sheet is lost, and tracks again when it returns', () => {
    const { result } = renderHook(() => usePaperTracking(v, true))
    const w = FakeWorker.all[0]
    expect(result.current.status).toBe('searching')
    tick()
    act(() => w.reply(sheetMarkers(0.5)))
    expect(result.current.status).toBe('tracking')
    expect(result.current.homography).not.toBeNull()
    // The sheet leaves the view: still tracking at first, then lost and detached.
    tick()
    act(() => vi.advanceTimersByTime(300))
    act(() => w.reply([]))
    expect(result.current.status).toBe('tracking')
    tick()
    act(() => vi.advanceTimersByTime(LOST_MS))
    act(() => w.reply([]))
    expect(result.current.status).toBe('lost')
    expect(result.current.homography).toBeNull()
    // Back in view: found again.
    tick()
    act(() => vi.advanceTimersByTime(100))
    act(() => w.reply(sheetMarkers(0.5)))
    expect(result.current.status).toBe('tracking')
    expect(result.current.homography).not.toBeNull()
  })

  it('does not track on too few markers', () => {
    const { result } = renderHook(() => usePaperTracking(v, true))
    const w = FakeWorker.all[0]
    tick()
    act(() => w.reply(sheetMarkers(0.5).slice(0, 2)))
    expect(result.current.status).toBe('searching')
  })

  it('says unavailable when the worker fails or there is no canvas', () => {
    const { result } = renderHook(() => usePaperTracking(v, true))
    act(() => FakeWorker.all[0].onerror?.())
    expect(result.current.status).toBe('unavailable')
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const second = renderHook(() => usePaperTracking(v, true))
    expect(second.result.current.status).toBe('unavailable')
  })

  it('stops the worker when disabled or unmounted, and never opens a camera', () => {
    const gum = vi.fn()
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: gum } })
    const { rerender, unmount } = renderHook(({ on }) => usePaperTracking(v, on), {
      initialProps: { on: true },
    })
    const w = FakeWorker.all[0]
    rerender({ on: false })
    expect(w.terminated).toBe(true)
    rerender({ on: true })
    const w2 = FakeWorker.all[1]
    unmount()
    expect(w2.terminated).toBe(true)
    expect(gum).not.toHaveBeenCalled()
  })
})
