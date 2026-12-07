/// <reference lib="webworker" />
/**
 * Detector Web Worker: runs the YOLO ONNX model with onnxruntime-web
 * (WebGPU first, WASM fallback) so the UI thread never blocks. Spec: docs/COMPUTER-VISION.md §4
 */
import * as ort from 'onnxruntime-web/webgpu'
import { backendLabel } from './backend'
import { decodeNms, decodeRaw, letterbox, rgbaToChw, type Detection } from './decode'
import { shouldRunLab } from './labSampling'
import { fromTile, tileRect } from './tiles'
import { signature } from './appearance'
import { measureQuality, type FrameQuality } from './scanQuality'

export type WorkerIn =
  | {
      type: 'init'
      models: { modelUrl: string; labels: string[]; size: number }[]
      wasmPaths: string
      minScore?: number
    }
  | {
      type: 'detect'
      id: number
      bitmap: ImageBitmap
      /** Run the equipment model on this frame (default: every 3rd frame). */
      lab?: boolean
      /** Also run the COCO model on this tile of a 2×2 grid (fast devices, P8-92). */
      tile?: number | null
      /** When the frame was captured (performance.now()), echoed back (P8-129). */
      at?: number
      /** Also run the household model on the mirrored frame (Scan once, P8-133). */
      flip?: boolean
    }

export type WorkerOut =
  | { type: 'ready'; backend: string }
  | { type: 'error'; message: string }
  | {
      type: 'result'
      id: number
      detections: Detection[]
      /** Present only when the equipment model actually ran on this frame. */
      labDetections?: Detection[]
      /** Present only when a tile ran: its boxes, already in frame pixels. */
      tileDetections?: Detection[]
      ms: number
      /** Time of the equipment model alone, when it ran. */
      labMs?: number
      width: number
      height: number
      failed?: boolean
      /** When the frame was captured, as sent. */
      at?: number
      /** Sharpness and light of the frame (scanQuality.ts, P8-130). */
      quality?: FrameQuality
      /** Present only when asked: the mirrored frame's boxes, mapped back. */
      flipDetections?: Detection[]
    }

let sessions: { session: ort.InferenceSession; labels: string[] }[] = []
let size = 320
let minScore = 0.35
let canvas: OffscreenCanvas | null = null

const post = (msg: WorkerOut) => (self as DedicatedWorkerGlobalScope).postMessage(msg)

async function init(msg: Extract<WorkerIn, { type: 'init' }>) {
  if (!msg.models.length || msg.models.some((model) => model.size !== msg.models[0].size))
    throw new Error('Detector models must use the same input size')
  size = msg.models[0].size
  minScore = msg.minScore ?? minScore
  ort.env.wasm.wasmPaths = msg.wasmPaths
  ort.env.wasm.numThreads = 1 // no COOP/COEP headers required
  // ORT prints performance notes (e.g. shape ops placed on the CPU) as console errors;
  // only real errors should reach the console.
  ort.env.logLevel = 'error'
  const tryCreate = async (modelUrl: string, eps: string[]) =>
    ort.InferenceSession.create(modelUrl, { executionProviders: eps, logSeverityLevel: 3 })
  const backends: string[] = []
  sessions = []
  for (const model of msg.models) {
    let session: ort.InferenceSession
    try {
      if (!('gpu' in navigator)) throw new Error('no webgpu')
      session = await tryCreate(model.modelUrl, ['webgpu'])
      backends.push('webgpu')
    } catch {
      session = await tryCreate(model.modelUrl, ['wasm'])
      backends.push('wasm')
    }
    sessions.push({ session, labels: model.labels })
  }
  canvas = new OffscreenCanvas(size, size)
  post({ type: 'ready', backend: backendLabel(backends) })
}

/** Letterboxes a region of the bitmap into the model's input and runs the sessions. */
async function infer(
  bitmap: ImageBitmap,
  region: { x: number; y: number; w: number; h: number },
  models: typeof sessions,
  times?: number[],
  look?: { quality?: FrameQuality },
  mirror = false,
): Promise<Detection[][]> {
  const lb = letterbox(region.w, region.h, size)
  const ctx = canvas!.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = 'rgb(114,114,114)'
  ctx.fillRect(0, 0, size, size)
  // Mirrored left to right about the input's centre (the padding is the same both sides).
  if (mirror) ctx.setTransform(-1, 0, 0, 1, size, 0)
  ctx.drawImage(bitmap, region.x, region.y, region.w, region.h, lb.dx, lb.dy, lb.nw, lb.nh)
  if (mirror) ctx.setTransform(1, 0, 0, 1, 0, 0)
  const pixels = ctx.getImageData(0, 0, size, size).data
  const input = new ort.Tensor('float32', rgbaToChw(pixels, size), [1, 3, size, size])
  const results: Detection[][] = []
  for (const { session, labels } of models) {
    const t = performance.now()
    const outputs = await session.run({ [session.inputNames[0]]: input })
    times?.push(performance.now() - t)
    const out = outputs[session.outputNames[0]]
    const data = out.data as Float32Array
    const dims = out.dims
    results.push(
      dims[2] === 6
        ? decodeNms(data, dims[1], lb, labels, minScore)
        : decodeRaw(data, dims[1] - 4, dims[2], lb, labels, minScore),
    )
  }
  if (look) {
    // From the pixels the model just read: each box's colour signature (P8-127) and the
    // frame's sharpness and light (P8-130). Nothing is kept or sent.
    for (const list of results)
      for (const d of list)
        d.app = signature(pixels, size, {
          x1: d.x1 * lb.r + lb.dx,
          y1: d.y1 * lb.r + lb.dy,
          x2: d.x2 * lb.r + lb.dx,
          y2: d.y2 * lb.r + lb.dy,
        })
    look.quality = measureQuality(pixels, size, { x: lb.dx, y: lb.dy, w: lb.nw, h: lb.nh })
  }
  return results
}

async function detect(msg: Extract<WorkerIn, { type: 'detect' }>) {
  if (!sessions.length || !canvas) {
    // Always answer so the caller never waits forever.
    const { width, height } = msg.bitmap
    msg.bitmap.close()
    post({ type: 'result', id: msg.id, detections: [], ms: 0, width, height })
    return
  }
  const t0 = performance.now()
  const { bitmap } = msg
  const width = bitmap.width
  const height = bitmap.height
  try {
    // The equipment model runs when asked, by default on every third frame.
    const runLab = sessions.length > 1 && (msg.lab ?? shouldRunLab(msg.id))
    const times: number[] = []
    const look: { quality?: FrameQuality } = {}
    const [detections, lab] = await infer(
      bitmap,
      { x: 0, y: 0, w: width, h: height },
      sessions.slice(0, runLab ? 2 : 1),
      times,
      look,
    )
    // Scan once: the mirrored frame too (test-time augmentation), boxes mapped back.
    let flipDetections: Detection[] | undefined
    if (msg.flip) {
      const [mirrored] = await infer(
        bitmap,
        { x: 0, y: 0, w: width, h: height },
        sessions.slice(0, 1),
        undefined,
        undefined,
        true,
      )
      flipDetections = mirrored.map((d) => ({ ...d, x1: width - d.x2, x2: width - d.x1 }))
    }
    let tileDetections: Detection[] | undefined
    if (msg.tile != null) {
      const rect = tileRect(msg.tile, width, height)
      const [inTile] = await infer(bitmap, rect, sessions.slice(0, 1))
      tileDetections = fromTile(inTile, rect, { width, height })
    }
    post({
      type: 'result',
      id: msg.id,
      detections,
      labDetections: runLab ? lab : undefined,
      tileDetections,
      ms: performance.now() - t0,
      labMs: runLab ? times[1] : undefined,
      width,
      height,
      at: msg.at,
      quality: look.quality,
      flipDetections,
    })
  } finally {
    bitmap.close()
  }
}

self.onmessage = async (e: MessageEvent<WorkerIn>) => {
  const msg = e.data
  try {
    if (msg.type === 'init') await init(msg)
    else if (msg.type === 'detect') await detect(msg)
  } catch (err) {
    if (msg.type === 'init') {
      post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
    } else {
      // One bad frame must not mark the whole detector as broken.
      post({ type: 'result', id: msg.id, detections: [], ms: 0, width: 0, height: 0, failed: true })
    }
  }
}
