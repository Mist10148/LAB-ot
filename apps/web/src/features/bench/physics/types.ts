/**
 * The physics backend both benches drive (P8-50). Three implementations:
 * - `simple`: today's hand-made motion (motion.ts), shown to students as Quirky physics;
 * - `rapier3d`: a real rigid-body world for the 3D bench (Realistic);
 * - `planck2d`: a real 2D world for the 2D bench (Realistic).
 * The rules engine stays the only source of truth for volumes, colours and spills: a
 * backend only reports that a vessel tipped, which way, and when it was stood up.
 * Positions are tray millimetres; inside the engines everything is SI (model.ts).
 * Spec: docs/plans/bench-physics.md §1
 */
import type { ItemId } from '../catalog'
import type { HeldPose } from '../interaction'
import type { Dir } from '../motion'

export type BackendKind = 'simple' | 'rapier3d' | 'planck2d'

/** One item on the bench, as the lesson has it now. */
export interface BodySpec {
  id: string
  item: ItemId
  /** Vessels stand in the back row and can be knocked; sources are picked up. */
  kind: 'vessel' | 'source'
  /** Home spot on the tray (the layout), mm. */
  x: number
  z: number
  /** Liquid inside, mL (sets mass and centre of mass). */
  volumeMl: number
  /** The rules engine says it lies tipped this way (a saved session, or after a tip). */
  tipped: Dir | null
}

/** Where an item is and how it is turned: tray mm, base centre; q is [x, y, z, w]. */
export interface BodyPose {
  x: number
  y: number
  z: number
  q: [number, number, number, number]
  /** Lean from upright, degrees, and the horizontal way it leans. */
  tilt: number
  dir: Dir
}

export type PhysicsEvent =
  /** Hit, rocked and stayed upright. Cosmetic: the rules engine ignores it. */
  | { type: 'wobble'; id: string; dir: Dir }
  /** Fell past its tipping angle: goes to the rules engine's `tip` (spill). */
  | { type: 'tipped'; id: string; dir: Dir }
  | { type: 'stoodUp'; id: string }
  /** Came to rest after a fall. */
  | { type: 'landed'; id: string }

/** What survives a switch of backend: where each vessel rests and whether it lies tipped. */
export interface PhysicsSnapshot {
  bodies: Record<string, { dx: number; dz: number; tipped: Dir | null }>
}

export interface PhysicsBackend {
  readonly kind: BackendKind
  /** Adds and removes bodies and updates fills (mass and centre of mass). */
  sync(items: readonly BodySpec[]): void
  /**
   * The held source, its pose (from PourDrag: pointer and tilt) and its catalog item;
   * null lets go. The held item is a kinematic body: it pushes, nothing pushes it.
   */
  hold(id: string | null, pose?: HeldPose | null, item?: ItemId): void
  /** Advances by `dtMs` of real time (fixed steps inside) and returns what happened. */
  step(dtMs: number): PhysicsEvent[]
  /** The item's pose, or null when the backend does not move it (draw it as before). */
  pose(id: string): BodyPose | null
  /** True while anything moves: the bench redraws only then. */
  awake(): boolean
  /** Sets a tipped vessel upright where it lies. */
  standUp(id: string): void
  snapshot(): PhysicsSnapshot
  restore(s: PhysicsSnapshot): void
  dispose(): void
}

/** Pose of a body that has not moved from its home spot. */
export const restingPose = (x: number, z: number): BodyPose => ({
  x,
  y: 0,
  z,
  q: [0, 0, 0, 1],
  tilt: 0,
  dir: { x: 1, z: 0 },
})

/** Lean (degrees) and its direction from a body's rotation: where its up axis points. */
export function leanOf(q: readonly [number, number, number, number]): { tilt: number; dir: Dir } {
  const [x, y, z, w] = q
  // The body's up axis (0, 1, 0) rotated by q.
  const ux = 2 * (x * y - w * z)
  const uy = 1 - 2 * (x * x + z * z)
  const uz = 2 * (y * z + w * x)
  const tilt = (Math.acos(Math.max(-1, Math.min(1, uy))) * 180) / Math.PI
  const h = Math.hypot(ux, uz)
  return { tilt, dir: h > 1e-9 ? { x: ux / h, z: uz / h } : { x: 1, z: 0 } }
}

/** A rotation of `deg` that leans the up axis towards `dir`. */
export function leanQuaternion(dir: Dir, deg: number): [number, number, number, number] {
  // Axis perpendicular to dir in the tray plane: up × dir = (dz, 0, -dx).
  const h = Math.hypot(dir.x, dir.z) || 1
  const ax = dir.z / h
  const az = -dir.x / h
  const a = (deg * Math.PI) / 180 / 2
  return [ax * Math.sin(a), 0, az * Math.sin(a), Math.cos(a)]
}
