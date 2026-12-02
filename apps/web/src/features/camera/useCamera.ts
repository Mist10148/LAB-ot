import { useCallback, useEffect, useRef, useState } from 'react'

export type CameraStatus = 'idle' | 'starting' | 'on' | 'denied' | 'unsupported' | 'error'

/**
 * Rear camera stream for detection and color reading (P1-10).
 * The stream stops automatically when the component unmounts.
 */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [status, setStatus] = useState<CameraStatus>('idle')

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setStatus('idle')
  }, [])

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('unsupported')
      return
    }
    setStatus('starting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      })
      streamRef.current = stream
      const video = videoRef.current
      if (video) {
        video.srcObject = stream
        video.muted = true
        video.playsInline = true
        await video.play().catch(() => undefined)
      }
      setStatus('on')
    } catch (e) {
      const name = (e as DOMException)?.name
      setStatus(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error')
    }
  }, [])

  /** Try to lock white balance / exposure for steadier color readings. */
  const lockColors = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track?.getCapabilities) return false
    const caps = track.getCapabilities() as MediaTrackCapabilities & { whiteBalanceMode?: string[]; exposureMode?: string[] }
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
