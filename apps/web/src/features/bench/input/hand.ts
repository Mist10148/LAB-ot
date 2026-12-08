/**
 * Hand mode logic (P8-178), all pure: what one hand in front of the camera means for the
 * bench. The runtime (`useHandTracker`) feeds it MediaPipe's 21 hand landmarks per frame,
 * in image coordinates 0–1; nothing here sees the picture, and nothing is stored.
 *
 * - Pinch: thumb tip (4) to index tip (8), over wrist (0) to middle knuckle (9), so it does
 *   not depend on how far the hand is from the camera. On below 0.25, off above 0.35, and
 *   only after 2 frames in a row, so a jittery frame does not drop the bottle.
 * - Fist: at least 3 finger tips nearer the wrist than their middle joints. Puts the
 *   bottle back without pouring.
 * - Wrist roll: the angle of the knuckle line (5 to 17), counted from where it was at the
 *   grab, so any comfortable starting angle is upright.
 *
 * State: idle → hover (the pinch point is over a source) → grabbed (pinched over it) →
 * tilting (rolled past `POUR_TILT_DEG`) → idle (let go, fist, or hand lost). While carried,
 * the wrist's roll is sent as the source's tilt whenever it changes (P8-202). Each step
 * returns the bench intents to dispatch; the bench decides what they do (intents.ts).
 */
import { OneEuro } from '@/features/markers/pose'
import { MAX_TILT_DEG } from '../interaction'
import { POUR_TILT_DEG, type BenchIntent } from './intents'

export interface Pt {
  x: number
  y: number
  z?: number
}
/** MediaPipe hand landmarks: 21 points, image coordinates 0–1. */
export type Landmarks = readonly Pt[]

export const PINCH_ON = 0.25
export const PINCH_OFF = 0.35
export const PINCH_FRAMES = 2
/** Frames without a hand before a carried bottle is put back (about 0.2 s at 30 fps). */
export const LOST_FRAMES = 6
/** Roll back this far under the pour angle before the phase shows "grabbed" again. */
export const TILT_REARM_DEG = 15
/** The wrist's tilt is sent again once it has changed this much, degrees (P8-202). */
export const TILT_SEND_DEG = 2

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

export function pinchRatio(lm: Landmarks): number {
  const palm = dist(lm[0], lm[9])
  return palm > 0 ? dist(lm[4], lm[8]) / palm : Infinity
}

const TIPS = [8, 12, 16, 20]
export function isFist(lm: Landmarks): boolean {
  let curled = 0
  for (const tip of TIPS) if (dist(lm[tip], lm[0]) < dist(lm[tip - 2], lm[0])) curled++
  return curled >= 3
}

/** The knuckle line's angle in degrees, (-180, 180]. */
export function rollDeg(lm: Landmarks): number {
  return (Math.atan2(lm[17].y - lm[5].y, lm[17].x - lm[5].x) * 180) / Math.PI
}

/** a − b, wrapped to (-180, 180]. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % 360
  if (d > 180) d -= 360
  if (d <= -180) d += 360
  return d
}

/** Pinch with hysteresis: it changes only after `PINCH_FRAMES` frames past the far edge. */
export class PinchGate {
  on = false
  private run = 0
  update(ratio: number): boolean {
    const flip = this.on ? ratio > PINCH_OFF : ratio < PINCH_ON
    this.run = flip ? this.run + 1 : 0
    if (this.run >= PINCH_FRAMES) {
      this.on = !this.on
      this.run = 0
    }
    return this.on
  }
  reset() {
    this.on = false
    this.run = 0
  }
}

/** One-Euro smoothing of the pinch point (mincutoff 1.0, beta 0.02, dcutoff 1). */
export class PointSmoother {
  private fx = new OneEuro(1.0, 0.02, 1)
  private fy = new OneEuro(1.0, 0.02, 1)
  filter(p: Pt, tMs: number): Pt {
    return { x: this.fx.filter(p.x, tMs), y: this.fy.filter(p.y, tMs) }
  }
  reset() {
    this.fx.reset()
    this.fy.reset()
  }
}

export type HandPhase = 'idle' | 'hover' | 'grabbed' | 'tilting'

export interface HandView {
  phase: HandPhase
  /** The smoothed pinch point, image coordinates 0–1 (null: no hand). */
  cursor: Pt | null
  /** The source under the cursor, or the one carried. */
  over: string | null
  /** Roll since the grab, degrees (0 when not carrying). */
  tiltDeg: number
  /** What to tell the person ("Show one hand"…), as an i18n key suffix. */
  coach: 'showHand' | null
}

export interface HandSetup {
  /** The source under an image point, if any. */
  pick: (p: Pt) => string | null
  /** An image point on the bench, in bench millimetres. */
  toBench: (p: Pt) => { x: number; z: number }
}

export class HandMachine {
  private phase: HandPhase = 'idle'
  private gate = new PinchGate()
  private smooth = new PointSmoother()
  private lost = 0
  private wasPinched = false
  private neutral = 0
  private sentTilt = 0
  private carried: string | null = null
  private view: HandView = {
    phase: 'idle',
    cursor: null,
    over: null,
    tiltDeg: 0,
    coach: 'showHand',
  }

  constructor(private setup: HandSetup) {}

  /** One camera frame: `lm` is null when no hand was found. */
  step(lm: Landmarks | null, tMs: number): { view: HandView; intents: BenchIntent[] } {
    const intents: BenchIntent[] = []
    if (!lm || lm.length < 21) {
      this.lost++
      if (this.lost >= LOST_FRAMES) {
        if (this.carried) intents.push({ type: 'cancel' })
        this.toIdle()
        this.view = { phase: 'idle', cursor: null, over: null, tiltDeg: 0, coach: 'showHand' }
      }
      return { view: this.view, intents }
    }
    this.lost = 0
    const mid = { x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 }
    const cursor = this.smooth.filter(mid, tMs)
    const pinched = this.gate.update(pinchRatio(lm))
    const fist = isFist(lm)
    const roll = rollDeg(lm)
    const startPinch = pinched && !this.wasPinched
    this.wasPinched = pinched

    let tilt = 0
    if (this.carried) {
      if (fist) {
        intents.push({ type: 'cancel' })
        this.toIdle()
      } else if (!pinched) {
        intents.push({ type: 'release' })
        this.toIdle()
      } else {
        intents.push({ type: 'move', at: this.setup.toBench(cursor), now: tMs })
        tilt = Math.abs(angleDiff(roll, this.neutral))
        // The wrist tips the source as a pulled finger does (P8-202): send its tilt as it
        // changes; the bench pours while it stays past the pour angle over a mouth.
        if (Math.abs(tilt - this.sentTilt) >= TILT_SEND_DEG) {
          intents.push({ type: 'tilt', deg: Math.min(MAX_TILT_DEG, tilt) })
          this.sentTilt = tilt
        }
        if (this.phase === 'grabbed' && tilt >= POUR_TILT_DEG) this.phase = 'tilting'
        else if (this.phase === 'tilting' && tilt < POUR_TILT_DEG - TILT_REARM_DEG)
          this.phase = 'grabbed'
      }
    }
    if (!this.carried) {
      const over = fist ? null : this.setup.pick(cursor)
      if (startPinch && over) {
        intents.push({ type: 'carry', sourceId: over, at: this.setup.toBench(cursor) })
        this.carried = over
        this.neutral = roll
        this.sentTilt = 0
        this.phase = 'grabbed'
      } else {
        this.phase = over ? 'hover' : 'idle'
      }
      this.view = { phase: this.phase, cursor, over, tiltDeg: 0, coach: null }
      return { view: this.view, intents }
    }
    this.view = { phase: this.phase, cursor, over: this.carried, tiltDeg: tilt, coach: null }
    return { view: this.view, intents }
  }

  /** Forget everything (mode switched, camera stopped). Returns a cancel if carrying. */
  reset(): BenchIntent[] {
    const out: BenchIntent[] = this.carried ? [{ type: 'cancel' }] : []
    this.toIdle()
    this.smooth.reset()
    this.lost = 0
    this.view = { phase: 'idle', cursor: null, over: null, tiltDeg: 0, coach: 'showHand' }
    return out
  }

  private toIdle() {
    this.phase = 'idle'
    this.carried = null
    this.gate.reset()
    this.wasPinched = false
  }
}

// ---------------------------------------------------------------- runtime helpers

/**
 * Where a hand point lands on the stage, 0–1 each way. The front camera's picture is
 * mirrored (a hand moving to its owner's right moves left in the picture), and the middle
 * 70% of the picture covers the whole stage, so no one has to reach the camera's edge.
 */
export function imageToStage(p: Pt, mirror = true, margin = 0.15): Pt {
  const span = 1 - 2 * margin
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  const x = (p.x - margin) / span
  return { x: clamp(mirror ? 1 - x : x), y: clamp((p.y - margin) / span) }
}

/** One processed camera frame: when it started (ms) and how long the model took (ms). */
export interface FrameSample {
  t: number
  ms: number
}

export const WATCH_WINDOW_MS = 3000
export const MIN_FPS = 12
export const MAX_FRAME_MS = 80

/**
 * The fps watchdog: after a full `WATCH_WINDOW_MS` of frames, too slow is under
 * `MIN_FPS` or an average model time over `MAX_FRAME_MS`. Then the GPU model is swapped
 * for the CPU one, and if that is slow too Hand mode hands over to Touch & mouse.
 */
export function judgeSpeed(samples: readonly FrameSample[], now: number): 'wait' | 'ok' | 'slow' {
  const first = samples[0]
  if (!first || now - first.t < WATCH_WINDOW_MS) return 'wait'
  const recent = samples.filter((s) => now - s.t <= WATCH_WINDOW_MS)
  const fps = (recent.length * 1000) / WATCH_WINDOW_MS
  const avg = recent.reduce((a, s) => a + s.ms, 0) / Math.max(1, recent.length)
  return fps < MIN_FPS || avg > MAX_FRAME_MS ? 'slow' : 'ok'
}
