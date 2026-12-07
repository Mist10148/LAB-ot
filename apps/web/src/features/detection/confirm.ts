/**
 * Multi-frame confirmation: a class counts as present only if it appears in at least
 * `need` of the last `window` processed frames. Counts use the median across the window.
 * Spec: docs/COMPUTER-VISION.md §4.1–4.2
 *
 * Kept as the evaluation baseline (scripts/eval-scan.ts); the app counts tracked items
 * (tracker.ts) since P8-90.
 */
import type { Detection } from './decode.ts'

export interface ConfirmOptions {
  window: number
  need: number
  minScore: number
}

export const DEFAULT_CONFIRM: ConfirmOptions = { window: 5, need: 3, minScore: 0.5 }

export class FrameConfirmer {
  private frames: Map<string, number>[] = []
  private readonly opts: ConfirmOptions

  constructor(opts: Partial<ConfirmOptions> = {}) {
    this.opts = { ...DEFAULT_CONFIRM, ...opts }
  }

  /** Add one frame of detections. */
  push(dets: readonly Detection[]): void {
    const counts = new Map<string, number>()
    for (const d of dets) {
      if (d.score < this.opts.minScore) continue
      counts.set(d.label, (counts.get(d.label) ?? 0) + 1)
    }
    this.frames.push(counts)
    if (this.frames.length > this.opts.window) this.frames.shift()
  }

  reset(): void {
    this.frames = []
  }

  /** Confirmed classes with their median count over the window. */
  confirmed(): Map<string, number> {
    const labels = new Set<string>()
    for (const f of this.frames) for (const k of f.keys()) labels.add(k)
    const out = new Map<string, number>()
    for (const label of labels) {
      const seen = this.frames.filter((f) => f.has(label)).length
      if (seen < this.opts.need) continue
      const counts = this.frames.map((f) => f.get(label) ?? 0)
      out.set(label, median(counts.filter((c) => c > 0)))
    }
    return out
  }
}

export function median(values: number[]): number {
  if (!values.length) return 0
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2)
}
