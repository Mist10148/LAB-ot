/**
 * Scripted hits shared by the physics tests of both engines (P8-52, P8-54): a held bottle
 * swept through a cup at a chosen speed, stepped by hand at 60 frames per second.
 */
import type { HeldPose } from '../interaction'
import type { BodySpec, PhysicsBackend, PhysicsEvent } from './types'

export const TRAY = { width: 600, depth: 300 }
export const FRAME_MS = 1000 / 60

/** The held source in the sweeps: a bottle with `ml` in it. */
export const bottle = (ml = 250): BodySpec => ({
  id: 'bottle',
  item: 'bottle',
  kind: 'source',
  x: 0,
  z: 70,
  volumeMl: ml,
  tipped: null,
})

export const cup = (id: string, x: number, volumeMl = 0): BodySpec => ({
  id,
  item: 'cup',
  kind: 'vessel',
  x,
  z: -30,
  volumeMl,
  tipped: null,
})

/** Steps until nothing moves (or `max` frames), collecting events. */
export function settle(b: PhysicsBackend, max = 600): PhysicsEvent[] {
  const out: PhysicsEvent[] = []
  for (let i = 0; i < max; i++) {
    out.push(...b.step(FRAME_MS))
    if (!b.awake()) break
  }
  return out
}

/**
 * Sweeps a held bottle (upright, base 15 mm above the tray, as PourDrag holds it) from
 * `from` to `to` (x, mm) at `speed` mm/s in the vessel row, then lets go and settles.
 */
export function sweep(
  b: PhysicsBackend,
  from: number,
  to: number,
  speed: number,
  opts: { y?: number; z?: number } = {},
): PhysicsEvent[] {
  const events: PhysicsEvent[] = []
  const frames = Math.max(1, Math.ceil((Math.abs(to - from) / speed) * 60))
  const pose = (x: number): HeldPose => ({
    x,
    y: opts.y ?? 15,
    z: opts.z ?? -30,
    tilt: 0,
    dir: { x: Math.sign(to - from) || 1, z: 0 },
  })
  b.hold('bottle', pose(from), 'bottle')
  for (let i = 1; i <= frames; i++) {
    b.hold('bottle', pose(from + ((to - from) * i) / frames), 'bottle')
    events.push(...b.step(FRAME_MS))
  }
  b.hold(null)
  events.push(...settle(b))
  return events
}

/**
 * A short push: the bottle moves `depth` mm into the cup's side from just outside it at
 * `speed`, and back out.
 */
export function nudge(b: PhysicsBackend, cupX: number, depth: number, speed: number) {
  const start = cupX - 100
  const events = sweep(b, start - 40, start + depth, speed)
  return events
}

export const tipped = (events: PhysicsEvent[]) =>
  events.filter((e) => e.type === 'tipped').map((e) => e.id)

/** Picks the bottle up right on top of the cup and holds it there for half a second. */
export function pickUpInside(b: PhysicsBackend) {
  const pose: HeldPose = { x: 0, y: 15, z: -30, tilt: 0, dir: { x: 1, z: 0 } }
  b.hold('bottle', pose, 'bottle')
  for (let i = 0; i < 30; i++) b.step(FRAME_MS)
  b.hold(null)
  return settle(b)
}
