import { useCallback, useEffect, useRef, useState } from 'react'

export type CameraStatus = 'idle' | 'starting' | 'on' | 'denied' | 'unsupported' | 'error'

/**
 * Rear camera stream for detection and color reading (P1-10).
 * The stream stops automatically when the component unmounts.
 */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  /** Bumped on every start/stop so a slow getUserMedia can tell it is stale. */
  const genRef = useRef(0)
  const [status, setStatus] = useState<CameraStatus>('idle')

  const stop = useCallback(() => {
    genRef.current++
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setStatus('idle')
  }, [])

  /** Resolves true only when this call ended with the camera on. */
  const start = useCallback(async (): Promise<boolean> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('unsupported')
      return false
    }
    // Never hold two streams: release any previous one first.
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    const gen = ++genRef.current
    setStatus('starting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      })
      if (gen !== genRef.current) {
        // stop() or another start() ran while we waited (or the view unmounted).
        stream.getTracks().forEach((t) => t.stop())
        return false
      }
      streamRef.current = stream
      const video = videoRef.current
      if (video) {
        video.srcObject = stream
        video.muted = true
        video.playsInline = true
        await video.play().catch(() => undefined)
      }
      // stop() may have run while play() was pending: the stream is gone, so stay idle (B-150).
      if (gen !== genRef.current) return false
      setStatus('on')
      return true
    } catch (e) {
      if (gen !== genRef.current) return false
      const name = (e as DOMException)?.name
      setStatus(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error')
      return false
    }
  }, [])

  /** Try to lock white balance / exposure for steadier color readings. */
  const lockColors = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track?.getCapabilities) return false
    const caps = track.getCapabilities() as MediaTrackCapabilities & {
      whiteBalanceMode?: string[]
      exposureMode?: string[]
    }
    const advanced: Record<string, string>[] = []
    if (caps.whiteBalanceMode?.includes('manual')) advanced.push({ whiteBalanceMode: 'manual' })
    if (caps.exposureMode?.includes('manual')) advanced.push({ exposureMode: 'manual' })
    if (!advanced.length) return false
    try {
      await track.applyConstraints({ advanced } as MediaTrackConstraints)
      return true
    } catch {
      return false
    }
  }, [])

  useEffect(() => stop, [stop])

  return { videoRef, status, start, stop, lockColors }
}

/** Copy the current video frame into pixels (for color reading / AI context). */
export function grabFrame(video: HTMLVideoElement, maxSide = 1280): ImageData | null {
  const w = video.videoWidth
  const h = video.videoHeight
  if (!w || !h) return null
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}
