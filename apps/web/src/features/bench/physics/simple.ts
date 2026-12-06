/**
 * The simple backend (P8-50): Quirky physics, which is today's hand-made motion in
 * motion.ts, unchanged. Knocks still come from PourDrag's speed check (`knocksAt`) and
 * the benches draw each vessel with `poseAt`, so `pose()` returns null ("draw it as
 * before"). The only thing it adds is a rest offset per vessel: when a Realistic world
 * hands over a cup that slid, the cup stays where it was (zero otherwise).
 */
import type { Dir } from '../motion'
import type { PhysicsBackend, PhysicsEvent, PhysicsSnapshot } from './types'

export class SimpleBackend implements PhysicsBackend {
  readonly kind = 'simple' as const
  private rest = new Map<string, { dx: number; dz: number }>()
  private tipped = new Map<string, Dir>()

  sync() {}
  hold() {}
  step(): PhysicsEvent[] {
    return []
  }
  pose() {
    return null
  }
  awake() {
    return false
  }
  standUp(id: string) {
    this.tipped.delete(id)
  }

  /** How far a vessel rests from its home spot, mm (set by a switch from Realistic). */
  offset(id: string): { dx: number; dz: number } {
    return this.rest.get(id) ?? { dx: 0, dz: 0 }
  }

  snapshot(): PhysicsSnapshot {
    const bodies: PhysicsSnapshot['bodies'] = {}
    for (const [id, o] of this.rest) bodies[id] = { ...o, tipped: this.tipped.get(id) ?? null }
    return { bodies }
  }

  restore(s: PhysicsSnapshot) {
    this.rest.clear()
    this.tipped.clear()
    for (const [id, b] of Object.entries(s.bodies)) {
      // A tipped vessel lies where motion.ts puts it (lyingShift); only upright ones keep
      // their offset.
      if (b.tipped) this.tipped.set(id, b.tipped)
      else if (b.dx || b.dz) this.rest.set(id, { dx: b.dx, dz: b.dz })
    }
  }

  dispose() {
    this.rest.clear()
  }
}
