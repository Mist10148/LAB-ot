/**
 * How pouring and moving work, shared by the 2D and the 3D bench (P8-29, BENCH-ART §9).
 * Both benches turn their own pointer, touch or ray input into positions on the tray
 * (millimetres, x across, z towards the viewer, y up) and feed them to the same
 * `PourDrag`; every pour (drag, tilt, tap or button) then reaches the lesson through
 * one `requestPour` call. No React, no three.js.
 */
import { POUR_TILT_DEG, tiltFor } from '@/lib/gestures'
import { itemHeight, type ItemSpec } from './catalog'
import { mouthRadius, rimY } from './profile'
import type { Dir, Knock } from './motion'

/** How a pour was made (for the lesson's event log and the parity test). */
export type PourVia = 'drag' | 'tilt' | 'tap' | 'button'

/**
 * A mouth this close (mm) beyond the rim still pours: a very generous reach, so the bottle
 * only has to be somewhere near the cup (P8-251, P8-259). Cups stand about 110 mm apart,
 * so neighbouring zones overlap; the nearest centre wins, and the stream is steered into
 * that cup's mouth.
 */
export const SNAP_MM = 100
/** The pour zone reaches this far above the rim, mm. */
export const ZONE_HEIGHT_MM = 120

export interface Vec3 {
  x: number
  y: number
  z: number
}

/** A pour target on the tray: where its rim is and how wide its mouth is. */
export interface Target {
  id: string
  /** Centre of the base on the tray, mm. */
  x: number
  z: number
  spec: ItemSpec
}

/** The pour zone above a target's rim (BENCH-ART §9). */
export function pourZone(t: Target) {
  const rim = rimY(t.spec)
  return {
    x: t.x,
    z: t.z,
    radius: mouthRadius(t.spec) + SNAP_MM,
    bottom: rim,
    top: rim + ZONE_HEIGHT_MM,
  }
}

/** Is a spout at `p` inside the target's pour zone? */
export function inPourZone(p: Vec3, t: Target): boolean {
  const z = pourZone(t)
  return Math.hypot(p.x - z.x, p.z - z.z) <= z.radius && p.y >= z.bottom && p.y <= z.top
}

/**
 * The target a spout pours into: inside a pour zone and tilted past the threshold.
 * Overlapping zones go to the nearest centre. Returns the point the stream lands on,
 * snapped to the middle of the mouth.
 */
export function resolvePourTarget(
  spout: Vec3,
  tiltDeg: number,
  targets: readonly Target[],
): { id: string; landing: Vec3 } | null {
  if (tiltDeg < POUR_TILT_DEG) return null
  let best: { t: Target; d: number } | null = null
  for (const t of targets) {
    if (!inPourZone(spout, t)) continue
    const d = Math.hypot(spout.x - t.x, spout.z - t.z)
    if (!best || d < best.d) best = { t, d }
  }
  return best
    ? { id: best.t.id, landing: { x: best.t.x, y: rimY(best.t.spec), z: best.t.z } }
    : null
}

/**
 * Height (mm) of a held item's middle so its lowest corner, leaning `tiltDeg`, sits
 * `CARRY_CLEAR_MM` over a rim at `rimMm`. Hand pours and tap pours both hang it here (B-194).
 */
export function heldMiddleY(spec: ItemSpec, tiltDeg: number, rimMm: number) {
  const a = (tiltDeg * Math.PI) / 180
  const mid = itemHeight(spec) / 2
  const r = Math.max(...spec.outer.map((p) => p[0]))
  return rimMm + CARRY_CLEAR_MM + mid * Math.abs(Math.cos(a)) + r * Math.sin(a)
}

/** The most a held item leans, right over a target's mouth (degrees). */
export const MAX_TILT_DEG = 120

/**
 * How far from a target the held spout starts to lean: chosen so it reaches the pour
 * angle exactly at the edge of the target's pour zone.
 */
export const reachOf = (t: Target) =>
  pourZone(t).radius * (MAX_TILT_DEG / (MAX_TILT_DEG - POUR_TILT_DEG))

/**
 * The target the held spout is leaning towards (the closest, relative to its reach),
 * how far away it is and how much the item leans.
 */
export function leanTowards(spout: { x: number; z: number }, targets: readonly Target[]) {
  let best: { t: Target; d: number; k: number } | null = null
  for (const t of targets) {
    const d = Math.hypot(spout.x - t.x, spout.z - t.z)
    const k = d / reachOf(t)
    if (!best || k < best.k) best = { t, d, k }
  }
  if (!best || best.k >= 1) return { target: null, distance: best?.d ?? Infinity, tilt: 0 }
  return { target: best.t, distance: best.d, tilt: tiltFor(best.d, reachOf(best.t), MAX_TILT_DEG) }
}

// ---------------------------------------------------------------- levels

/** How full a vessel is and whether another pour fits. */
export function fillState(volumeMl: number, capacityMl: number, nextMl = 0) {
  return {
    fraction: capacityMl > 0 ? Math.min(1, volumeMl / capacityMl) : 0,
    full: capacityMl > 0 && volumeMl + Math.max(nextMl, 0.001) > capacityMl + 1e-9,
  }
}

// ---------------------------------------------------------------- collisions

// Circle footprints and the push-apart live in footprints.ts (shared with motion.ts).
export { separate, type Footprint } from './footprints'

// ---------------------------------------------------------------- the pour path

/**
 * The single way a bench pours (BENCH-ART §1): every bench calls this. `false` means the
 * engine refused it (full, tipped, the wrong vessel).
 */
export type RequestPour = (sourceId: string, vesselId: string, via: PourVia) => boolean | void

/** A dragged item hit a standing one fast enough to move it (Job D). */
export type RequestKnock = (itemId: string, kind: Exclude<Knock, 'none'>, dir: Dir) => void

/**
 * How long the stream must stay in one mouth before the engine is asked, ms (P8-197). A
 * stream swept across a cup on its way to another does not pour into it.
 */
export const COMMIT_MS = 350
/** The carried source's lowest point stays this far above the highest rim, mm. */
export const CARRY_CLEAR_MM = 8

/** Where a held item is drawn: its base centre (mm), lean and lean direction. */
export interface HeldPose {
  x: number
  y: number
  z: number
  tilt: number
  dir: { x: number; z: number }
}

/**
 * A held source carried over the tray and tipped by the student (P8-197, BENCH-ART §9).
 * Both benches feed it the point the user steers (the item's mouth, mm on the tray) and
 * the tilt the user asks for; nearness to a cup never tips it:
 * - it is carried high enough that nothing it holds passes through a cup;
 * - past `POUR_TILT_DEG` a stream leaves the mouth. Once the stream has stayed in one
 *   mouth for `COMMIT_MS`, that vessel is poured into once (the engine decides the amount);
 *   a refusal stops the stream into that mouth;
 * - a stream that falls on the tray instead is reported to `onMiss` when it stops, for a
 *   puddle the engine describes (nothing is poured or recorded);
 * - letting go or cancelling never pours: what was poured during the gesture stands.
 * Time comes from the callers (`now`), so tests run without timers.
 */
export class PourDrag {
  source: string | null = null
  /** The steered mouth point, mm. */
  at: { x: number; z: number } = { x: 0, z: 0 }
  /** Degrees from upright, as the user tipped it. */
  tilt = 0
  dir = { x: 1, z: 0 }
  /** The mouth the stream falls into (null: no stream, or it misses every mouth). */
  target: string | null = null
  private committed = new Set<string>()
  private refused = new Set<string>()
  private inMouth = 0
  private missMs = 0
  private missAt = { x: 0, z: 0 }
  private last = 0

  /** Called when the engine was asked mid-gesture, so a bench can redraw. */
  onChange?: () => void
  /** A stream that fell on the tray for `ms` stopped (tilted back, reached a mouth, let go). */
  onMiss?: (sourceId: string, ms: number, at: { x: number; z: number }) => void

  constructor(
    private targets: () => readonly Target[],
    private request: RequestPour,
    /** The held source's catalog item. */
    private specOf: (sourceId: string) => ItemSpec,
    private commitMs = COMMIT_MS,
  ) {}

  get active() {
    return this.source !== null
  }

  /** Liquid leaves the mouth: tipped past the pour angle and not into a mouth that refused. */
  get streaming() {
    return (
      this.source !== null &&
      this.tilt >= POUR_TILT_DEG &&
      !(this.target !== null && this.refused.has(this.target))
    )
  }

  /** Has the engine been asked to pour into this vessel during this gesture? */
  poured(vesselId: string) {
    return this.committed.has(vesselId)
  }

  begin(sourceId: string, at: { x: number; z: number }, now = Date.now()) {
    this.source = sourceId
    this.at = at
    this.tilt = 0
    this.target = null
    this.committed = new Set()
    this.refused = new Set()
    this.inMouth = 0
    this.missMs = 0
    this.last = now
  }

  /** Carry the mouth to a point on the tray. */
  move(at: { x: number; z: number }, now = Date.now()) {
    if (!this.source) return
    this.advance(now)
    this.at = at
    // Aim the lean at the nearest cup while it is still nearly upright; once it pours,
    // keep the way it leans so it never flips over a mouth.
    if (this.tilt < 20) {
      const lean = leanTowards(at, this.targets())
      if (lean.target) {
        const dx = lean.target.x - at.x
        const dz = lean.target.z - at.z
        const len = Math.hypot(dx, dz)
        if (len > 1) this.dir = { x: dx / len, z: dz / len }
      }
    }
    this.aim()
  }

  /** Tip it by `deg` from upright (0 to `MAX_TILT_DEG`), as the user asks. */
  setTilt(deg: number, now = Date.now()) {
    if (!this.source) return
    this.advance(now)
    this.tilt = Math.max(0, Math.min(MAX_TILT_DEG, deg))
    this.aim()
    if (!this.streaming) this.flushMiss()
  }

  /** Let time pass while nothing moves (the stream keeps flowing). */
  tick(now = Date.now()) {
    if (this.source) this.advance(now)
  }

  /** Let go: set it down. Nothing more pours. */
  end() {
    this.flushMiss()
    this.reset()
  }

  /**
   * Drop the drag (a cancelled pointer, a new step, the scene going away). A pour the
   * engine already made during the gesture stands; nothing new is poured (P8-153).
   */
  cancel() {
    this.flushMiss()
    this.reset()
  }

  private reset() {
    this.source = null
    this.tilt = 0
    this.target = null
    this.inMouth = 0
    this.missMs = 0
  }

  /**
   * Is the held mouth over some cup's pour zone (sideways)? Then a pull down tips it at
   * once: the body of the bottle may stand well off to one side (P8-238).
   */
  get mouthOver() {
    return (
      this.source !== null &&
      this.targets().some((t) => Math.hypot(this.at.x - t.x, this.at.z - t.z) <= pourZone(t).radius)
    )
  }

  /** Which mouth the stream falls into now. */
  private aim() {
    const hit =
      this.tilt >= POUR_TILT_DEG
        ? resolvePourTarget(this.spoutPoint(), this.tilt, this.targets())
        : null
    const id = hit?.id ?? null
    if (id !== this.target) this.inMouth = 0
    if (id !== null) this.flushMiss()
    this.target = id
  }

  /** Time since the last call flows into the mouth, or onto the tray. */
  private advance(now: number) {
    const dt = Math.max(0, now - this.last)
    this.last = now
    if (!this.streaming || !this.source) return
    if (this.target === null) {
      this.missMs += dt
      this.missAt = this.lipPoint()
      return
    }
    if (this.committed.has(this.target)) return
    this.inMouth += dt
    if (this.inMouth < this.commitMs) return
    const id = this.target
    this.committed.add(id)
    if (this.request(this.source, id, 'tilt') === false) this.refused.add(id)
    this.onChange?.()
  }

  private flushMiss() {
    if (this.missMs > 0 && this.source) this.onMiss?.(this.source, this.missMs, this.missAt)
    this.missMs = 0
  }

  /**
   * The held item's pose: turned about its middle so the mouth stays on the pointer, and
   * lifted so its lowest point (at this lean) clears the highest rim.
   */
  pose(): HeldPose | null {
    if (!this.source) return null
    const spec = this.specOf(this.source)
    const mid = itemHeight(spec) / 2
    const a = (this.tilt * Math.PI) / 180
    const pivot = this.pivotY(spec, a)
    return {
      x: this.at.x - this.dir.x * Math.sin(a) * mid,
      y: pivot - mid,
      z: this.at.z - this.dir.z * Math.sin(a) * mid,
      tilt: this.tilt,
      dir: this.dir,
    }
  }

  /** Height of the middle: its lowest corner at this lean sits `CARRY_CLEAR_MM` over the rims. */
  private pivotY(spec: ItemSpec, a: number) {
    const rims = this.targets().map((t) => rimY(t.spec))
    return heldMiddleY(spec, (a * 180) / Math.PI, rims.length ? Math.max(...rims) : 0)
  }

  /** Where the stream leaves: the low side of the lip, on the tray (mm). */
  private lipPoint() {
    const lip = this.source ? mouthRadius(this.specOf(this.source)) : 0
    const k = lip * Math.abs(Math.cos((this.tilt * Math.PI) / 180))
    return { x: this.at.x + this.dir.x * k, z: this.at.z + this.dir.z * k }
  }

  /** The mouth, for the pour zone check: on the pointer, at its real height. */
  spoutPoint(): Vec3 {
    if (!this.source) return { ...this.at, y: 0 }
    const spec = this.specOf(this.source)
    const a = (this.tilt * Math.PI) / 180
    return {
      x: this.at.x,
      y: this.pivotY(spec, a) + (itemHeight(spec) / 2) * Math.cos(a),
      z: this.at.z,
    }
  }
}

// ---------------------------------------------------------------- tilting by hand

/** Hold the carried source this still (px) for this long (ms), then pull down to tip it. */
export const HOLD_STILL_MS = 300
export const STILL_PX = 6
/** Degrees of tilt per pixel pulled down (about 130 px from upright to the full 120°). */
export const DEG_PER_PX = 0.9
/** Degrees per wheel notch or arrow-key press while a source is held. */
export const TILT_STEP_DEG = 10

/**
 * Turns one pointer's screen motion into carry or tilt (P8-198), the same in 2D and 3D:
 * the pointer carries the source until its mouth is over a cup (or it has rested for
 * `HOLD_STILL_MS` elsewhere); a downward
 * pull after that tips it (`DEG_PER_PX`), an upward one tips it back. Back at upright, a
 * further move carries again. A sideways move after the rest carries; it never tips.
 */
export class TiltGesture {
  tilting = false
  private x = 0
  private y = 0
  private since = 0

  start(x: number, y: number, now: number) {
    this.tilting = false
    this.x = x
    this.y = y
    this.since = now
  }

  /**
   * Would a pull tip it now (for the coaching cue)? Over a cup's mouth it always would
   * (`armed`); elsewhere only after the rest.
   */
  ready(now: number, armed = false) {
    return this.tilting || armed || now - this.since >= HOLD_STILL_MS
  }

  /** A pointer move: the new tilt while tipping, or null to carry to this point. */
  point(x: number, y: number, now: number, tilt: number, armed = false): number | null {
    const dx = x - this.x
    const dy = y - this.y
    if (!this.tilting) {
      if (Math.hypot(dx, dy) < STILL_PX) return null
      // Only the mouth needs to be over a cup (`armed`); no rest is asked for there.
      const rested = armed || now - this.since >= HOLD_STILL_MS
      if (!rested || dy <= 0 || Math.abs(dx) > dy) {
        this.start(x, y, now)
        return null
      }
      this.tilting = true
    }
    this.x = x
    this.y = y
    const next = Math.max(0, Math.min(MAX_TILT_DEG, tilt + dy * DEG_PER_PX))
    if (next === 0 && dy < 0) {
      // Back upright and still pulling up: carry from here.
      this.start(x, y, now)
      return 0
    }
    return next
  }
}
