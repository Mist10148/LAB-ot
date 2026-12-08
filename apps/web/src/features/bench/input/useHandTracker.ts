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
 */
import { useEffect, useRef, useState, type RefObject } from 'react'
import { judgeSpeed, type FrameSample, type Landmarks } from './hand'
import { hasWasmSimd } from './handAssets'
import type { Delegate } from './handRuntime'

export type HandStatus = 'starting' | 'downloading' | 'running' | 'failed'
export type HandFailure = 'camera' | 'nosimd' | 'load' | 'slow'

interface Landmarker {
  detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks: Landmarks[] }
  close: () => void
}

type VideoWithFrames = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number
  cancelVideoFrameCallback?: (id: number) => void
}

export function useHandTracker({
  videoRef,
  onFrame,
}: {
  videoRef: RefObject<HTMLVideoElement | null>
  onFrame: (lm: Landmarks | null, tMs: number) => void
}): { status: HandStatus; failure: HandFailure | null; delegate: Delegate | null } {
  const [status, setStatus] = useState<HandStatus>('starting')
  const [failure, setFailure] = useState<HandFailure | null>(null)
  const [delegate, setDelegate] = useState<Delegate | null>(null)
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
      const v = videoRef.current as VideoWithFrames | null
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
      const video = videoRef.current as VideoWithFrames | null
      if (!video || !navigator.mediaDevices?.getUserMedia) return fail('camera')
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
        let lm: Landmarks | null
        try {
          lm = model.detectForVideo(video, t).landmarks[0] ?? null
        } catch {
          return fail('load')
        }
        const ms = performance.now() - t
        samples.push({ t, ms })
        if (samples.length > 200) samples = samples.slice(-120)
        frame.current(lm, t)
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
  }, [videoRef])

  return { status, failure, delegate }
}
