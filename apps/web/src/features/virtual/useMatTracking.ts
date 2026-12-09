/**
 * Tracks the printed reference mat in the camera overlay (P5-04): about eight times a
 * second a downscaled frame goes to a worker that finds the mat's markers; the plane
 * fit, the camera's focal length and the mat's pose follow, smoothed with one-euro
 * filters. The bench puts the tray on the mat with this pose and matches the 3D
 * camera to the phone's. Tracking is "lost" after a second without the mat; the last
 * pose is kept so the tray doesn't jump away.
 * Spec: docs/ARCHITECTURE.md §7 (fallback order: WebXR → mat → camera overlay → 3D → 2D)
 */
import { useEffect, useRef, useState } from 'react'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { fitPlane } from '@/features/markers/markers'
import {
  focalFromFov,
  focalFromHomography,
  OneEuro,
  planePoint,
  poseFromHomography,
  type Vec3,
} from '@/features/markers/pose'
import { MAT, MAT_OUTLINE, matMarkerCorners } from '@/features/print/matLayout'
import type { MarkerFrame, MarkerResult } from '@/features/markers/marker.worker'
import { markCapture } from '@/features/bench/input/frameShare'

/** `unavailable`: the marker worker failed (e.g. its chunk is not cached offline), B-156. */
export type MatStatus = 'off' | 'searching' | 'tracking' | 'lost' | 'unavailable'

export interface MatTrack {
  status: MatStatus
  /** The tray's pose in the three.js camera's space (metres); null until first found. */
  matrix: Matrix4 | null
  /** The phone camera's vertical field of view across the video, degrees. */
  vfovDeg: number
  /** The video's size, px (for matching the displayed crop). */
  video: { width: number; height: number }
}

const FRAME_SIDE = 640
const INTERVAL_MS = 120
const LOST_MS = 1000

/** The tray's matrix from the mat's pose: origin at the mat's centre, y up, z towards
 *  the viewer (the mat's top edge away from the student), in three.js camera space. */
export function trayMatrix(r1: Vec3, r2: Vec3, centre: Vec3): Matrix4 {
  // OpenCV camera (x right, y down, z forward) → three.js camera (x right, y up, z back).
  const flip = (v: Vec3) => new Vector3(v[0], -v[1], -v[2])
  const x = flip(r1)
  const z = flip(r2) // the mat's +y (down the page) points towards the viewer
  const y = new Vector3().crossVectors(z, x)
  const m = new Matrix4().makeBasis(x, y, z)
  m.setPosition(flip(centre).multiplyScalar(0.001))
  return m
}

export function useMatTracking(video: HTMLVideoElement | null, enabled: boolean): MatTrack {
  const [track, setTrack] = useState<MatTrack>({
    status: 'off',
    matrix: null,
    vfovDeg: 50,
    video: { width: 0, height: 0 },
  })
  const filters = useRef({
    pos: [new OneEuro(1.5, 0.004), new OneEuro(1.5, 0.004), new OneEuro(1.5, 0.004)],
    focal: new OneEuro(0.3, 0),
    quat: new Quaternion(),
    hasQuat: false,
  })

  useEffect(() => {
    if (!enabled || !video) {
      setTrack((t) => ({ ...t, status: 'off', matrix: null }))
      return
    }
    const fl = filters.current
    // A new run starts from nothing: an old pose would put the tray where the mat was
    // the last time (B-124).
    fl.hasQuat = false
    for (const f of fl.pos) f.reset()
    fl.focal.reset()
    let live = true
    let timer = 0
    let lastSeen = 0
    let frameId = 0
    let focal: number | null = null
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const worker = new Worker(new URL('../markers/marker.worker.ts', import.meta.url), {
      type: 'module',
    })
    // No 2D canvas (memory pressure, a locked-down browser): no frame can ever be
    // read, so say the mat is unavailable instead of searching forever (P8-156).
    if (!ctx) {
      worker.terminate()
      setTrack((t) => ({ ...t, status: 'unavailable', matrix: null }))
      return
    }
    setTrack((t) => ({ ...t, status: 'searching', matrix: null }))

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
      // Hand mode in the overlay reads the same video: it leaves this frame alone (P8-295).
      markCapture(video, performance.now())
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const msg: MarkerFrame = {
        id: ++frameId,
        width: img.width,
        height: img.height,
        data: img.data.buffer,
      }
      worker.postMessage(msg, [msg.data])
    }

    // A worker that fails never answers, and only an answer schedules the next frame:
    // say so instead of searching forever (B-156).
    const fail = () => {
      if (!live) return
      live = false
      window.clearTimeout(timer)
      setTrack((t) => ({ ...t, status: 'unavailable', matrix: null }))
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
      const fit = fitPlane(
        found,
        matMarkerCorners,
        MAT_OUTLINE,
        { width: vw, height: vh },
        { minAreaShare: 0.01 },
      )
      if (fit) {
        lastSeen = now
        const cx = vw / 2
        const cy = vh / 2
        // The focal length settles over a few views; a straight-on view adds nothing.
        const est = focalFromHomography(fit.homography, cx, cy)
        const f0 = focal ?? focalFromFov(vw)
        focal = filters.current.focal.filter(est ?? f0, now)
        const pose = poseFromHomography(fit.homography, focal, cx, cy)
        if (pose) {
          const centre = planePoint(pose, MAT.page.w / 2, MAT.page.h / 2)
          const raw = trayMatrix(pose.r1, pose.r2, centre)
          const p = new Vector3().setFromMatrixPosition(raw)
          const q = new Quaternion().setFromRotationMatrix(raw)
          const fl = filters.current
          const pos = new Vector3(
            fl.pos[0].filter(p.x, now),
            fl.pos[1].filter(p.y, now),
            fl.pos[2].filter(p.z, now),
          )
          if (!fl.hasQuat) fl.quat.copy(q)
          else fl.quat.slerp(q, 0.35)
          fl.hasQuat = true
          const matrix = new Matrix4().compose(pos, fl.quat.clone(), new Vector3(1, 1, 1))
          setTrack({
            status: 'tracking',
            matrix,
            vfovDeg: (2 * Math.atan(vh / 2 / focal) * 180) / Math.PI,
            video: { width: vw, height: vh },
          })
        }
      } else if (lastSeen && now - lastSeen > LOST_MS) {
        setTrack((t) => (t.status === 'lost' ? t : { ...t, status: 'lost' }))
      }
      next()
    }
    next()
    return () => {
      live = false
      window.clearTimeout(timer)
      worker.terminate()
      fl.pos.forEach((f) => f.reset())
      fl.focal.reset()
      fl.hasQuat = false
    }
  }, [video, enabled])

  return track
}
