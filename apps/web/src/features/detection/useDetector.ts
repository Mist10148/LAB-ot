import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { FrameConfirmer } from './confirm'
import type { Detection } from './decode'
import type { WorkerIn, WorkerOut } from './detector.worker'
import { mergeDetections } from './merge'
import { LabHistory } from './labSampling'

/** The bundled model carries its content hash, so a new model is never served from an old cache. */
export const MODEL_URL: string =
  import.meta.env.VITE_DETECTOR_MODEL_URL ??
  `/models/sinag-detector-v0-coco-320.onnx?v=${__MODEL_HASH__}`
const LAB_MODEL_URL = `/models/sinag-detector-lab-320.onnx?v=${__LAB_MODEL_HASH__}`

export type DetectorStatus = 'idle' | 'loading' | 'ready' | 'error'

/** A detector result older than this is too stale to prove something is absent. */
export const FRESH_MS = 3000

interface LabelsFile {
  labels: string[]
  imgsz: number
}

/** What the rule engine needs to trust an "absent" check. */
export interface DetectorHealth {
  ready: boolean
  fresh: boolean
  labels: ReadonlySet<string>
}

export function sameCounts(
  a: ReadonlyMap<string, number>,
  b: ReadonlyMap<string, number>,
): boolean {
  if (a.size !== b.size) return false
  for (const [k, v] of a) if (b.get(k) !== v) return false
  return true
}

/**
 * Runs detection on a <video> element. The interval auto-tunes to the measured
 * inference time (P2-09): slow phones run less often instead of freezing.
 * State only changes when something visible changes, so pages don't re-render
 * on every frame for nothing.
 */
export function useDetector(videoRef: RefObject<HTMLVideoElement | null>) {
  const workerRef = useRef<Worker | null>(null)
  const loadRef = useRef<Promise<void> | null>(null)
  const confirmer = useRef(new FrameConfirmer())
  const labHistory = useRef(new LabHistory())
  const labLabels = useRef<ReadonlySet<string>>(new Set())
  const loopGen = useRef(0)
  const runningRef = useRef(false)
  const busyRef = useRef(false)
  const readyRef = useRef(false)
  const lastResultAt = useRef(0)
  const labelsRef = useRef<ReadonlySet<string>>(new Set())
  const seq = useRef(0)
  /** Frames sent at or before this id belong to an earlier step or scan: ignore them. */
  const resetAt = useRef(0)
  /** Set on unmount so a load still in flight never creates an orphan worker. */
  const disposed = useRef(false)
  const [status, setStatus] = useState<DetectorStatus>('idle')
  const [backend, setBackend] = useState<string | null>(null)
  const [detections, setDetections] = useState<Detection[]>([])
  const [confirmed, setConfirmed] = useState<Map<string, number>>(new Map())
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 })
  const [ms, setMs] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const msRef = useRef(200)

  const teardown = useCallback(() => {
    workerRef.current?.terminate()
    workerRef.current = null
    loadRef.current = null
    readyRef.current = false
    busyRef.current = false
  }, [])

  const load = useCallback((): Promise<void> => {
    // Share one in-flight load between quick repeated calls.
    if (loadRef.current) return loadRef.current
    const p = (async () => {
      setStatus('loading')
      setError(null)
      try {
        // Same name and version query as the model: x.onnx?v=h -> x.labels.json?v=h
        // A custom model override remains a single model, with its own label file.
        const urls = import.meta.env.VITE_DETECTOR_MODEL_URL
          ? [MODEL_URL]
          : [MODEL_URL, LAB_MODEL_URL]
        const models = await Promise.all(
          urls.map(async (url) => {
            const res = await fetch(url.replace(/\.onnx(\?.*)?$/, '.labels.json$1'))
            if (!res.ok) throw new Error(`Model labels not found (${res.status})`)
            const meta = (await res.json()) as LabelsFile
            return {
              modelUrl: new URL(url, location.href).href,
              labels: meta.labels,
              size: meta.imgsz,
            }
          }),
        )
        labelsRef.current = new Set(models.flatMap((model) => model.labels))
        labLabels.current = new Set(models[1]?.labels ?? [])
        if (disposed.current) return
        const worker = new Worker(new URL('./detector.worker.ts', import.meta.url), {
          type: 'module',
        })
        workerRef.current = worker
        worker.onmessage = (e: MessageEvent<WorkerOut>) => {
          if (workerRef.current !== worker) return
          const msg = e.data
          if (msg.type === 'ready') {
            readyRef.current = true
            setBackend(msg.backend)
            setStatus('ready')
          } else if (msg.type === 'error') {
            setError(msg.message)
            setStatus('error')
            teardown() // allow load() to retry
          } else if (msg.type === 'result') {
            busyRef.current = false
            if (msg.failed || msg.id <= resetAt.current) return
            const now = performance.now()
            lastResultAt.current = now
            labHistory.current.update(msg.labDetections, now, FRESH_MS)
            const merged = mergeDetections([...msg.detections, ...labHistory.current.current()])
            msRef.current = msg.ms
            const rounded = Math.round(msg.ms / 10) * 10
            setMs((prev) => (prev === rounded ? prev : rounded))
            setDetections(merged)
            setFrameSize((prev) =>
              prev.width === msg.width && prev.height === msg.height
                ? prev
                : { width: msg.width, height: msg.height },
            )
            confirmer.current.push(merged.filter((d) => !labLabels.current.has(d.label)))
            const next = new Map([
              ...confirmer.current.confirmed(),
              ...labHistory.current.confirmed(),
            ])
            setConfirmed((prev) => (sameCounts(prev, next) ? prev : next))
          }
        }
        worker.onerror = (ev) => {
          if (workerRef.current !== worker) return
          setError(ev.message || 'Detector worker failed')
          setStatus('error')
          teardown()
        }
        const init: WorkerIn = {
          type: 'init',
          models,
          wasmPaths: new URL(`/ort/${__ORT_VERSION__}/`, location.href).href,
        }
        worker.postMessage(init)
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
        setStatus('error')
        teardown()
      }
    })()
    loadRef.current = p
    return p
  }, [teardown])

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

  const reset = useCallback(() => {
    resetAt.current = seq.current
    confirmer.current.reset()
    labHistory.current.reset()
    lastResultAt.current = 0
    setConfirmed((prev) => (prev.size ? new Map() : prev))
    setDetections((prev) => (prev.length ? [] : prev))
  }, [])

  const start = useCallback(() => {
    if (runningRef.current) return
    runningRef.current = true
    const gen = ++loopGen.current
    const loop = async () => {
      // A stop() + start() pair gets a new generation; old loops exit.
      if (!runningRef.current || gen !== loopGen.current) return
      if (!document.hidden) await detectOnce()
      // Auto-tune: wait about twice the last inference time (100 ms – 1 s).
      const wait = Math.min(1000, Math.max(100, msRef.current * 2))
      setTimeout(loop, wait)
    }
    void loop()
  }, [detectOnce])

  const stop = useCallback(() => {
    runningRef.current = false
    loopGen.current++
    reset()
  }, [reset])

  /** Snapshot for rule checks: is the detector trustworthy right now? */
  const health = useCallback(
    (): DetectorHealth => ({
      ready: readyRef.current && runningRef.current,
      fresh: lastResultAt.current > 0 && performance.now() - lastResultAt.current < FRESH_MS,
      labels: labHistory.current.fresh(performance.now(), FRESH_MS)
        ? labelsRef.current
        : new Set([...labelsRef.current].filter((label) => !labLabels.current.has(label))),
    }),
    [],
  )

  useEffect(() => {
    // Reset on (re)mount: StrictMode unmounts and remounts once in development.
    disposed.current = false
    const loops = loopGen
    return () => {
      disposed.current = true
      runningRef.current = false
      loops.current++ // a counter, not a DOM node: bumping the live value is intended
      teardown()
    }
  }, [teardown])

  return {
    status,
    backend,
    detections,
    confirmed,
    frameSize,
    ms,
    error,
    load,
    start,
    stop,
    detectOnce,
    reset,
    health,
  }
}
