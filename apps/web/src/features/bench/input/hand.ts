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

/**
 * The numbers the hand logic runs on (P8-281). `LEGACY_TUNING` is P8-178's, tuned on
 * synthetic poses only; `HAND_TUNING` is what the replay traces chose
 * (docs/plans/hand-mode.md, "Task 3"). The replay test runs both, so the before/after
 * table can be rebuilt from any trace.
 */
export interface HandTuning {
  pinchOn: number
  pinchOff: number
  /** Frames past the edge before a pinch starts. */
  pinchFrames: number
  /** Frames the pinch must stay open before a carried bottle is let go. */
  releaseFrames: number
  /** Frames without a hand before a carried bottle is put back. */
  lostFrames: number
  /** A fist also needs the thumb away from the index tip (a pinch curls fingers too). */
  fistNeedsOpenThumb: boolean
  /** One-Euro: minimum cutoff (Hz) and speed coefficient. */
  minCutoff: number
  beta: number
}
export const LEGACY_TUNING: HandTuning = {
  pinchOn: PINCH_ON,
  pinchOff: PINCH_OFF,
  pinchFrames: PINCH_FRAMES,
  releaseFrames: PINCH_FRAMES,
  lostFrames: LOST_FRAMES,
  fistNeedsOpenThumb: false,
  minCutoff: 1.0,
  beta: 0.02,
}
export const HAND_TUNING: HandTuning = {
  pinchOn: 0.28,
  pinchOff: 0.42,
  pinchFrames: 2,
  releaseFrames: 5,
  lostFrames: 10,
  fistNeedsOpenThumb: true,
  // Swept on the synthetic traces: 12% less wobble for 7% more lag than 1.0 / 0.02.
  minCutoff: 0.8,
  beta: 0.1,
}
/** Why a carried bottle was put down, for the coaching line (P8-282). */
export type DropReason = 'lost' | 'opened' | 'fist'
/** Roll back this far under the pour angle before the phase shows "grabbed" again. */
export const TILT_REARM_DEG = 15
/** The wrist's tilt is sent again once it has changed this much, degrees (P8-202). */
export const TILT_SEND_DEG = 2

const dist = (a: Pt, b: Pt, aspect = 1) => Math.hypot((a.x - b.x) * aspect, a.y - b.y)

export function pinchRatio(lm: Landmarks, aspect = 1): number {
  const palm = dist(lm[0], lm[9], aspect)
  return palm > 0 ? dist(lm[4], lm[8], aspect) / palm : Infinity
}

const TIPS = [8, 12, 16, 20]
export function isFist(lm: Landmarks, needsOpenThumb = false, aspect = 1): boolean {
  let curled = 0
  for (const tip of TIPS)
    if (dist(lm[tip], lm[0], aspect) < dist(lm[tip - 2], lm[0], aspect)) curled++
  if (curled < 3) return false
  // A tight pinch curls the index and the others too; in a fist the thumb wraps the
  // fingers instead of touching the index tip.
  return !needsOpenThumb || pinchRatio(lm, aspect) > HAND_TUNING.pinchOff
}

/** The knuckle line's angle in degrees, (-180, 180]. */
export function rollDeg(lm: Landmarks, aspect = 1): number {
  return (Math.atan2(lm[17].y - lm[5].y, (lm[17].x - lm[5].x) * aspect) * 180) / Math.PI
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
  constructor(private tune: HandTuning = LEGACY_TUNING) {}
  update(ratio: number): boolean {
    const flip = this.on ? ratio > this.tune.pinchOff : ratio < this.tune.pinchOn
    this.run = flip ? this.run + 1 : 0
    if (this.run >= (this.on ? this.tune.releaseFrames : this.tune.pinchFrames)) {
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
  private fx: OneEuro
  private fy: OneEuro
  constructor(tune: HandTuning = LEGACY_TUNING) {
    this.fx = new OneEuro(tune.minCutoff, tune.beta, 1)
    this.fy = new OneEuro(tune.minCutoff, tune.beta, 1)
  }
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
  /** How closed the pinch is, 0 (open) to 1 (closed), for the ring on the cursor. */
  pinch: number
  /** Set on the frame a carried bottle was put down, and why. */
  dropped?: DropReason
}

export interface HandSetup {
  /** Video width divided by height, to measure normalized landmarks in image pixels. */
  aspectRatio?: () => number
  /** The source under an image point, if any. */
  pick: (p: Pt) => string | null
  /** Permit an already closed pinch to grab when it moves onto a source. */
  grabWhilePinched?: boolean
  /** An image point on the bench, in bench millimetres. */
  toBench: (p: Pt) => { x: number; z: number }
}

export class HandMachine {
  private phase: HandPhase = 'idle'
  private gate: PinchGate
  private smooth: PointSmoother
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
    pinch: 0,
  }

  constructor(
    private setup: HandSetup,
    private tune: HandTuning = HAND_TUNING,
  ) {
    this.gate = new PinchGate(tune)
    this.smooth = new PointSmoother(tune)
  }

  /** One camera frame: `lm` is null when no hand was found. */
  step(lm: Landmarks | null, tMs: number): { view: HandView; intents: BenchIntent[] } {
    const intents: BenchIntent[] = []
    if (!lm || lm.length < 21) {
      this.lost++
      if (this.lost >= this.tune.lostFrames) {
        const was = this.carried
        if (was) intents.push({ type: 'cancel' })
        this.toIdle()
        // A returning hand may be somewhere else; don't drag the cursor from its old pose.
        this.smooth.reset()
        this.view = {
          phase: 'idle',
          cursor: null,
          over: null,
          tiltDeg: 0,
          coach: 'showHand',
          pinch: 0,
          ...(was ? { dropped: 'lost' as const } : {}),
        }
        return { view: this.view, intents }
      }
      // A drop is reported on its own frame only.
      const { dropped: _done, ...still } = this.view
      this.view = still
      return { view: this.view, intents }
    }
    this.lost = 0
    const mid = { x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 }
    const cursor = this.smooth.filter(mid, tMs)
    const aspect = this.setup.aspectRatio?.() || 1
    const ratio = pinchRatio(lm, aspect)
    const pinched = this.gate.update(ratio)
    const fist = isFist(lm, this.tune.fistNeedsOpenThumb, aspect)
    // 1 at the pinch-on edge or closer, 0 at twice the release edge.
    const span = 2 * this.tune.pinchOff - this.tune.pinchOn
    const strength = Math.min(1, Math.max(0, (2 * this.tune.pinchOff - ratio) / span))
    let dropped: DropReason | undefined
    const roll = rollDeg(lm, aspect)
    const startPinch = pinched && !this.wasPinched
    this.wasPinched = pinched

    let tilt = 0
    if (this.carried) {
      if (fist) {
        intents.push({ type: 'cancel' })
        this.toIdle()
        dropped = 'fist'
      } else if (!pinched) {
        intents.push({ type: 'release' })
        this.toIdle()
        dropped = 'opened'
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
      if ((startPinch || (pinched && this.setup.grabWhilePinched)) && over) {
        intents.push({ type: 'carry', sourceId: over, at: this.setup.toBench(cursor) })
        this.carried = over
        this.neutral = roll
        this.sentTilt = 0
        this.phase = 'grabbed'
      } else {
        this.phase = over ? 'hover' : 'idle'
      }
      this.view = {
        phase: this.phase,
        cursor,
        over,
        tiltDeg: 0,
        coach: null,
        pinch: strength,
        ...(dropped ? { dropped } : {}),
      }
      return { view: this.view, intents }
    }
    this.view = {
      phase: this.phase,
      cursor,
      over: this.carried,
      tiltDeg: tilt,
      coach: null,
      pinch: strength,
    }
    return { view: this.view, intents }
  }

  /** Forget everything (mode switched, camera stopped). Returns a cancel if carrying. */
  reset(): BenchIntent[] {
    const out: BenchIntent[] = this.carried ? [{ type: 'cancel' }] : []
    this.toIdle()
    this.smooth.reset()
    this.lost = 0
    this.view = { phase: 'idle', cursor: null, over: null, tiltDeg: 0, coach: 'showHand', pinch: 0 }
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
