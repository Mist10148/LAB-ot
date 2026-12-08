import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { materialsFile } from '@/content'
import { autoTier, readDevice, type Tier } from '@/lib/graphics'
import type { Detection } from './decode'
import type { WorkerIn, WorkerOut } from './detector.worker'
import { FixtureWorker, recordedFrame } from './fixtureWorker'
import { fuse } from './fusion'
import { shouldRunLab } from './labSampling'
import { detectorModelUrls } from './modelUrl'
import { labEveryFrame, trackerOptions, type ScanContext } from './scanContext'
import { Thresholds } from './thresholds'
import { mergeTile, TILE_COUNT, tilesFit } from './tiles'
import { Tracker, type Track } from './tracker'
import { QualityMonitor, type QualityHint } from './scanQuality'

/** The model files to load: both bundled models (hashed URLs), or a single override (B-148). */
const MODEL_URLS = detectorModelUrls(
  import.meta.env.VITE_DETECTOR_MODEL_URL,
  __MODEL_HASH__,
  __LAB_MODEL_HASH__,
)
/** The main model's URL. */
export const MODEL_URL: string = MODEL_URLS[0]

export type DetectorStatus = 'idle' | 'loading' | 'ready' | 'error'

/** A detector result older than this is too stale to prove something is absent. */
export const FRESH_MS = 3000

/** How long "Scan once" looks for, ms (B-162: tap-to-scan for slow phones). */
export const SCAN_ONCE_MS = 2000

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

/** A tracked item as the camera view draws it: its box, its label and its state. */
export interface TrackedDetection extends Detection {
  /** The tracker's id for this item. */
  id: number
  /** Seen in enough frames to count. */
  confirmed: boolean
  /** Two look-alike labels it could be: the view asks the student. */
  ask: [string, string] | null
}

export function sameCounts(
  a: ReadonlyMap<string, number>,
  b: ReadonlyMap<string, number>,
): boolean {
  if (a.size !== b.size) return false
  for (const [k, v] of a) if (b.get(k) !== v) return false
  return true
}

/** Per-class thresholds, with every `forbidden` class of materials.json as a hazard. */
const HAZARDS = new Set(materialsFile.forbidden.map((f) => f.detectClass))
export const THRESHOLDS = new Thresholds(undefined, undefined, HAZARDS)

let tier: Tier | null = null
/** The device's Auto tier (memory and cores; WebGL does not matter for detection). */
const deviceTier = () => (tier ??= autoTier(readDevice(true)))

const toView = (t: Track): TrackedDetection => ({
  ...t.box,
  score: t.meanScore,
  classId: -1,
  label: t.label,
  id: t.id,
  confirmed: t.confirmed,
  ask: t.ask,
})

const IMPROVISED: ScanContext = { mode: 'improvised' }

/** Within 1% of the frame's longer side of an edge (as the tracker's edge rule). */
const cutByEdge = (b: { x1: number; y1: number; x2: number; y2: number }, w: number, h: number) => {
  const e = 0.01 * Math.max(w, h)
  return b.x1 <= e || b.y1 <= e || b.x2 >= w - e || b.y2 >= h - e
}

/**
 * Runs detection on a <video> element (docs/plans/scan-accuracy.md). Each frame's boxes
 * go through per-class thresholds and cross-model fusion into a tracker, so every item
 * keeps one id and is counted once:
 * - `confirmed`: what is on the table now (lesson checks);
 * - `tally`: everything confirmed since the last reset (the Finder's and sandbox's scan);
 * - `detections`: the tracked items in view, with "beaker or cup?" questions.
 * The interval auto-tunes to the measured inference time (P2-09): slow phones run less
 * often instead of freezing. State only changes when something visible changes.
 */
export function useDetector(
  videoRef: RefObject<HTMLVideoElement | null>,
  context: ScanContext = IMPROVISED,
) {
  const workerRef = useRef<Worker | null>(null)
  const loadRef = useRef<Promise<void> | null>(null)
  const labLabels = useRef<ReadonlySet<string>>(new Set())
  const loopGen = useRef(0)
  const runningRef = useRef(false)
  const busyRef = useRef(false)
  const readyRef = useRef(false)
  const lastResultAt = useRef(0)
  const lastLabAt = useRef(0)
  const lastLabMs = useRef<number | null>(null)
  const tileTurn = useRef(0)
  const labelsRef = useRef<ReadonlySet<string>>(new Set())
  const seq = useRef(0)
  /** Frames sent at or before this id belong to an earlier step or scan: ignore them. */
  const resetAt = useRef(0)
  /** Set on unmount so a load still in flight never creates an orphan worker. */
  const disposed = useRef(false)
  const [status, setStatus] = useState<DetectorStatus>('idle')
  const [backend, setBackend] = useState<string | null>(null)
  const [detections, setDetections] = useState<TrackedDetection[]>([])
  const [confirmed, setConfirmed] = useState<Map<string, number>>(new Map())
  const [tally, setTally] = useState<Map<string, number>>(new Map())
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 })
  const [ms, setMs] = useState(0)
  const [error, setError] = useState<string | null>(null)
  /** "Hold still", "More light, please"… (P8-130), or null. */
  const [hint, setHint] = useState<QualityHint | null>(null)
  const qualityRef = useRef(new QualityMonitor())
  const msRef = useRef(200)
  const stillRef = useRef(false)

  // One tracker per scan context: a new mode or lesson starts from nothing.
  const ctxKey = `${context.mode}|${context.expected?.join(',') ?? ''}`
  const contextRef = useRef(context)
  contextRef.current = context
  const tracker = useMemo(
    () =>
      new Tracker(
        trackerOptions(
          contextRef.current,
          materialsFile.materials,
          (l) => THRESHOLDS.rule(l),
          HAZARDS,
        ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key is the context
    [ctxKey],
  )
  const trackerRef = useRef(tracker)
  trackerRef.current = tracker

  /** Pushes the tracker's state into React, only where something changed. */
  const publish = useCallback((now: number) => {
    const t = trackerRef.current
    const view = t
      .all()
      .filter((x) => x.visible && !x.dropped)
      .map(toView)
    setDetections((prev) => (prev.length === 0 && view.length === 0 ? prev : view))
    const live = t.live(now)
    setConfirmed((prev) => (sameCounts(prev, live) ? prev : live))
    const all = t.tally()
    setTally((prev) => (sameCounts(prev, all) ? prev : all))
  }, [])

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
        const urls = MODEL_URLS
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
        // e2e builds can answer with recorded boxes instead of the model (P8-211).
        const worker =
          import.meta.env.VITE_E2E_DETECTIONS === 'true' && recordedFrame()
            ? (new FixtureWorker() as unknown as Worker)
            : new Worker(new URL('./detector.worker.ts', import.meta.url), {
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
            const arrived = performance.now()
            lastResultAt.current = arrived
            // The tracker's clock is when the frame was taken, not when its result came
            // back after a variable inference time (P8-129).
            const now = msg.at ?? arrived
            if (msg.labDetections) {
              lastLabAt.current = now
              if (msg.labMs !== undefined) lastLabMs.current = msg.labMs
            }
            msRef.current = msg.ms
            const rounded = Math.round(msg.ms / 10) * 10
            setMs((prev) => (prev === rounded ? prev : rounded))
            setFrameSize((prev) =>
              prev.width === msg.width && prev.height === msg.height
                ? prev
                : { width: msg.width, height: msg.height },
            )
            // Thresholds per class, the tile's extra boxes, then one box per object.
            let household = THRESHOLDS.filter(msg.detections)
            if (msg.tileDetections)
              household = mergeTile(household, THRESHOLDS.filter(msg.tileDetections))
            if (msg.flipDetections)
              household = mergeTile(household, THRESHOLDS.filter(msg.flipDetections))
            const lab = msg.labDetections ? THRESHOLDS.filter(msg.labDetections) : []
            const fused = fuse([...household, ...lab])
            // Blur, light and items cut by the frame's edge (P8-130).
            const cut = fused.filter((b) => cutByEdge(b, msg.width, msg.height)).length
            const q = msg.quality
              ? qualityRef.current.update(msg.quality, now, cut, fused.length)
              : { blurred: false, hint: null }
            setHint((prev) => (prev === q.hint ? prev : q.hint))
            trackerRef.current.update(
              fused,
              now,
              { width: msg.width, height: msg.height },
              !!msg.labDetections,
              q.blurred,
            )
            publish(now)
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
          // Decode down to the lowest per-class threshold; each class's own applies after.
          minScore: THRESHOLDS.floor(),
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
  }, [teardown, publish])

  const detectOnce = useCallback(async () => {
    const video = videoRef.current
    const worker = workerRef.current
    // Only send frames once the model session is ready, one at a time.
    if (!video || !worker || !readyRef.current || busyRef.current || video.readyState < 2) return
    busyRef.current = true
    try {
      const at = performance.now()
      const bitmap = await createImageBitmap(video)
      const id = ++seq.current
      const t = deviceTier()
      const lab = labEveryFrame(contextRef.current, t, lastLabMs.current) || shouldRunLab(id)
      const tile = tilesFit(t, msRef.current) ? tileTurn.current++ % TILE_COUNT : null
      const msg: WorkerIn = { type: 'detect', id, bitmap, lab, tile, at, flip: stillRef.current }
      worker.postMessage(msg, [bitmap])
    } catch {
      busyRef.current = false
    }
  }, [videoRef])

  const reset = useCallback(() => {
    resetAt.current = seq.current
    trackerRef.current.reset()
    qualityRef.current.reset()
    setHint(null)
    lastResultAt.current = 0
    lastLabAt.current = 0
    setConfirmed((prev) => (prev.size ? new Map() : prev))
    setTally((prev) => (prev.size ? new Map() : prev))
    setDetections((prev) => (prev.length ? [] : prev))
  }, [])

  // A new tracker (another mode or lesson) starts with nothing shown, and frames still in
  // flight from the old context are not fed to it (B-179).
  useEffect(() => {
    resetAt.current = seq.current
    setConfirmed((prev) => (prev.size ? new Map() : prev))
    setTally((prev) => (prev.size ? new Map() : prev))
    setDetections((prev) => (prev.length ? [] : prev))
  }, [tracker])

  /**
   * Starts the loop. `still`: the phone is held still for a short look (Scan once), so each
   * frame also runs mirrored: on the household stills that counted 3 more images in 100
   * exactly right (P8-133), at the cost of a second household run per frame.
   */
  const start = useCallback(
    (opts?: { still?: boolean }) => {
      stillRef.current = !!opts?.still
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
    },
    [detectOnce],
  )

  /** Stops the loop; `{ keep: true }` leaves the scan's counts (Scan once), else they reset. */
  const stop = useCallback(
    (opts?: { keep?: boolean }) => {
      runningRef.current = false
      loopGen.current++
      if (opts?.keep !== true) reset()
    },
    [reset],
  )

  /** The student answered "Is this a beaker or a cup?" (null: neither). */
  const answer = useCallback(
    (id: number, label: string | null) => {
      trackerRef.current.answer(id, label)
      publish(performance.now())
    },
    [publish],
  )

  /** Snapshot for rule checks: is the detector trustworthy right now? */
  const health = useCallback(
    (): DetectorHealth => ({
      ready: readyRef.current && runningRef.current,
      fresh: lastResultAt.current > 0 && performance.now() - lastResultAt.current < FRESH_MS,
      labels:
        lastLabAt.current > 0 && performance.now() - lastLabAt.current < FRESH_MS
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
    tally,
    frameSize,
    ms,
    error,
    load,
    start,
    stop,
    detectOnce,
    reset,
    answer,
    health,
    hint,
  }
}

export type Detector = ReturnType<typeof useDetector>
