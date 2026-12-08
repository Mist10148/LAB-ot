/**
 * Follows the printed Paper Mode sheet in the camera (P7-07), on the same plan as the
 * printed mat's tracker (`useMatTracking`): about eight times a second one downscaled
 * frame (at most 640 px on its long side) goes to the marker worker, never full-size
 * inference every frame. The page's pose follows from the markers seen; it is "lost"
 * after a second without enough markers, and the overlay detaches until the sheet is
 * found again. It reads the stream the caller already owns and never opens a camera.
 */
import { useEffect, useState } from 'react'
import type { Homography } from '@/features/markers/homography'
import type { MarkerFrame, MarkerResult } from '@/features/markers/marker.worker'
import { fitSheet, SHEET_IDS, smoothHomography } from './sheetTrack'

/** `unavailable`: the marker worker or the canvas failed (not cached offline, no memory). */
export type SheetStatus = 'off' | 'searching' | 'tracking' | 'lost' | 'unavailable'

export interface SheetTrack {
  status: SheetStatus
  /** The page (mm) → video frame (px) homography; null until the sheet is first found. */
  homography: Homography | null
  /** The video's size, px, which the homography is in. */
  video: { width: number; height: number }
}

export const FRAME_SIDE = 640
export const INTERVAL_MS = 120
export const LOST_MS = 1000

export function usePaperTracking(video: HTMLVideoElement | null, enabled: boolean): SheetTrack {
  const [track, setTrack] = useState<SheetTrack>({
    status: 'off',
    homography: null,
    video: { width: 0, height: 0 },
  })

  useEffect(() => {
    if (!enabled || !video) {
      setTrack((t) => ({ ...t, status: 'off', homography: null }))
      return
    }
    let live = true
    let timer = 0
    let lastSeen = 0
    let frameId = 0
    let smooth: Homography | null = null
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      setTrack((t) => ({ ...t, status: 'unavailable', homography: null }))
      return
    }
    let worker: Worker
    try {
      worker = new Worker(new URL('../markers/marker.worker.ts', import.meta.url), {
        type: 'module',
      })
    } catch {
      setTrack((t) => ({ ...t, status: 'unavailable', homography: null }))
      return
    }
    setTrack((t) => ({ ...t, status: 'searching', homography: null }))

    const next = () => {
      if (live) timer = window.setTimeout(send, INTERVAL_MS)
    }
    const send = () => {
      if (!live) return
      const vw = video.videoWidth
      const vh = video.videoHeight
      if (!vw || !vh || video.readyState < 2) return next()
      const k = Math.min(1, FRAME_SIDE / Math.max(vw, vh))
      canvas.width = Math.round(vw * k)
      canvas.height = Math.round(vh * k)
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const msg: MarkerFrame = {
        id: ++frameId,
        width: img.width,
        height: img.height,
        data: img.data.buffer,
        ids: SHEET_IDS,
      }
      worker.postMessage(msg, [msg.data])
    }

    // A worker that fails never answers, and only an answer schedules the next frame.
    const fail = () => {
      if (!live) return
      live = false
      window.clearTimeout(timer)
      setTrack((t) => ({ ...t, status: 'unavailable', homography: null }))
    }
    worker.onerror = fail
    worker.onmessageerror = fail

    worker.onmessage = (e: MessageEvent<MarkerResult>) => {
      if (!live) return
      const now = performance.now()
      const vw = video.videoWidth
      const vh = video.videoHeight
      const k = Math.min(1, FRAME_SIDE / Math.max(vw, vh))
      const found = new Map(
        e.data.markers.map((m) => [
          m.id,
          { corners: m.corners.map((c) => ({ x: c.x / k, y: c.y / k })) },
        ]),
      )
      const h = fitSheet(found, { width: vw, height: vh })
      if (h) {
        lastSeen = now
        smooth = smoothHomography(smooth, h)
        setTrack({ status: 'tracking', homography: smooth, video: { width: vw, height: vh } })
      } else if (lastSeen && now - lastSeen > LOST_MS) {
        // Detach: a stale pose would draw labels where the page no longer is.
        smooth = null
        setTrack((t) => (t.status === 'lost' ? t : { ...t, status: 'lost', homography: null }))
      }
      next()
    }
    next()
    return () => {
      live = false
      window.clearTimeout(timer)
      worker.terminate()
    }
  }, [video, enabled])

  return track
}
