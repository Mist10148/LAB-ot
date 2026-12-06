/**
 * Turns a vessel's real orientation, step by step, into bench events (P8-51), the same
 * way for both engines (plan §5):
 * - `tipped` once it has stayed past its tipping angle θc for 0.2 s, or passed 75°;
 * - `wobble` when a hit rocked it more than 1° and it settled upright again;
 * - `landed` when a tipped vessel comes to rest.
 * The direction is where its up axis leans. Pure, so tests can feed it angles.
 */
import type { Dir } from '../motion'
import { LYING_DEG, TIP_HOLD_S, UPRIGHT_DEG, WOBBLE_DEG } from './model'
import type { PhysicsEvent } from './types'

interface Watch {
  /** Seconds spent past θc in a row. */
  over: number
  /** Largest lean since the last disturbance, and its direction. */
  peak: number
  peakDir: Dir
  disturbed: boolean
  tipped: boolean
  landed: boolean
}

export class TipWatcher {
  private w = new Map<string, Watch>()

  private get(id: string): Watch {
    let s = this.w.get(id)
    if (!s) {
      s = {
        over: 0,
        peak: 0,
        peakDir: { x: 1, z: 0 },
        disturbed: false,
        tipped: false,
        landed: true,
      }
      this.w.set(id, s)
    }
    return s
  }

  /** The rules engine already has it tipped (a saved session or a switch of backend). */
  markTipped(id: string, tipped: boolean) {
    const s = this.get(id)
    s.tipped = tipped
    s.landed = true
    s.disturbed = false
    s.over = 0
    s.peak = 0
  }

  forget(id: string) {
    this.w.delete(id)
  }

  /**
   * One step for one vessel: its lean (degrees), lean direction, tipping angle, whether
   * it is at rest, and the step length (s). Returns at most one event.
   */
  update(
    id: string,
    tilt: number,
    dir: Dir,
    critical: number,
    resting: boolean,
    dt: number,
  ): PhysicsEvent | null {
    const s = this.get(id)
    if (s.tipped) {
      if (!s.landed && resting) {
        s.landed = true
        return { type: 'landed', id }
      }
      return null
    }
    if (tilt > WOBBLE_DEG) s.disturbed = true
    if (tilt > s.peak) {
      s.peak = tilt
      s.peakDir = dir
    }
    s.over = tilt > critical ? s.over + dt : 0
    if (tilt >= LYING_DEG || s.over >= TIP_HOLD_S) {
      s.tipped = true
      s.landed = false
      s.disturbed = false
      return { type: 'tipped', id, dir }
    }
    if (s.disturbed && resting && tilt < UPRIGHT_DEG) {
      s.disturbed = false
      const d = s.peakDir
      s.peak = 0
      return { type: 'wobble', id, dir: d }
    }
    return null
  }
}
