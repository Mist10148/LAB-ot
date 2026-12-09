/**
 * Hand mode's camera and model loop (P8-179). Opens the front camera at 640×480 (the CPU
 * model misses hands below 480p), loads the hand landmarker (GPU first, then CPU), and
 * calls `onFrame` with one hand's 21 points, or null, for every new camera frame
 * (`requestVideoFrameCallback`, or animation frames where it is missing).
 *
 * The fps watchdog (`judgeSpeed`) swaps a slow GPU model for the CPU one, and gives up
 * when the CPU one is slow too. Any failure (no camera, no SIMD, model would not load,
 * offline before the first use, too slow) ends with `status: 'failed'` and a reason; the
 * caller hands over to Touch & mouse. Frames and points stay in this tab, in memory only.
 *
 * With `external` (Hand mode in the camera overlay, P8-295) it opens no camera of its own:
 * it reads the overlay's back-camera video, never stops that stream, and skips the frames
 * the mat's marker worker has just taken (`frameShare.ts`).
 */
import { useEffect, useRef, useState, type RefObject } from 'react'
import { judgeSpeed, type FrameSample, type Landmarks } from './hand'
import { hasWasmSimd } from './handAssets'
import { markerHas } from './frameShare'
import type { Delegate } from './handRuntime'

export type HandStatus = 'starting' | 'downloading' | 'running' | 'failed'
export type HandFailure = 'camera' | 'nosimd' | 'load' | 'slow'

interface Landmarker {
  detectForVideo: (
    v: HTMLVideoElement,
    t: number,
  ) => { landmarks: Landmarks[]; handedness?: { categoryName: string }[][] }
  close: () => void
}

/** Which hand MediaPipe thinks it is ("Left" / "Right"), as the camera saw it. */
export type Handedness = 'Left' | 'Right' | 'Unknown'

type VideoWithFrames = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number
  cancelVideoFrameCallback?: (id: number) => void
}

export function useHandTracker({
  videoRef,
  onFrame,
  external = null,
}: {
  videoRef: RefObject<HTMLVideoElement | null>
  /** A video that is already playing (the overlay's back camera); no stream is opened. */
  external?: HTMLVideoElement | null
  onFrame: (lm: Landmarks | null, tMs: number, hand: Handedness) => void
}): {
  status: HandStatus
  failure: HandFailure | null
  delegate: Delegate | null
  /** Model runs per second over the last second, for the try-out log (P8-276). */
  fps: number
} {
  const [status, setStatus] = useState<HandStatus>('starting')
  const [failure, setFailure] = useState<HandFailure | null>(null)
  const [delegate, setDelegate] = useState<Delegate | null>(null)
  const [fps, setFps] = useState(0)
  const frame = useRef(onFrame)
  useEffect(() => {
    frame.current = onFrame
  })

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null
    let model: Landmarker | null = null
    let handle = 0
    const fail = (why: HandFailure) => {
      if (stopped) return
      setFailure(why)
      setStatus('failed')
      stop()
    }
    const stop = () => {
      stopped = true
      const v = (external ?? videoRef.current) as VideoWithFrames | null
      if (v?.cancelVideoFrameCallback) v.cancelVideoFrameCallback(handle)
      cancelAnimationFrame(handle)
      stream?.getTracks().forEach((t) => t.stop())
      model?.close()
      model = null
    }

    async function load(d: Delegate): Promise<Landmarker> {
      const { createHandLandmarker } = await import('./handRuntime')
      return (await createHandLandmarker(d)) as unknown as Landmarker
    }

    async function start() {
      if (!hasWasmSimd()) return fail('nosimd')
      const video = (external ?? videoRef.current) as VideoWithFrames | null
      if (!video) return fail('camera')
      if (!external) {
        if (!navigator.mediaDevices?.getUserMedia) return fail('camera')
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          })
        } catch {
          return fail('camera')
        }
        if (stopped) return stop()
        video.srcObject = stream
        video.muted = true
        await video.play().catch(() => undefined)
      }
      setStatus('downloading')
      let using: Delegate = 'GPU'
      try {
        model = await load('GPU')
      } catch {
        using = 'CPU'
        try {
          model = await load('CPU')
        } catch {
          return fail('load')
        }
      }
      if (stopped) return stop()
      setDelegate(using)
      setStatus('running')

      let samples: FrameSample[] = []
      let swapping = false
      let lastFps = 0
      const next = () => {
        if (stopped) return
        handle = video.requestVideoFrameCallback
          ? video.requestVideoFrameCallback(tick)
          : requestAnimationFrame(tick)
      }
      const tick = () => {
        if (stopped || !model) return
        if (video.readyState < 2 || swapping) return next()
        const t = performance.now()
        // One camera, two models: a frame the marker just took is left to it (P8-295).
        if (external && markerHas(video, t)) return next()
        let lm: Landmarks | null
        let hand: Handedness = 'Unknown'
        try {
          const r = model.detectForVideo(video, t)
          lm = r.landmarks[0] ?? null
          const name = r.handedness?.[0]?.[0]?.categoryName
          if (name === 'Left' || name === 'Right') hand = name
        } catch {
          return fail('load')
        }
        const ms = performance.now() - t
        samples.push({ t, ms })
        if (samples.length > 200) samples = samples.slice(-120)
        if (t - lastFps > 1000) {
          setFps(samples.filter((s) => s.t > t - 1000).length)
          lastFps = t
        }
        frame.current(lm, t, hand)
        if (judgeSpeed(samples, t) === 'slow') {
          if (using === 'CPU') return fail('slow')
          // The GPU model is slow on this phone: try the CPU one before giving up.
          swapping = true
          model.close()
          model = null
          load('CPU')
            .then((m) => {
              if (stopped) return m.close()
              model = m
              using = 'CPU'
              setDelegate('CPU')
              samples = []
              swapping = false
              next()
            })
            .catch(() => fail('slow'))
          return
        }
        next()
      }
      next()
    }

    void start()
    return stop
  }, [videoRef, external])

  return { status, failure, delegate, fps }
}
