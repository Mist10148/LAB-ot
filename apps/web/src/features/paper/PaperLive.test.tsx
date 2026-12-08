// P7-07: the live view on the printed sheet: one camera, labels only while the sheet is
// tracked and the drawing passed, a clear detach when lost, and a way out for slow phones.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { project } from '@/features/markers/homography'
import { filterWithFunnel } from './setupFixtures'
import { pageToPhoto } from './synthetic'
import type { SheetTrack } from './usePaperTracking'

const camera = {
  videoRef: { current: null as HTMLVideoElement | null },
  status: 'idle' as string,
  start: vi.fn(async () => true),
  stop: vi.fn(),
}
let track: SheetTrack = { status: 'off', homography: null, video: { width: 0, height: 0 } }
const trackingArgs: { on: boolean }[] = []

vi.mock('@/features/camera/useCamera', () => ({ useCamera: () => camera }))
vi.mock('./usePaperTracking', () => ({
  usePaperTracking: (_v: unknown, on: boolean) => {
    trackingArgs.push({ on })
    return track
  },
}))

import { LiveMarks, PaperLive } from './PaperLive'

const H = pageToPhoto({
  width: 640,
  height: 480,
  pageCorners: [
    { x: 100, y: 40 },
    { x: 560, y: 70 },
    { x: 590, y: 450 },
    { x: 70, y: 430 },
  ],
})

function Harness({
  onFallback = () => {},
  start = false,
}: {
  onFallback?: () => void
  start?: boolean
}) {
  const [on, setOn] = useState(start)
  return <PaperLive setup={filterWithFunnel()} on={on} onChange={setOn} onFallback={onFallback} />
}

beforeEach(() => {
  camera.status = 'idle'
  camera.start.mockClear()
  camera.stop.mockClear()
  track = { status: 'off', homography: null, video: { width: 0, height: 0 } }
  trackingArgs.length = 0
})

describe('PaperLive (P7-07)', () => {
  it('opens no camera until the students ask, and says nothing is sent', () => {
    render(<Harness />)
    expect(camera.start).not.toHaveBeenCalled()
    expect(screen.getByText(/Printed sheet only/)).toBeInTheDocument()
    expect(screen.getByText(/Nothing is saved or sent/)).toBeInTheDocument()
  })

  it('starts one camera on request and releases it when stopped', () => {
    const { rerender } = render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Show it live on my printed sheet' }))
    expect(camera.start).toHaveBeenCalledTimes(1)
    camera.status = 'on'
    rerender(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Stop the live view' }))
    expect(camera.stop).toHaveBeenCalled()
  })

  it('shows labels and pours placed on the page only while tracking', () => {
    camera.status = 'on'
    track = { status: 'tracking', homography: H, video: { width: 640, height: 480 } }
    const { container } = render(<Harness start />)
    expect(container.querySelector('[data-live-marks]')).not.toBeNull()
    expect(container.querySelectorAll('[data-live-item]')).toHaveLength(4)
    expect(container.querySelectorAll('[data-live-flow]').length).toBeGreaterThan(0)
  })

  it('detaches the labels and explains how to find the sheet when it is lost', () => {
    camera.status = 'on'
    track = { status: 'lost', homography: null, video: { width: 640, height: 480 } }
    const { container } = render(<Harness start />)
    expect(container.querySelector('[data-live-marks]')).toBeNull()
    expect(screen.getByText(/Bring all four corner marks back into view/)).toBeInTheDocument()
  })

  it('suggests the photo or the bench when the sheet is not found for a while', () => {
    vi.useFakeTimers()
    camera.status = 'on'
    track = { status: 'searching', homography: null, video: { width: 640, height: 480 } }
    render(<Harness start />)
    expect(screen.getByText(/Looking for the sheet/)).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(16000))
    expect(screen.getByText(/Still looking for the sheet/)).toBeInTheDocument()
    vi.useRealTimers()
  })

  it('falls back to the bench when tracking is unavailable or the camera is blocked', () => {
    const onFallback = vi.fn()
    camera.status = 'on'
    track = { status: 'unavailable', homography: null, video: { width: 0, height: 0 } }
    const { unmount } = render(<Harness start onFallback={onFallback} />)
    fireEvent.click(screen.getByRole('button', { name: 'Use the on-screen bench instead' }))
    expect(onFallback).toHaveBeenCalled()
    unmount()
    camera.status = 'denied'
    track = { status: 'off', homography: null, video: { width: 0, height: 0 } }
    render(<Harness start />)
    expect(screen.getByText(/The camera is blocked/)).toBeInTheDocument()
  })

  it('releases the camera when the view is left', () => {
    camera.status = 'on'
    const { rerender } = render(<Harness start />)
    // The parent turns the live view off when a new photo needs the camera (P7-07).
    rerender(
      <PaperLive setup={filterWithFunnel()} on={false} onChange={() => {}} onFallback={() => {}} />,
    )
    expect(camera.stop).toHaveBeenCalled()
  })
})

describe('LiveMarks alignment (P7-07)', () => {
  it('draws each item where the sheet’s pose puts it in the frame', () => {
    const setup = filterWithFunnel()
    const { container } = render(
      <LiveMarks setup={setup} h={H} size={{ width: 640, height: 480 }} />,
    )
    const a = setup.apparatus[0]
    const poly = container.querySelector(`[data-live-item="${a.id}"] polygon`)!
    const pts = poly
      .getAttribute('points')!
      .split(' ')
      .map((p) => p.split(',').map(Number))
    const expected = [
      { x: a.x, y: a.y },
      { x: a.x + a.w, y: a.y },
      { x: a.x + a.w, y: a.y + a.h },
      { x: a.x, y: a.y + a.h },
    ].map((p) => project(H, p))
    pts.forEach(([x, y], i) => {
      expect(x).toBeCloseTo(expected[i].x, 3)
      expect(y).toBeCloseTo(expected[i].y, 3)
    })
  })
})
