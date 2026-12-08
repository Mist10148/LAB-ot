import type { Detection } from './decode'
import type { WorkerIn, WorkerOut } from './detector.worker'

/**
 * Recorded detections for e2e tests (P8-211). The test puts one recorded frame on
 * `window.__sinagDetections` (boxes in frame pixels, as the worker would return them) and
 * this stand-in answers every frame with it, so the kit check, "What's in it?" and the
 * hand-tick rows can be tested without depending on the model's guesses.
 *
 * Only builds with `VITE_E2E_DETECTIONS=true` reference this file (see `useDetector`), and
 * only when a test has set the frame; production builds drop it (`check:flags`).
 */
export interface RecordedFrame {
  width: number
  height: number
  /** Household (COCO) model boxes. */
  detections: Detection[]
  /** Equipment model boxes, if any. */
  lab?: Detection[]
}

declare global {
  interface Window {
    __sinagDetections?: RecordedFrame
  }
}

export function recordedFrame(): RecordedFrame | undefined {
  return typeof window === 'undefined' ? undefined : window.__sinagDetections
}

/** A `Worker` look-alike that answers `init` and `detect` the way `detector.worker.ts` does. */
export class FixtureWorker {
  onmessage: ((e: MessageEvent<WorkerOut>) => void) | null = null
  private closed = false

  postMessage(msg: WorkerIn) {
    if (msg.type === 'detect') msg.bitmap.close()
    // Answer on a later task, as a real worker would.
    setTimeout(() => {
      if (this.closed) return
      const out = this.answer(msg)
      if (out) this.onmessage?.(new MessageEvent('message', { data: out }))
    }, 15)
  }

  terminate() {
    this.closed = true
  }

  private answer(msg: WorkerIn): WorkerOut | null {
    if (msg.type === 'init') return { type: 'ready', backend: 'fixture' }
    const frame = recordedFrame()
    if (!frame)
      return {
        type: 'result',
        id: msg.id,
        detections: [],
        ms: 10,
        width: 0,
        height: 0,
        failed: true,
      }
    return {
      type: 'result',
      id: msg.id,
      detections: frame.detections.map((d) => ({ ...d })),
      labDetections: msg.lab ? (frame.lab ?? []).map((d) => ({ ...d })) : undefined,
      ms: 10,
      width: frame.width,
      height: frame.height,
      at: msg.at,
    }
  }
}
