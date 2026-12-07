/**
 * Finds the printed mat or size card while a scan runs (docs/plans/scan-accuracy.md §7):
 * twice a second a downscaled frame goes to the marker worker, and a plane fit gives the
 * table (mm) → image (px) homography that `size.ts` measures items with. The mat needs
 * two of its four corner markers; the size card's one marker is enough. Frames stay on
 * the device and nothing is stored.
 */
import { useEffect, useState, type RefObject } from 'react'
import type { Homography } from '@/features/markers/homography'
import type { MarkerFrame, MarkerResult } from '@/features/markers/marker.worker'
import { fitPlane } from '@/features/markers/markers'
import { CARD, CARD_OUTLINE, cardMarkerCorners } from '@/features/print/cardLayout'
import { MAT_IDS, MAT_OUTLINE, matMarkerCorners } from '@/features/print/matLayout'

const FRAME_SIDE = 640
const INTERVAL_MS = 500
/** A fit older than this is dropped (the camera moved on). */
const STALE_MS = 2000
const IDS = [...MAT_IDS, CARD.marker.id]

/** The homography from the markers found in one frame (video pixels), or null. */
export function scaleFrom(
  markers: ReadonlyMap<number, { corners: { x: number; y: number }[] }>,
  size: { width: number; height: number },
): Homography | null {
  const mat = new Map([...markers].filter(([id]) => MAT_IDS.has(id)))
  const fit = fitPlane(mat, matMarkerCorners, MAT_OUTLINE, size)
  if (fit) return fit.homography
  const card = markers.get(CARD.marker.id)
  if (!card) return null
  return (
    fitPlane(new Map([[CARD.marker.id, card]]), cardMarkerCorners, CARD_OUTLINE, size, {
      minMarkers: 1,
      minAreaShare: 0.002,
    })?.homography ?? null
  )
}

export function useTableScale(
  videoRef: RefObject<HTMLVideoElement | null>,
  active: boolean,
): Homography | null {
  const [scale, setScale] = useState<Homography | null>(null)
  useEffect(() => {
    const video = videoRef.current
    if (!active || !video) {
      setScale(null)
      return
    }
    let live = true
    let timer = 0
    let frameId = 0
    let seenAt = 0
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    let worker: Worker
    try {
      worker = new Worker(new URL('../markers/marker.worker.ts', import.meta.url), {
        type: 'module',
      })
    } catch {
      return
    }
    const next = () => {
      if (live) timer = window.setTimeout(send, INTERVAL_MS)
    }
    const send = () => {
      if (!live || !ctx) return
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
        ids: IDS,
      }
      worker.postMessage(msg, [msg.data])
    }
    // Sizes are a bonus: a worker that cannot load just means no sizes (B-156's lesson).
    worker.onerror = () => {
      live = false
    }
    worker.onmessage = (e: MessageEvent<MarkerResult>) => {
      if (!live) return
      const vw = video.videoWidth
      const vh = video.videoHeight
      const k = Math.min(1, FRAME_SIDE / Math.max(vw, vh))
      const found = new Map(
        e.data.markers.map((m) => [
          m.id,
          { corners: m.corners.map((c) => ({ x: c.x / k, y: c.y / k })) },
        ]),
      )
      const h = scaleFrom(found, { width: vw, height: vh })
      const now = performance.now()
      if (h) {
        seenAt = now
        setScale(h)
      } else if (now - seenAt > STALE_MS) setScale((prev) => (prev ? null : prev))
      next()
    }
    send()
    return () => {
      live = false
      window.clearTimeout(timer)
      worker.terminate()
    }
  }, [videoRef, active])
  return scale
}
