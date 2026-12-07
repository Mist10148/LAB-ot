/**
 * The 3D bench's physics (P8-54): Rapier (WebAssembly; the compat build embeds it, so no
 * bundler plugin is needed and it runs in Node tests). Loaded lazily into its own chunk:
 * only Mid-poly and High-poly devices that pass the device check ever download it.
 * - Vessels are dynamic convex hulls of their lathe outlines, with real masses and
 *   centres of mass (model.ts); resting sources are fixed hulls in the front row.
 * - The held source is a real body that a hand pushes towards the pointer (model.ts).
 * - Friction and restitution per material pair: the tray uses the `Min` combine rule at
 *   1.0, so an item's own value counts against it; two items average theirs.
 * - Fixed 1/60 s steps, sleeping, continuous collision detection on every moving body,
 *   and a held item that never moves more than 5 mm per sub-step.
 * Spec: docs/plans/bench-physics.md §2–5
 */
import RAPIER from '@dimforge/rapier3d-compat'
import { CATALOG, itemHeight, type ItemId } from '../catalog'
import type { HeldPose } from '../interaction'
import type { Dir } from '../motion'
import {
  ANGULAR_DAMPING,
  contactOf,
  footRadius,
  FREE_STANDING,
  GRAVITY,
  HAND_FORCE_N,
  HAND_MAX_SPEED,
  leanCentre,
  leanMoved,
  type LeanMark,
  hullPoints,
  LINEAR_DAMPING,
  massProps,
  MAX_HELD_STEP_MM,
  MAX_STEPS_PER_FRAME,
  MM,
  pair,
  SOURCE_FILL,
  STEP_S,
  tippingAngle,
  TRAY_THICKNESS,
  WALL_HEIGHT,
} from './model'
import {
  leanOf,
  leanQuaternion,
  type BodyPose,
  type BodySpec,
  type PhysicsBackend,
  type PhysicsEvent,
  type PhysicsSnapshot,
} from './types'
import { TipWatcher } from './watch'

type R = typeof RAPIER
type Quat = [number, number, number, number]

let ready: Promise<R> | null = null
/** Starts the WebAssembly module once. */
export function initRapier(): Promise<R> {
  ready ??= RAPIER.init().then(() => RAPIER)
  return ready
}

/** Collision groups: 16 bits of membership, 16 bits of what it collides with. */
const TRAY = 0x0001
const VESSEL = 0x0002
const HELD = 0x0004
const SOURCE = 0x0008
const groups = (member: number, filter: number) => (member << 16) | filter

const REST_V = 0.005
const REST_W = 0.05

interface Item {
  spec: BodySpec
  body: RAPIER.RigidBody
  critical: number
  /** The lean its centre of mass was last set for (§11). */
  lean?: LeanMark
}

interface Held {
  id: string
  item: ItemId
  body: RAPIER.RigidBody
  target: HeldPose | null
  mid: number
  last: { p: [number, number, number]; q: Quat } | null
  lastV: [number, number, number]
  /** Passes through what it was picked up overlapping, until clear (see planck2d.ts). */
  ghost: boolean
}

/** The held item's base-centre position and rotation for a pose pivoting about its middle. */
function heldTransform(p: HeldPose, mid: number): { p: [number, number, number]; q: Quat } {
  const q = leanQuaternion(p.dir, p.tilt)
  // Rotate (0, -mid, 0) by q: the origin hangs half the height below the pivot.
  const [x, y, z, w] = q
  const down: [number, number, number] = [
    -mid * 2 * (x * y - w * z),
    -mid * (1 - 2 * (x * x + z * z)),
    -mid * 2 * (y * z + w * x),
  ]
  return {
    p: [(p.x + down[0]) * MM, (p.y + mid + down[1]) * MM, (p.z + down[2]) * MM],
    q,
  }
}

/** Angular velocity (rad/s) that turns `from` into `to` in `t` seconds. */
function turn(from: Quat, to: Quat, t: number): [number, number, number] {
  // d = to * conj(from)
  const [ax, ay, az, aw] = to
  const [bx, by, bz, bw] = [-from[0], -from[1], -from[2], from[3]]
  let dx = aw * bx + ax * bw + ay * bz - az * by
  let dy = aw * by - ax * bz + ay * bw + az * bx
  let dz = aw * bz + ax * by - ay * bx + az * bw
  let dw = aw * bw - ax * bx - ay * by - az * bz
  if (dw < 0) {
    dx = -dx
    dy = -dy
    dz = -dz
    dw = -dw
  }
  const s = Math.hypot(dx, dy, dz)
  if (s < 1e-9) return [0, 0, 0]
  const angle = 2 * Math.atan2(s, dw)
  return [(dx / s) * (angle / t), (dy / s) * (angle / t), (dz / s) * (angle / t)]
}

export class Rapier3D implements PhysicsBackend {
  readonly kind = 'rapier3d' as const
  private world: RAPIER.World
  private items = new Map<string, Item>()
  private sources = new Map<string, { spec: BodySpec; body: RAPIER.RigidBody | null }>()
  private held: Held | null = null
  private watcher = new TipWatcher()
  private tippedIds = new Set<string>()
  private acc = 0
  private queued: PhysicsEvent[] = []

  constructor(
    private rapier: R,
    tray: { width: number; depth: number },
  ) {
    const RP = rapier
    this.world = new RP.World({ x: 0, y: -GRAVITY, z: 0 })
    const ground = this.world.createRigidBody(RP.RigidBodyDesc.fixed())
    const w = (tray.width / 2) * MM
    const d = (tray.depth / 2) * MM
    const t = TRAY_THICKNESS * MM
    const wall = WALL_HEIGHT * MM
    const box = (hx: number, hy: number, hz: number, x: number, y: number, z: number) =>
      this.world.createCollider(
        RP.ColliderDesc.cuboid(hx, hy, hz)
          .setTranslation(x, y, z)
          .setFriction(1)
          .setRestitution(1)
          .setFrictionCombineRule(RP.CoefficientCombineRule.Min)
          .setRestitutionCombineRule(RP.CoefficientCombineRule.Min)
          .setCollisionGroups(groups(TRAY, 0xffff)),
        ground,
      )
    box(w + 2 * t, t / 2, d + 2 * t, 0, -t / 2, 0)
    // The tray's edges: nothing leaves the bench.
    box(t, wall / 2, d + 2 * t, -w - t, wall / 2, 0)
    box(t, wall / 2, d + 2 * t, w + t, wall / 2, 0)
    box(w + 2 * t, wall / 2, t, 0, wall / 2, -d - t)
    box(w + 2 * t, wall / 2, t, 0, wall / 2, d + t)
    // And a lid: the bench is a closed play area.
    box(w + 2 * t, t / 2, d + 2 * t, 0, wall + t / 2, 0)
  }

  /**
   * A convex hull of the item's outline, and a thin cylinder foot under it so it stands
   * square, with its material's friction and restitution.
   */
  private attach(body: RAPIER.RigidBody, item: ItemId, member: number, filter: number) {
    const RP = this.rapier
    const m = pair(contactOf(item), 'tray')
    const hull = RP.ColliderDesc.convexHull(hullPoints(item))
    if (!hull) throw new Error(`no hull for ${item}`)
    const foot = RP.ColliderDesc.cylinder(0.001, footRadius(item) * MM).setTranslation(0, 0.001, 0)
    for (const d of [hull, foot])
      this.world.createCollider(
        d
          .setDensity(0)
          .setFriction(m.friction)
          .setRestitution(m.restitution)
          .setCollisionGroups(groups(member, filter)),
        body,
      )
  }

  private setMass(
    body: RAPIER.RigidBody,
    item: ItemId,
    volumeMl: number,
    lean?: LeanMark,
    wake = true,
  ) {
    const m = massProps(item, volumeMl)
    const com = lean ? leanCentre(item, volumeMl, lean) : { x: 0, y: m.comY, z: 0 }
    body.setAdditionalMassProperties(m.mass, com, m.inertia, { x: 0, y: 0, z: 0, w: 1 }, wake)
  }

  /** How many times a leaning vessel's centre of mass was moved (tests, §11). */
  leanUpdates = 0

  /**
   * §11: a leaning vessel's liquid runs to its low side, so its centre of mass follows.
   * Only awake vessels with liquid, and only once the lean changed by a degree; a
   * sleeping body is never touched (nor woken).
   */
  private followLean(it: Item, q: RAPIER.Rotation) {
    if (it.spec.volumeMl <= 0 || it.body.isSleeping()) return
    // Gravity in the body's own frame: rotate (0, -1, 0) by the inverse rotation.
    const g = rotateInv([q.x, q.y, q.z, q.w], [0, -1, 0])
    const deg = (Math.acos(Math.max(-1, Math.min(1, -g[1]))) * 180) / Math.PI
    const h = Math.hypot(g[0], g[2])
    const mark: LeanMark = h > 1e-6 ? { deg, x: g[0] / h, z: g[2] / h } : { deg: 0, x: 1, z: 0 }
    if (!leanMoved(it.lean, mark)) return
    it.lean = mark
    this.leanUpdates++
    this.setMass(it.body, it.spec.item, it.spec.volumeMl, mark, false)
  }

  sync(items: readonly BodySpec[]) {
    const vessels = new Map(items.filter((i) => i.kind === 'vessel').map((i) => [i.id, i]))
    const sources = new Map(items.filter((i) => i.kind === 'source').map((i) => [i.id, i]))
    for (const [id, it] of this.items)
      if (!vessels.has(id)) {
        this.world.removeRigidBody(it.body)
        this.items.delete(id)
        this.watcher.forget(id)
        this.tippedIds.delete(id)
      }
    for (const [id, s] of this.sources)
      if (!sources.has(id)) {
        if (s.body) this.world.removeRigidBody(s.body)
        this.sources.delete(id)
      }
    const sorted = <T extends { id: string }>(m: Map<string, T>) =>
      [...m.values()].sort((a, b) => (a.id < b.id ? -1 : 1))
    for (const spec of sorted(vessels)) {
      const have = this.items.get(spec.id)
      if (!have) {
        this.addVessel(spec)
        continue
      }
      const refill = have.spec.volumeMl !== spec.volumeMl
      have.spec = spec
      if (refill) {
        have.critical = tippingAngle(spec.item, spec.volumeMl)
        have.lean = undefined
        if (have.body.isDynamic()) this.setMass(have.body, spec.item, spec.volumeMl)
      }
      if (!spec.tipped && this.tippedIds.has(spec.id)) this.standUp(spec.id)
    }
    // Resting sources stand fixed in the front row; a held one is the hand's body instead.
    for (const spec of sorted(sources)) {
      const have = this.sources.get(spec.id)
      if (have) {
        have.spec = spec
        continue
      }
      this.sources.set(spec.id, { spec, body: null })
      if (this.held?.id !== spec.id) this.placeSource(spec.id)
    }
  }

  private placeSource(id: string) {
    const s = this.sources.get(id)
    if (!s || s.body) return
    const RP = this.rapier
    s.body = this.world.createRigidBody(
      RP.RigidBodyDesc.fixed().setTranslation(s.spec.x * MM, 0, s.spec.z * MM),
    )
    this.attach(s.body, s.spec.item, SOURCE, VESSEL)
  }

  private addVessel(spec: BodySpec) {
    const RP = this.rapier
    const free = FREE_STANDING.has(spec.item)
    const desc = (free ? RP.RigidBodyDesc.dynamic() : RP.RigidBodyDesc.fixed())
      .setTranslation(spec.x * MM, 0, spec.z * MM)
      .setLinearDamping(LINEAR_DAMPING)
      .setAngularDamping(ANGULAR_DAMPING)
      .setCcdEnabled(true)
      .setCanSleep(true)
    const body = this.world.createRigidBody(desc)
    this.attach(body, spec.item, VESSEL, TRAY | VESSEL | HELD | SOURCE)
    if (free) this.setMass(body, spec.item, spec.volumeMl)
    const it: Item = { spec, body, critical: tippingAngle(spec.item, spec.volumeMl) }
    this.items.set(spec.id, it)
    if (spec.tipped && free) this.layDown(it, spec.tipped)
    else this.watcher.markTipped(spec.id, false)
  }

  /** A vessel the rules engine has tipped already: lying on its side, settled. */
  private layDown(it: Item, dir: Dir) {
    const r = Math.max(...CATALOG[it.spec.item].outer.map((p) => p[0]))
    const at = it.body.translation()
    const q = leanQuaternion(dir, 90)
    it.body.setTranslation({ x: at.x, y: (r + 2) * MM, z: at.z }, true)
    it.body.setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }, true)
    it.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    it.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    this.watcher.markTipped(it.spec.id, true)
    this.tippedIds.add(it.spec.id)
    // Settle it now, out of sight (deterministic: the same steps every time).
    this.world.timestep = STEP_S
    for (let i = 0; i < 120 && !it.body.isSleeping(); i++) this.world.step()
  }

  hold(id: string | null, pose?: HeldPose | null, item?: ItemId) {
    if (!id) {
      const was = this.held
      if (was) {
        this.world.removeRigidBody(was.body)
        this.held = null
        this.placeSource(was.id)
      }
      this.wakeAll()
      return
    }
    if (this.held?.id === id) {
      if (pose) this.held.target = pose
      return
    }
    if (this.held) this.hold(null)
    const src = this.sources.get(id)
    const kind = item ?? src?.spec.item
    if (!kind) return
    if (src?.body) {
      this.world.removeRigidBody(src.body)
      src.body = null
    }
    const RP = this.rapier
    const mid = itemHeight(CATALOG[kind]) / 2
    const t = pose ? heldTransform(pose, mid) : null
    const body = this.world.createRigidBody(
      RP.RigidBodyDesc.dynamic()
        .setGravityScale(0) // the hand carries its weight
        .setCcdEnabled(true)
        .setCanSleep(false)
        .setTranslation(...(t?.p ?? [0, 0, 0]))
        .setRotation(
          t ? { x: t.q[0], y: t.q[1], z: t.q[2], w: t.q[3] } : { x: 0, y: 0, z: 0, w: 1 },
        ),
    )
    this.attach(body, kind, HELD, 0)
    this.setMass(body, kind, src?.spec.volumeMl ?? CATALOG[kind].capacityMl * SOURCE_FILL)
    this.held = {
      id,
      item: kind,
      body,
      target: pose ?? null,
      mid,
      last: t,
      lastV: [0, 0, 0],
      ghost: true,
    }
    this.wakeAll()
  }

  step(dtMs: number): PhysicsEvent[] {
    const events = this.queued
    this.queued = []
    this.acc = Math.min(this.acc + Math.max(0, dtMs) / 1000, MAX_STEPS_PER_FRAME * STEP_S)
    while (this.acc >= STEP_S - 1e-9) {
      this.acc -= STEP_S
      this.fixedStep(events)
    }
    return events
  }

  private fixedStep(events: PhysicsEvent[]) {
    const h = this.held
    const to = h?.target ? heldTransform(h.target, h.mid) : null
    let n = 1
    let pace = 0
    if (h && to) {
      const at = h.body.translation()
      const mm = Math.hypot(to.p[0] - at.x, to.p[1] - at.y, to.p[2] - at.z) / MM
      n = Math.min(16, Math.max(1, Math.ceil(mm / MAX_HELD_STEP_MM)))
      // The pointer's own acceleration this step: the hand always manages that.
      const last = h.last ?? to
      const v: [number, number, number] = [
        (to.p[0] - last.p[0]) / STEP_S,
        (to.p[1] - last.p[1]) / STEP_S,
        (to.p[2] - last.p[2]) / STEP_S,
      ]
      pace = Math.hypot(v[0] - h.lastV[0], v[1] - h.lastV[1], v[2] - h.lastV[2]) / STEP_S
      h.last = to
      h.lastV = v
    }
    const dt = STEP_S / n
    this.world.timestep = dt
    for (let i = 0; i < n; i++) {
      if (h?.ghost && !this.overlapsVessel(h.body)) {
        h.ghost = false
        for (let c = 0; c < h.body.numColliders(); c++)
          h.body.collider(c).setCollisionGroups(groups(HELD, VESSEL))
      }
      if (h && to) this.drive(h.body, to, dt * (n - i), dt, pace)
      this.world.step()
    }
    for (const it of this.items.values()) {
      if (!it.body.isDynamic()) continue
      const r = it.body.rotation()
      this.followLean(it, r)
      const { tilt, dir } = leanOf([r.x, r.y, r.z, r.w])
      const v = it.body.linvel()
      const w = it.body.angvel()
      const resting =
        it.body.isSleeping() ||
        (Math.hypot(v.x, v.y, v.z) < REST_V && Math.hypot(w.x, w.y, w.z) < REST_W)
      const e = this.watcher.update(it.spec.id, tilt, dir, it.critical, resting, STEP_S)
      if (!e) continue
      if (e.type === 'tipped') this.tippedIds.add(e.id)
      events.push(e)
    }
  }

  /**
   * The hand: the velocity that reaches the target in `left` seconds, changed by no more
   * than the pointer's own acceleration plus the hand's force allow in one sub-step. The
   * hand turns the item as the pointer leans it.
   */
  private drive(
    b: RAPIER.RigidBody,
    to: { p: [number, number, number]; q: Quat },
    left: number,
    dt: number,
    pace: number,
  ) {
    const at = b.translation()
    const v = b.linvel()
    // Never faster than a hand moves (a jump of the pointer is not a 100 m/s hit).
    let u = [(to.p[0] - at.x) / left, (to.p[1] - at.y) / left, (to.p[2] - at.z) / left]
    const speed = Math.hypot(u[0], u[1], u[2])
    if (speed > HAND_MAX_SPEED) u = u.map((c) => (c * HAND_MAX_SPEED) / speed)
    let dv = [u[0] - v.x, u[1] - v.y, u[2] - v.z]
    const m = b.mass()
    const lim = (HAND_FORCE_N / m + pace) * dt
    const len = Math.hypot(dv[0], dv[1], dv[2])
    if (len > lim) dv = dv.map((c) => (c * lim) / len)
    b.applyImpulse({ x: m * dv[0], y: m * dv[1], z: m * dv[2] }, true)
    const r = b.rotation()
    const w = turn([r.x, r.y, r.z, r.w], to.q, left)
    b.setAngvel({ x: w[0], y: w[1], z: w[2] }, true)
  }

  /** Whether a body standing upright at (x, z) would overlap another vessel or a source. */
  private overlapsAt(b: RAPIER.RigidBody, x: number, z: number): boolean {
    let hit = false
    const hull = b.collider(0)
    this.world.intersectionsWithShape(
      { x, y: 0, z },
      { x: 0, y: 0, z: 0, w: 1 },
      hull.shape,
      () => {
        hit = true
        return false
      },
      undefined,
      groups(0xffff, VESSEL | SOURCE),
      undefined,
      b,
    )
    return hit
  }

  /** Whether a body's shapes overlap any vessel's now. */
  private overlapsVessel(b: RAPIER.RigidBody): boolean {
    let hit = false
    for (let c = 0; c < b.numColliders() && !hit; c++) {
      const col = b.collider(c)
      this.world.intersectionsWithShape(
        col.translation(),
        col.rotation(),
        col.shape,
        () => {
          hit = true
          return false
        },
        undefined,
        groups(HELD, VESSEL),
        col,
        b,
      )
    }
    return hit
  }

  private wakeAll() {
    for (const it of this.items.values()) if (it.body.isDynamic()) it.body.wakeUp()
  }

  pose(id: string): BodyPose | null {
    const body = this.items.get(id)?.body ?? (this.held?.id === id ? this.held.body : null)
    if (!body) return null
    const p = body.translation()
    const r = body.rotation()
    const q: Quat = [r.x, r.y, r.z, r.w]
    const { tilt, dir } = leanOf(q)
    return { x: p.x / MM, y: p.y / MM, z: p.z / MM, q, tilt, dir }
  }

  awake(): boolean {
    if (this.held || this.queued.length) return true
    for (const it of this.items.values())
      if (it.body.isDynamic() && !it.body.isSleeping()) return true
    return false
  }

  standUp(id: string) {
    const it = this.items.get(id)
    if (!it || !it.body.isDynamic()) return
    // Set back in its place, as a hand would; where it lies if something stands there now.
    // Never inside another cup, or it would be pushed straight over again.
    const at = it.body.translation()
    const spots = [
      { x: it.spec.x * MM, z: it.spec.z * MM },
      { x: at.x, z: at.z },
    ]
    const spot = spots.find((p) => !this.overlapsAt(it.body, p.x, p.z)) ?? spots[0]
    it.body.setTranslation({ x: spot.x, y: 0, z: spot.z }, true)
    it.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true)
    it.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    it.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    this.watcher.markTipped(id, false)
    if (this.tippedIds.delete(id)) this.queued.push({ type: 'stoodUp', id })
  }

  snapshot(): PhysicsSnapshot {
    const bodies: PhysicsSnapshot['bodies'] = {}
    for (const [id, it] of this.items) {
      const p = it.body.translation()
      const r = it.body.rotation()
      const lean = leanOf([r.x, r.y, r.z, r.w])
      bodies[id] = {
        dx: p.x / MM - it.spec.x,
        dz: p.z / MM - it.spec.z,
        tipped: this.tippedIds.has(id) ? lean.dir : null,
      }
    }
    return { bodies }
  }

  restore(s: PhysicsSnapshot) {
    for (const [id, b] of Object.entries(s.bodies)) {
      const it = this.items.get(id)
      if (!it || !it.body.isDynamic()) continue
      it.body.setTranslation({ x: (it.spec.x + b.dx) * MM, y: 0, z: (it.spec.z + b.dz) * MM }, true)
      it.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true)
      if (b.tipped) this.layDown(it, b.tipped)
      else {
        this.watcher.markTipped(id, false)
        this.tippedIds.delete(id)
      }
    }
  }

  dispose() {
    // Rapier's world lives in WebAssembly memory: free it.
    this.world.free()
    this.items.clear()
    this.sources.clear()
    this.held = null
  }
}

/** Loads Rapier and builds a world for the tray. */
export async function createRapier3D(tray: { width: number; depth: number }) {
  return new Rapier3D(await initRapier(), tray)
}

/** Rotates `v` by the inverse of the unit quaternion `q` (x, y, z, w). */
function rotateInv(
  q: readonly [number, number, number, number],
  v: readonly [number, number, number],
): [number, number, number] {
  const [qx, qy, qz, w] = [-q[0], -q[1], -q[2], q[3]]
  // t = 2 (q × v); v' = v + w t + q × t
  const tx = 2 * (qy * v[2] - qz * v[1])
  const ty = 2 * (qz * v[0] - qx * v[2])
  const tz = 2 * (qx * v[1] - qy * v[0])
  return [
    v[0] + w * tx + (qy * tz - qz * ty),
    v[1] + w * ty + (qz * tx - qx * tz),
    v[2] + w * tz + (qx * ty - qy * tx),
  ]
}
