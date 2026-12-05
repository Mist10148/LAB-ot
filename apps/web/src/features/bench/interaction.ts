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

export interface Footprint {
  id: string
  x: number
  z: number
  /** Radius of the item's footprint, mm (catalog `footprint`). */
  r: number
}

/**
 * Pushes overlapping items apart and keeps them on the tray (BENCH-ART §9: simple
 * circles, no physics engine). `pinned` (a held item) does not move; the others make
 * room for it. Returns new positions; the input is not changed.
 */
export function separate(
  items: readonly Footprint[],
  tray: { width: number; depth: number },
  pinned?: string,
  gap = 4,
): Footprint[] {
  const out = items.map((i) => ({ ...i }))
  const clampToTray = (i: Footprint) => {
    i.x = Math.max(-tray.width / 2 + i.r, Math.min(tray.width / 2 - i.r, i.x))
    i.z = Math.max(-tray.depth / 2 + i.r, Math.min(tray.depth / 2 - i.r, i.z))
  }
  for (let iter = 0; iter < 24; iter++) {
    let moved = false
    for (let a = 0; a < out.length; a++)
      for (let b = a + 1; b < out.length; b++) {
        const A = out[a]
        const B = out[b]
        let dx = B.x - A.x
        let dz = B.z - A.z
        let d = Math.hypot(dx, dz)
        const min = A.r + B.r + gap
        if (d >= min) continue
        if (d < 1e-6) {
          dx = 1
          dz = 0
          d = 1
        }
        const push = min - d
        const nx = dx / d
        const nz = dz / d
        const aw = A.id === pinned ? 0 : B.id === pinned ? 1 : 0.5
        const bw = 1 - aw
        A.x -= nx * push * aw
        A.z -= nz * push * aw
        B.x += nx * push * bw
        B.z += nz * push * bw
        moved = true
      }
    for (const i of out) if (i.id !== pinned) clampToTray(i)
    if (!moved) break
  }
  return out
}

// ---------------------------------------------------------------- the pour path

/** The single way a bench pours (BENCH-ART §1): every bench calls this. */
export type RequestPour = (sourceId: string, vesselId: string, via: PourVia) => void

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
 *   stayed there for `DWELL_MS`, it pours (once per target);
 * - on release, a spout still leaning towards a target that has not poured yet pours if
 *   it is within the snap distance of the zone (a near miss still counts).
 */
export class PourDrag {
  source: string | null = null
  /** The steered spout point, mm. */
  at: { x: number; z: number } = { x: 0, z: 0 }
  tilt = 0
  dir = { x: 1, z: 0 }
  target: string | null = null
  private poured = new Set<string>()

  private dwell: { target: string; timer: ReturnType<typeof setTimeout> | null } | null = null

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
  }

  move(at: { x: number; z: number }) {
    if (!this.source) return
    this.at = at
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
    if (this.dwellMs <= 0) return this.pourNow(hit.id, 'tilt')
    if (this.dwell?.target === hit.id) return
    this.clearDwell()
    const id = hit.id
    this.dwell = {
      target: id,
      timer: setTimeout(() => {
        // Still tipped over the same mouth: pour.
        if (this.target === id) this.pourNow(id, 'tilt')
        this.dwell = null
        this.onChange?.()
      }, this.dwellMs),
    }
  }

  /** Called after a dwell pour, so a bench can redraw. */
  onChange?: () => void

  end() {
    this.clearDwell()
    const src = this.source
    if (src) {
      const lean = leanTowards(this.at, this.targets())
      const t = lean.target
      if (t && !this.poured.has(t.id) && lean.distance <= pourZone(t).radius + SNAP_MM)
        this.pourNow(t.id, 'drag')
    }
    this.source = null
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
