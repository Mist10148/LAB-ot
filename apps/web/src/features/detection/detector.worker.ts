/// <reference lib="webworker" />
/**
 * Detector Web Worker: runs the YOLO ONNX model with onnxruntime-web
 * (WebGPU first, WASM fallback) so the UI thread never blocks. Spec: docs/COMPUTER-VISION.md §4
 */
import * as ort from 'onnxruntime-web/webgpu'
import { backendLabel } from './backend'
import { decodeNms, decodeRaw, letterbox, rgbaToChw, type Detection } from './decode'
import { shouldRunLab } from './labSampling'

export type WorkerIn =
  | {
      type: 'init'
      models: { modelUrl: string; labels: string[]; size: number }[]
      wasmPaths: string
      minScore?: number
    }
  | { type: 'detect'; id: number; bitmap: ImageBitmap }

export type WorkerOut =
  | { type: 'ready'; backend: string }
  | { type: 'error'; message: string }
  | {
      type: 'result'
      id: number
      detections: Detection[]
      /** Present only when the equipment model actually ran on this frame. */
      labDetections?: Detection[]
      ms: number
      width: number
      height: number
      failed?: boolean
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
  const lb = letterbox(bitmap.width, bitmap.height, size)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = 'rgb(114,114,114)'
  ctx.fillRect(0, 0, size, size)
  ctx.drawImage(bitmap, lb.dx, lb.dy, lb.nw, lb.nh)
  const width = bitmap.width
  const height = bitmap.height
  bitmap.close()
  const pixels = ctx.getImageData(0, 0, size, size).data
  const input = new ort.Tensor('float32', rgbaToChw(pixels, size), [1, 3, size, size])
  const results: Detection[][] = []
  // Run the equipment model on every third frame, starting with the first.
  const runLab = sessions.length > 1 && shouldRunLab(msg.id)
  for (const { session, labels } of sessions.slice(0, runLab ? 2 : 1)) {
    const outputs = await session.run({ [session.inputNames[0]]: input })
    const out = outputs[session.outputNames[0]]
    const data = out.data as Float32Array
    const dims = out.dims
    results.push(
      dims[2] === 6
        ? decodeNms(data, dims[1], lb, labels, minScore)
        : decodeRaw(data, dims[1] - 4, dims[2], lb, labels, minScore),
    )
  }
  post({
    type: 'result',
    id: msg.id,
    detections: results[0],
    labDetections: runLab ? results[1] : undefined,
    ms: performance.now() - t0,
    width,
    height,
  })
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
