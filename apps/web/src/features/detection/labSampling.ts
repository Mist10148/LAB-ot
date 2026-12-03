import { FrameConfirmer } from './confirm'
import type { Detection } from './decode'

export const LAB_INTERVAL = 3
export function shouldRunLab(frameId: number): boolean {
  return frameId % LAB_INTERVAL === 1
}

/** Skipped frames are not observations; stale boxes must not survive indefinitely. */
export class LabHistory {
  private readonly confirmer = new FrameConfirmer()
  private frame: Detection[] = []
  private timestamp = 0

  update(sample: Detection[] | undefined, now: number, maxAge: number): void {
    if (sample !== undefined) {
      this.frame = sample
      this.timestamp = now
      this.confirmer.push(sample)
    } else if (this.timestamp && now - this.timestamp >= maxAge) {
      this.reset()
    }
  }

  current(): Detection[] {
    return this.frame
  }
  confirmed(): Map<string, number> {
    return this.confirmer.confirmed()
  }
  fresh(now: number, maxAge: number): boolean {
    return this.timestamp > 0 && now - this.timestamp < maxAge
  }
  reset(): void {
    this.frame = []
    this.timestamp = 0
    this.confirmer.reset()
  }
}
