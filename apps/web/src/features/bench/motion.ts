/**
 * Wobbles and tipping (Job D): the **simple** physics backend, shown to students as
 * **Quirky** physics (P8-50). It needs no engine: a standing item hit by a dragged one
 * *wobbles* (a damped sway), a harder hit *tips it over* (an eased fall onto its side),
 * and an item let go off the tray *drops back* onto it. Knocks come from the drag's speed
 * (≥ 500 mm/s wobbles, ≥ 1500 mm/s tips).
 *
 * Capable devices can run **Realistic** physics instead: a real rigid-body engine (Rapier
 * in 3D, planck.js in 2D, `physics/`), loaded lazily in its own chunk. A rigid-body engine
 * costs about 1.7 MB (3D) or 45 KB (2D) to download, so this module stays the light
 * backend: on Low-poly, on devices that are too slow, with reduced motion on Auto, with
 * `VITE_FEATURE_PHYSICS` off, and whenever a student picks Quirky. Its behaviour is
 * unchanged (`motion.test.ts`). Spec: docs/plans/bench-physics.md
 *
 * Nothing here decides a volume: a tipped vessel's spill comes from the rules engine
 * (`tip` in features/rules/reactions.ts); this module only says when an item was
 * knocked, which way, and how to draw it at a moment in time.
 *
 * Pure: no React or three.js. Millimetres on the tray, milliseconds, degrees.
 */
import { CATALOG, itemHeight, type ItemId, type ItemSpec } from './catalog.ts'
import { separate, type Footprint } from './footprints.ts'
import { shellOf } from './physics/model.ts'
import { leanLift } from './restPose.ts'
import { keptWhenTipped } from './tilt.ts'

/** Below this hit speed nothing happens (mm/s on the tray). */
export const WOBBLE_MM_S = 500
/** At or above this hit speed the item tips over instead of wobbling. */
export const TIP_MM_S = 1500
/** An item just knocked ignores further hits for this long. */
export const KNOCK_COOLDOWN_MS = 700
/** How long a wobble sways, and how far at most. */
export const WOBBLE_MS = 900
export const WOBBLE_MAX_DEG = 9
/** How long the fall onto its side takes. */
export const FALL_MS = 450
/** A tipped item lies at this angle (on its side). */
export const TIPPED_DEG = 90
/** Dropping back onto the tray after a release off its edge. */
export const DROP_MS = 380

export type Knock = 'none' | 'wobble' | 'tip'
export interface Dir {
  x: number
  z: number
}

/** What a hit at this speed does. */
export function knockKind(speedMmS: number): Knock {
  if (!(speedMmS >= WOBBLE_MM_S)) return 'none'
  return speedMmS >= TIP_MM_S ? 'tip' : 'wobble'
}

/** A unit direction, or `fallback` when the vector is too short to have one. */
export function unit(v: Dir, fallback: Dir = { x: 1, z: 0 }): Dir {
  const len = Math.hypot(v.x, v.z)
  return len > 1e-6 ? { x: v.x / len, z: v.z / len } : fallback
}

/**
 * Speed and heading of a dragged item from its recent positions. Keeps about the last
 * `windowMs` of samples, so a pause resets the speed and a flick shows up at once.
 */
export class SpeedTracker {
  private samples: { x: number; z: number; t: number }[] = []
  constructor(private windowMs = 90) {}

  reset() {
    this.samples = []
  }

  add(x: number, z: number, t: number) {
    this.samples.push({ x, z, t })
    while (this.samples.length > 2 && t - this.samples[0].t > this.windowMs) this.samples.shift()
  }

  /** mm/s and unit heading; zero speed without two samples at different times. */
  velocity(): { speed: number; dir: Dir } {
    const a = this.samples[0]
    const b = this.samples[this.samples.length - 1]
    if (!a || !b || b.t <= a.t) return { speed: 0, dir: { x: 1, z: 0 } }
    const dx = b.x - a.x
    const dz = b.z - a.z
    return { speed: (Math.hypot(dx, dz) / (b.t - a.t)) * 1000, dir: unit({ x: dx, z: dz }) }
  }
}

/** Standing items the held item's footprint touches. */
export function contacts(
  held: { x: number; z: number; r: number },
  standing: readonly Footprint[],
): string[] {
  return standing
    .filter((s) => Math.hypot(s.x - held.x, s.z - held.z) < s.r + held.r)
    .map((s) => s.id)
}

/**
 * Decides what a drag sample does to the standing items it touches. `last` holds when
 * each item was last knocked (for the cool-down) and is updated.
 */
export function knocksAt(
  held: { x: number; z: number; r: number },
  velocity: { speed: number; dir: Dir },
  standing: readonly Footprint[],
  now: number,
  last: Map<string, number>,
): { id: string; kind: Exclude<Knock, 'none'>; dir: Dir }[] {
  const kind = knockKind(velocity.speed)
  if (kind === 'none') return []
  const out: { id: string; kind: Exclude<Knock, 'none'>; dir: Dir }[] = []
  for (const id of contacts(held, standing)) {
    const at = last.get(id)
    if (at !== undefined && now - at < KNOCK_COOLDOWN_MS) continue
    last.set(id, now)
    out.push({ id, kind, dir: velocity.dir })
  }
  return out
}

// ---------------------------------------------------------------- spills

/**
 * mL a vessel of this item keeps when it tips over with `volumeMl` in it (§11 of the
 * physics plan): it comes to rest on the edge of its outline's convex hull under its
 * centre of mass, and keeps what lies below its rim's lowest point there. A cup (its wide
 * mouth raised) and a beaker keep nothing, a bottle the quarter of its body below its
 * neck, a conical flask (its narrow neck lowered) nothing. Quirky and Realistic use it.
 */
export function retainedMl(item: ItemId, volumeMl: number): number {
  return keptWhenTipped(item, shellOf(item), volumeMl)
}

/** Share of its capacity a vessel keeps when it tips over full. */
export function retainedShare(spec: ItemSpec): number {
  return spec.capacityMl > 0 ? retainedMl(spec.id, spec.capacityMl) / spec.capacityMl : 0
}

// ---------------------------------------------------------------- poses

/** What a bench item is doing: standing, swaying after a hit, falling or lying, dropping. */
export type MotionState =
  | { kind: 'still' }
  // `item` lets the pose lift the vessel so its drawn outline never dips under the tray
  // (B-170); `restDeg` is the lean it really lies at (`restTilt`), else TIPPED_DEG.
  | { kind: 'wobble'; dir: Dir; start: number; item?: ItemId }
  | { kind: 'tipped'; dir: Dir; start: number; item?: ItemId; restDeg?: number }
  | { kind: 'drop'; from: Dir; to: Dir; start: number }

export interface Pose {
  /** Lean about the base edge on the `dir` side, degrees (0 upright, 90 on its side); never
   *  negative: a sway back is a lean the other way (B-171). */
  tilt: number
  /** Which way it leans (unit, tray mm). */
  dir: Dir
  /** Extra offset of the base on the tray, mm (dropping back). */
  dx: number
  dz: number
  /** Height above the tray, mm: dropping back, or the lift that keeps a leaning vessel's
   *  lowest drawn point on the tray (`leanLift`, B-170). */
  lift: number
}

const UPRIGHT: Pose = { tilt: 0, dir: { x: 1, z: 0 }, dx: 0, dz: 0, lift: 0 }

/** Eased fall: quick, with one small bounce at the end. */
export function fallEase(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  if (c >= 1) return 1
  if (c < 0.8) return (c / 0.8) ** 2
  const b = (c - 0.8) / 0.2 // 0–1 over the bounce
  return 1 - 0.06 * Math.sin(b * Math.PI)
}

/** A damped sway, degrees, at `ms` after the hit. */
export function wobbleAngle(ms: number): number {
  if (ms < 0 || ms >= WOBBLE_MS) return 0
  const t = ms / WOBBLE_MS
  return WOBBLE_MAX_DEG * Math.exp(-4 * t) * Math.sin(t * Math.PI * 5)
}

/**
 * The pose of an item at time `now`. With reduced motion (`still`) nothing sways and
 * every change snaps straight to its end pose.
 */
export function poseAt(state: MotionState, now: number, still = false): Pose {
  switch (state.kind) {
    case 'still':
      return UPRIGHT
    case 'wobble': {
      if (still) return UPRIGHT
      const a = wobbleAngle(now - state.start)
      // Swaying back leans the other way, about the other base edge (B-171).
      const dir = a < 0 ? { x: -state.dir.x, z: -state.dir.z } : state.dir
      const tilt = Math.abs(a)
      return { ...UPRIGHT, tilt, dir, lift: state.item ? leanLift(state.item, tilt) : 0 }
    }
    case 'tipped': {
      const k = still ? 1 : fallEase((now - state.start) / FALL_MS)
      const tilt = (state.restDeg ?? TIPPED_DEG) * k
      return { ...UPRIGHT, tilt, dir: state.dir, lift: state.item ? leanLift(state.item, tilt) : 0 }
    }
    case 'drop': {
      const t = still ? 1 : Math.max(0, Math.min(1, (now - state.start) / DROP_MS))
      const ease = 1 - (1 - t) ** 3
      return {
        ...UPRIGHT,
        dx: (state.from.x - state.to.x) * (1 - ease),
        dz: (state.from.z - state.to.z) * (1 - ease),
        // A short arc up and down, then rest on the tray.
        lift: still ? 0 : 30 * Math.sin(t * Math.PI) * (1 - t),
      }
    }
  }
}

/** Whether a state still changes over time (a bench keeps redrawing until it doesn't). */
export function isMoving(state: MotionState, now: number, still = false): boolean {
  if (still) return false
  switch (state.kind) {
    case 'still':
      return false
    case 'wobble':
      return now - state.start < WOBBLE_MS
    case 'tipped':
      return now - state.start < FALL_MS
    case 'drop':
      return now - state.start < DROP_MS
  }
}

// ---------------------------------------------------------------- on the tray

/**
 * Where an item let go at `at` lands: back on the tray, its footprint inside the edges.
 * A release over the tray lands where it is.
 */
export function landOnTray(
  at: Dir,
  r: number,
  tray: { width: number; depth: number },
): { to: Dir; dropped: boolean } {
  const w = tray.width / 2 - r
  const d = tray.depth / 2 - r
  const to = { x: Math.max(-w, Math.min(w, at.x)), z: Math.max(-d, Math.min(d, at.z)) }
  return { to, dropped: to.x !== at.x || to.z !== at.z }
}

/**
 * How far a tipped vessel must shift so its lying body stays on the tray and off its
 * neighbours (0 when it already does). Both benches add this to the vessel's place.
 */
export function lyingShift(
  item: Footprint & { item: ItemId },
  dir: Dir,
  others: readonly Footprint[],
  tray: { width: number; depth: number },
): Dir {
  const half = itemHeight(CATALOG[item.item]) / 2
  const u = unit(dir)
  const spot = lyingSpot(item, dir, others, tray)
  return { x: spot.x - (item.x + u.x * half), z: spot.z - (item.z + u.z * half) }
}

/**
 * Where a tipped vessel's body lies: it falls `dir`-wards by half its height, kept on
 * the tray and clear of its neighbours (the circle push-apart, `separate`).
 */
export function lyingSpot(
  item: Footprint & { item: ItemId },
  dir: Dir,
  others: readonly Footprint[],
  tray: { width: number; depth: number },
): Dir {
  const half = itemHeight(CATALOG[item.item]) / 2
  const u = unit(dir)
  const body: Footprint = {
    id: item.id,
    x: item.x + u.x * half,
    z: item.z + u.z * half,
    r: item.r,
  }
  const rest = others.filter((o) => o.id !== item.id)
  // The neighbours stay where they are on the bench, so only the lying body moves: it is
  // pushed the whole way clear (B-141; unpinned, it moved half the overlap and still
  // overlapped its neighbour).
  const out = separate([body, ...rest], tray, new Set(rest.map((o) => o.id)), 2)
  const placed = out[0]
  return { x: placed.x, z: placed.z }
}
