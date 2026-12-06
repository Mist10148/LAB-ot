import { act, renderHook } from '@testing-library/react'
import { useCamera } from './useCamera'

function fakeStream() {
  const track = { stop: vi.fn() }
  return {
    getTracks: () => [track],
    getVideoTracks: () => [track],
    track,
  } as unknown as MediaStream & {
    track: { stop: ReturnType<typeof vi.fn> }
  }
}

describe('useCamera', () => {
  const original = navigator.mediaDevices
  afterEach(() => {
    Object.defineProperty(navigator, 'mediaDevices', { value: original, configurable: true })
  })

  it('stays idle when stopped while the video is still starting to play (B-150)', async () => {
    const stream = fakeStream()
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: vi.fn(async () => stream) },
      configurable: true,
    })
    let finishPlay!: () => void
    const video = document.createElement('video')
    video.play = () => new Promise<void>((r) => (finishPlay = r))
    const { result } = renderHook(() => useCamera())
    result.current.videoRef.current = video
    let started!: Promise<boolean>
    act(() => {
      started = result.current.start()
    })
    await vi.waitFor(() => expect(finishPlay).toBeTypeOf('function'))
    act(() => result.current.stop())
    let ok = true
    await act(async () => {
      finishPlay()
      ok = await started
    })
    expect(ok).toBe(false)
    expect(result.current.status).toBe('idle')
  })

  it('turns on when nothing interrupts it', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: vi.fn(async () => fakeStream()) },
      configurable: true,
    })
    const video = document.createElement('video')
    video.play = () => Promise.resolve()
    const { result } = renderHook(() => useCamera())
    result.current.videoRef.current = video
    let ok = false
    await act(async () => {
      ok = await result.current.start()
    })
    expect(ok).toBe(true)
    expect(result.current.status).toBe('on')
  })
})
