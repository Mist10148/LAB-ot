import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { FrameConfirmer } from './confirm'
import type { Detection } from './decode'
import type { WorkerIn, WorkerOut } from './detector.worker'

export const MODEL_URL: string =
  import.meta.env.VITE_DETECTOR_MODEL_URL ?? '/models/sinag-detector-v0-coco-320.onnx'

export type DetectorStatus = 'idle' | 'loading' | 'ready' | 'error'

interface LabelsFile {
  labels: string[]
  imgsz: number
}

/**
 * Runs detection on a <video> element. The interval auto-tunes to the measured
 * inference time (P2-09): slow phones run less often instead of freezing.
 */
export function useDetector(videoRef: RefObject<HTMLVideoElement | null>) {
  const workerRef = useRef<Worker | null>(null)
  const confirmer = useRef(new FrameConfirmer())
  const runningRef = useRef(false)
  const busyRef = useRef(false)
  const readyRef = useRef(false)
  const seq = useRef(0)
  const [status, setStatus] = useState<DetectorStatus>('idle')
  const [backend, setBackend] = useState<string | null>(null)
  const [detections, setDetections] = useState<Detection[]>([])
  const [confirmed, setConfirmed] = useState<Map<string, number>>(new Map())
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 })
  const [ms, setMs] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const msRef = useRef(200)

  const load = useCallback(async () => {
    if (workerRef.current) return
    setStatus('loading')
    try {
      const meta = (await (await fetch(MODEL_URL.replace(/\.onnx$/, '.labels.json'))).json()) as LabelsFile
      const worker = new Worker(new URL('./detector.worker.ts', import.meta.url), { type: 'module' })
      workerRef.current = worker
      worker.onmessage = (e: MessageEvent<WorkerOut>) => {
        const msg = e.data
        if (msg.type === 'ready') {
          readyRef.current = true
          setBackend(msg.backend)
          setStatus('ready')
        } else if (msg.type === 'error') {
          setError(msg.message)
          setStatus('error')
          busyRef.current = false
        } else if (msg.type === 'result') {
          busyRef.current = false
          msRef.current = msg.ms
          setMs(Math.round(msg.ms))
          setDetections(msg.detections)
          setFrameSize({ width: msg.width, height: msg.height })
          confirmer.current.push(msg.detections)
          setConfirmed(confirmer.current.confirmed())
        }
      }
      const init: WorkerIn = {
        type: 'init',
        modelUrl: new URL(MODEL_URL, location.href).href,
        labels: meta.labels,
        size: meta.imgsz,
        wasmPaths: new URL('/ort/', location.href).href,
      }
      worker.postMessage(init)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setStatus('error')
    }
  }, [])

  const detectOnce = useCallback(async () => {
    const video = videoRef.current
    const worker = workerRef.current
    // Only send frames once the model session is ready, one at a time.
    if (!video || !worker || !readyRef.current || busyRef.current || video.readyState < 2) return
    busyRef.current = true
    try {
      const bitmap = await createImageBitmap(video)
      const msg: WorkerIn = { type: 'detect', id: ++seq.current, bitmap }
      worker.postMessage(msg, [bitmap])
    } catch {
      busyRef.current = false
    }
  }, [videoRef])

  const start = useCallback(() => {
    if (runningRef.current) return
    runningRef.current = true
    const loop = async () => {
      if (!runningRef.current) return
      if (!document.hidden) await detectOnce()
      // Auto-tune: wait about twice the last inference time (100 ms – 1 s).
      const wait = Math.min(1000, Math.max(100, msRef.current * 2))
      setTimeout(loop, wait)
    }
    void loop()
  }, [detectOnce])

  const stop = useCallback(() => {
    runningRef.current = false
  }, [])

  const reset = useCallback(() => {
    confirmer.current.reset()
    setConfirmed(new Map())
    setDetections([])
  }, [])

  useEffect(
    () => () => {
      runningRef.current = false
      workerRef.current?.terminate()
      workerRef.current = null
    },
    [],
  )

  return { status, backend, detections, confirmed, frameSize, ms, error, load, start, stop, detectOnce, reset }
}
