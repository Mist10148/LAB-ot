/**
 * How pouring and moving work, shared by the 2D and the 3D bench (P8-29, BENCH-ART §9).
 * Both benches turn their own pointer, touch or ray input into positions on the tray
 * (millimetres, x across, z towards the viewer, y up) and feed them to the same
 * `PourDrag`; every pour (drag, tilt, tap or button) then reaches the lesson through
 * one `requestPour` call. No React, no three.js.
 */
import { POUR_TILT_DEG, tiltFor } from '@/lib/gestures'
import type { ItemSpec } from './catalog'
import { mouthRadius, rimY } from './profile'
import type { Footprint } from './footprints'
import { knocksAt, SpeedTracker, type Dir, type Knock } from './motion'

/** How a pour was made (for the lesson's event log and the parity test). */
export type PourVia = 'drag' | 'tilt' | 'tap' | 'button'

/** A near miss closer than this (mm) beyond the rim still pours: a gentle snap. */
export const SNAP_MM = 8
/**
 * How long a tipped spout must stay over the same mouth before it pours, ms. Real
 * pouring takes a moment, and it stops a source dragged past cup A to cup B from
 * pouring into A on the way.
 */
export const DWELL_MS = 250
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

/** The most a held item leans, right over a target's mouth (degrees). */
export const MAX_TILT_DEG = 110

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

/** The single way a bench pours (BENCH-ART §1): every bench calls this. */
export type RequestPour = (sourceId: string, vesselId: string, via: PourVia) => void

/** A dragged item hit a standing one fast enough to move it (Job D). */
export type RequestKnock = (itemId: string, kind: Exclude<Knock, 'none'>, dir: Dir) => void

/** What a drag needs to knock things over: who stands where, and the held item's size. */
export interface KnockSetup {
  /** Standing items that can be knocked (not the held one, not tipped ones). */
  standing: () => readonly Footprint[]
  /** Footprint radius of a held source, mm. */
  radius: (sourceId: string) => number
  onKnock: RequestKnock
}

/** Where a held item is drawn: its base centre (mm), lean and lean direction. */
export interface HeldPose {
  x: number
  y: number
  z: number
  tilt: number
  dir: { x: number; z: number }
}

/**
 * A held source being dragged over the tray. Both benches feed it the point the user
 * steers (the item's spout, mm on the tray); it decides the lean, the target and when
 * the pour happens:
 * - the item leans towards the nearest target as its spout comes near, and reaches the
 *   pour angle just as the spout enters that target's pour zone; once the spout has
 *   stayed there for `DWELL_MS`, it stages that target once;
 * - on release, a spout still leaning towards a target that has not poured yet pours if
 *   it is within the snap distance of the zone (a near miss still counts). Staged
 *   targets are submitted only on release, so a cancelled gesture has no pour.
 */
export class PourDrag {
  source: string | null = null
  /** The steered spout point, mm. */
  at: { x: number; z: number } = { x: 0, z: 0 }
  tilt = 0
  dir = { x: 1, z: 0 }
  target: string | null = null
  private poured = new Set<string>()
  private pending: string[] = []

  private dwell: { target: string; timer: ReturnType<typeof setTimeout> | null } | null = null
  private speed = new SpeedTracker()
  private lastKnock = new Map<string, number>()
  /** Set by a bench to let fast drags wobble and tip standing items (Job D). */
  knocks?: KnockSetup

  constructor(
    private targets: () => readonly Target[],
    private request: RequestPour,
    /** Height of a source item's spout above its base when upright, mm. */
    private itemHeight: (sourceId: string) => number,
    /** How long the spout must stay over a mouth before it pours (0: at once). */
    private dwellMs = DWELL_MS,
  ) {}

  private clearDwell() {
    if (this.dwell?.timer) clearTimeout(this.dwell.timer)
    this.dwell = null
  }

  private pourNow(id: string, via: 'tilt' | 'drag') {
    if (!this.source || this.poured.has(id)) return
    this.poured.add(id)
    this.request(this.source, id, via)
  }

  get active() {
    return this.source !== null
  }

  begin(sourceId: string, at: { x: number; z: number }) {
    this.source = sourceId
    this.at = at
    this.tilt = 0
    this.target = null
    this.poured = new Set()
    this.pending = []
    this.pendingKnock = null
    this.speed.reset()
  }

  /** `now` (ms) is for tests; benches use the clock. */
  move(at: { x: number; z: number }, now = Date.now()) {
    if (!this.source) return
    this.at = at
    this.knock(now)
    const lean = leanTowards(at, this.targets())
    if (lean.target) {
      const dx = lean.target.x - at.x
      const dz = lean.target.z - at.z
      const len = Math.hypot(dx, dz)
      // Lean away from the hand towards the target; right over it keep the last way.
      if (len > 1) this.dir = { x: dx / len, z: dz / len }
    }
    this.tilt = lean.tilt
    const hit = resolvePourTarget(this.spoutPoint(), this.tilt, this.targets())
    this.target = hit?.id ?? null
    if (!hit || this.poured.has(hit.id)) {
      if (this.dwell && this.dwell.target !== hit?.id) this.clearDwell()
      return
    }
    if (this.dwellMs <= 0) {
      this.poured.add(hit.id)
      this.pending.push(hit.id)
      return
    }
    if (this.dwell?.target === hit.id) return
    this.clearDwell()
    const id = hit.id
    this.dwell = {
      target: id,
      timer: setTimeout(() => {
        // Still tipped over the same mouth: pour.
        if (this.target === id && !this.poured.has(id)) {
          this.poured.add(id)
          this.pending.push(id)
        }
        this.dwell = null
        this.onChange?.()
      }, this.dwellMs),
    }
  }

  /** A fast pass over a standing item wobbles or tips it (motion.ts decides which). */
  private knock(now: number) {
    const k = this.knocks
    if (!k || !this.source) return
    this.speed.add(this.at.x, this.at.z, now)
    const held = { x: this.at.x, z: this.at.z, r: k.radius(this.source) }
    // A fast hit on the cup the spout is over waits: if the drag goes on past it, it was a
    // knock; if it stops there to pour (or ends), it was a pour, and nothing tips (B-172).
    const lean = leanTowards(this.at, this.targets())
    const aimed =
      lean.target && lean.distance <= pourZone(lean.target).radius + SNAP_MM ? lean.target.id : null
    const wait = this.pendingKnock
    if (wait && wait.id !== aimed) {
      this.pendingKnock = null
      k.onKnock(wait.id, wait.kind, wait.dir)
    }
    const standing = k.standing().filter((s) => s.id !== this.source)
    for (const hit of knocksAt(held, this.speed.velocity(), standing, now, this.lastKnock)) {
      if (hit.id === aimed) this.pendingKnock = hit
      else k.onKnock(hit.id, hit.kind, hit.dir)
    }
  }

  /** A hit on the aimed cup, held back until the drag shows it was not a pour (B-172). */
  private pendingKnock: { id: string; kind: Exclude<Knock, 'none'>; dir: Dir } | null = null

  /** Called after a dwell, so a bench can redraw. */
  onChange?: () => void

  end() {
    this.clearDwell()
    this.pendingKnock = null
    const src = this.source
    if (src) {
      for (const id of this.pending) this.request(src, id, 'tilt')
      const lean = leanTowards(this.at, this.targets())
      const t = lean.target
      if (t && !this.poured.has(t.id) && lean.distance <= pourZone(t).radius + SNAP_MM)
        this.pourNow(t.id, 'drag')
    }
    this.source = null
    this.pending = []
    this.tilt = 0
    this.target = null
  }

  /**
   * Drop the drag without pouring: the step changed or the scene went away mid-drag
   * (B-142). A pending dwell pour is cancelled too.
   */
  cancel() {
    this.clearDwell()
    this.pendingKnock = null
    this.source = null
    this.pending = []
    this.tilt = 0
    this.target = null
  }

  /** The held item's pose: tipped about its middle so the spout stays on the pointer. */
  pose(): HeldPose | null {
    if (!this.source) return null
    const h = this.itemHeight(this.source)
    const mid = h / 2
    const a = (this.tilt * Math.PI) / 180
    const rims = this.targets().map((t) => rimY(t.spec))
    const clear = (rims.length ? Math.max(...rims) : 0) + 25
    // Lift the item so its spout, at this lean, is 25 mm above the highest rim.
    const spoutAbovePivot = Math.cos(a) * mid
    const y = Math.max(15, clear - mid - spoutAbovePivot)
    return {
      x: this.at.x - this.dir.x * Math.sin(a) * mid,
      y,
      z: this.at.z - this.dir.z * Math.sin(a) * mid,
      tilt: this.tilt,
      dir: this.dir,
    }
  }

  /** The spout, for the pour zone check: on the pointer, just above the rims. */
  private spoutPoint(): Vec3 {
    const rims = this.targets().map((t) => rimY(t.spec))
    return { x: this.at.x, y: (rims.length ? Math.max(...rims) : 0) + 10, z: this.at.z }
  }
}
