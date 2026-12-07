/**
 * The 2D bench's own physics (P8-52): planck.js (Box2D in plain JS, about 46 KB gzipped,
 * no WebAssembly) in the x–y plane of the front view. Loaded lazily into its own chunk,
 * so a phone on Quirky physics never downloads it.
 * - Depth rows are collision categories: vessels (back row) hit each other and the held
 *   source; resting sources (front row) touch only the tray, so they are left out.
 * - Masses, centres of mass and materials come from model.ts; colliders are the item's
 *   silhouette as convex polygons.
 * - The held source is a real body that a hand pushes towards the pointer with a limited
 *   force (model.ts), so masses decide what a hit does.
 * - Fixed 1/60 s steps, sleeping, `bullet` continuous collision, and a held item that
 *   never moves more than 5 mm per sub-step.
 * Spec: docs/plans/bench-physics.md §4, §6
 */
import { Box, Polygon, Settings, testOverlap, Vec2, World, type Body, type Contact } from 'planck'
import { CATALOG, itemHeight, type ItemId } from '../catalog'
import type { HeldPose } from '../interaction'
import type { Dir } from '../motion'
import {
  ANGULAR_DAMPING,
  contactOf,
  FREE_STANDING,
  GRAVITY,
  HAND_FORCE_N,
  HAND_MAX_SPEED,
  HAND_TORQUE_NM,
  LINEAR_DAMPING,
  leanCentre,
  leanMoved,
  massProps,
  MAX_HELD_STEP_MM,
  MAX_STEPS_PER_FRAME,
  MM,
  pair,
  silhouette,
  SOURCE_FILL,
  STEP_S,
  tippingAngle,
  TRAY_THICKNESS,
  WALL_HEIGHT,
  type Contact as ContactKind,
  type LeanMark,
} from './model'
import {
  leanOf,
  type BodyPose,
  type BodySpec,
  type PhysicsBackend,
  type PhysicsEvent,
  type PhysicsSnapshot,
} from './types'
import { TipWatcher } from './watch'

// Box2D's tolerances are sized for objects of 0.1–10 m. Bench items are a few
// centimetres, so the contact slop is 0.5 mm instead of 5 mm (a tolerance, not a change
// to the physics). The collision skin is twice the slop: 1 mm instead of 1 cm, which
// floated a cup 20 mm above the tray.
Settings.linearSlop = 0.0005

/** Bodies rest this far apart: both collision skins less the slop, mm (drawn flush). */
const SKIN_MM = (2 * Settings.polygonRadius - Settings.linearSlop) / MM

const TRAY = 0x0001
const BACK = 0x0002
const HELD = 0x0008

/** At rest: slower than this (m/s, rad/s) counts as settled for the tip watcher. */
const REST_V = 0.005
const REST_W = 0.05

interface Item {
  spec: BodySpec
  body: Body
  /** Tipping angle for its current fill, degrees. */
  critical: number
  /** The lean its centre of mass was last set for (§11). */
  lean?: LeanMark
}

interface Held {
  id: string
  item: ItemId
  body: Body
  target: HeldPose | null
  mid: number
  /** The target one fixed step ago, and its velocity then (for the pointer's own pace). */
  last: { x: number; y: number; a: number } | null
  lastV: { x: number; y: number; w: number }
  /**
   * Picked up where it overlaps a vessel (the 2D view puts the front row in the vessel
   * row): it passes through until it is clear, then collides. Without this the overlap
   * pushed cups out at hundreds of metres per second.
   */
  ghost: boolean
}

/** Planck's angle for a lean of `tilt` degrees towards `dir` (top towards +x is clockwise). */
const angleFor = (tilt: number, dir: Dir) => (-(Math.sign(dir.x) || 1) * tilt * Math.PI) / 180

const quat = (a: number): [number, number, number, number] => [
  0,
  0,
  Math.sin(a / 2),
  Math.cos(a / 2),
]

export class Planck2D implements PhysicsBackend {
  readonly kind = 'planck2d' as const
  private world: World
  private items = new Map<string, Item>()
  private sources = new Map<string, BodySpec>()
  private held: Held | null = null
  private watcher = new TipWatcher()
  /** Tipped vessels and the way they fell. 2D lays them by the sign of x only, but the
   * full direction is kept so a switch back to 3D lies them the same way (B-164). */
  private tippedIds = new Map<string, Dir>()
  private acc = 0
  private queued: PhysicsEvent[] = []
  private z = 0

  constructor(tray: { width: number; depth: number }) {
    this.world = new World({ gravity: Vec2(0, -GRAVITY), allowSleep: true })
    const ground = this.world.createBody({ type: 'static' })
    ground.setUserData('tray')
    const w = (tray.width / 2) * MM
    const t = TRAY_THICKNESS * MM
    const wall = WALL_HEIGHT * MM
    const fix = { filterCategoryBits: TRAY, filterMaskBits: 0xffff }
    ground.createFixture({ shape: new Box(w + 2 * t, t / 2, Vec2(0, -t / 2), 0), ...fix })
    // The tray's edges: nothing leaves the bench.
    ground.createFixture({ shape: new Box(t, wall / 2, Vec2(-w - t, wall / 2), 0), ...fix })
    ground.createFixture({ shape: new Box(t, wall / 2, Vec2(w + t, wall / 2), 0), ...fix })
    // And a lid: the bench is a closed play area.
    ground.createFixture({ shape: new Box(w + 2 * t, t / 2, Vec2(0, wall + t / 2), 0), ...fix })
    // Real friction and restitution per material pair (model.ts).
    this.world.on('pre-solve', (c: Contact) => {
      const a = this.kindOf(c.getFixtureA().getBody())
      const p = pair(a, this.kindOf(c.getFixtureB().getBody()))
      c.setFriction(p.friction)
      c.setRestitution(p.restitution)
    })
  }

  private kindOf(b: Body): ContactKind {
    const id = b.getUserData() as string
    if (id === 'tray') return 'tray'
    const item = this.items.get(id)?.spec.item ?? (this.held?.id === id ? this.held.item : null)
    return item ? contactOf(item) : 'glass'
  }

  sync(items: readonly BodySpec[]) {
    this.sources = new Map(items.filter((i) => i.kind === 'source').map((i) => [i.id, i]))
    const want = new Map(items.filter((i) => i.kind === 'vessel').map((i) => [i.id, i]))
    for (const [id, it] of this.items)
      if (!want.has(id)) {
        this.world.destroyBody(it.body)
        this.items.delete(id)
        this.watcher.forget(id)
        this.tippedIds.delete(id)
      }
    // Sorted ids: the same bench always builds the same world (deterministic).
    for (const spec of [...want.values()].sort((a, b) => (a.id < b.id ? -1 : 1))) {
      const have = this.items.get(spec.id)
      if (!have) {
        this.add(spec)
        continue
      }
      const refill = have.spec.volumeMl !== spec.volumeMl
      have.spec = spec
      if (refill) {
        have.lean = undefined
        this.setMass(have)
        have.body.setAwake(true)
      }
      // The rules engine stood it up (Stand it up by tap, button or keyboard).
      if (!spec.tipped && this.tippedIds.has(spec.id)) this.standUp(spec.id)
    }
    // The 2D world has no depth: every body is drawn in the vessel row.
    this.z = items.find((i) => i.kind === 'vessel')?.z ?? this.z
  }

  private add(spec: BodySpec) {
    const free = FREE_STANDING.has(spec.item)
    const body = this.world.createBody({
      type: free ? 'dynamic' : 'static',
      position: Vec2(spec.x * MM, 0),
      bullet: true,
      allowSleep: true,
      linearDamping: LINEAR_DAMPING,
      angularDamping: ANGULAR_DAMPING,
    })
    body.setUserData(spec.id)
    this.shape(body, spec.item, BACK, TRAY | BACK | HELD)
    const it: Item = { spec, body, critical: 90 }
    this.items.set(spec.id, it)
    this.setMass(it)
    if (spec.tipped && free) this.layDown(it, spec.tipped)
    else this.watcher.markTipped(spec.id, false)
  }

  private shape(body: Body, item: ItemId, category: number, mask: number) {
    for (const poly of silhouette(item))
      body.createFixture({
        shape: new Polygon(poly.map(([x, y]) => Vec2(x, y))),
        density: 0,
        filterCategoryBits: category,
        filterMaskBits: mask,
      })
  }

  /** Real mass and centre of mass; planck takes the inertia about the body origin. */
  private mass(body: Body, item: ItemId, volumeMl: number, lean?: LeanMark) {
    const m = massProps(item, volumeMl)
    const c = lean ? leanCentre(item, volumeMl, lean) : { x: 0, y: m.comY }
    body.setMassData({
      mass: m.mass,
      center: Vec2(c.x, c.y),
      I: m.inertia.z + m.mass * (c.x * c.x + c.y * c.y),
    })
  }

  /** How many times a leaning vessel's centre of mass was moved (tests, §11). */
  leanUpdates = 0

  /**
   * §11: a leaning vessel's liquid runs to its low side, so its centre of mass follows.
   * Only awake vessels with liquid, once the lean changed by a degree; a sleeping body is
   * never touched (planck's setMassData does not wake it either).
   */
  private followLean(it: Item) {
    if (it.spec.volumeMl <= 0 || !it.body.isAwake()) return
    // A positive (counter-clockwise) angle lowers the body's -x side.
    const raw = it.body.getAngle()
    const a = Math.atan2(Math.sin(raw), Math.cos(raw)) // a spun body's angle keeps growing
    const deg = Math.min(180, (Math.abs(a) * 180) / Math.PI)
    const mark: LeanMark = { deg, x: a > 0 ? -1 : 1, z: 0 }
    if (!leanMoved(it.lean, mark)) return
    it.lean = mark
    this.leanUpdates++
    this.mass(it.body, it.spec.item, it.spec.volumeMl, mark)
  }

  private setMass(it: Item) {
    it.critical = tippingAngle(it.spec.item, it.spec.volumeMl)
    if (it.body.getType() === 'dynamic') this.mass(it.body, it.spec.item, it.spec.volumeMl)
  }

  /** A vessel the rules engine has tipped already: lying on its side, settled. */
  private layDown(it: Item, dir: Dir) {
    const r = Math.max(...CATALOG[it.spec.item].outer.map((p) => p[0]))
    it.body.setTransform(Vec2(it.body.getPosition().x, (r + 2) * MM), angleFor(90, dir))
    it.body.setLinearVelocity(Vec2(0, 0))
    it.body.setAngularVelocity(0)
    it.body.setAwake(true)
    this.watcher.markTipped(it.spec.id, true)
    this.tippedIds.set(it.spec.id, dir)
    // Settle it now, out of sight (deterministic: the same steps every time).
    for (let i = 0; i < 120 && it.body.isAwake(); i++) this.world.step(STEP_S)
  }

  hold(id: string | null, pose?: HeldPose | null, item?: ItemId) {
    if (!id) {
      if (this.held) this.world.destroyBody(this.held.body)
      this.held = null
      // A vessel resting against the held item must fall back once it is gone.
      this.wakeAll()
      return
    }
    if (this.held?.id === id) {
      if (pose) this.held.target = pose
      return
    }
    if (this.held) this.world.destroyBody(this.held.body)
    this.held = null
    const kind = item ?? this.sources.get(id)?.item
    if (!kind) return
    const body = this.world.createBody({
      type: 'dynamic',
      bullet: true,
      allowSleep: false,
      gravityScale: 0, // the hand carries its weight
    })
    body.setUserData(id)
    this.shape(body, kind, HELD, 0)
    const fill = this.sources.get(id)?.volumeMl ?? CATALOG[kind].capacityMl * SOURCE_FILL
    this.mass(body, kind, fill)
    this.held = {
      id,
      item: kind,
      body,
      target: pose ?? null,
      mid: itemHeight(CATALOG[kind]) / 2,
      last: null,
      lastV: { x: 0, y: 0, w: 0 },
      ghost: true,
    }
    if (pose) {
      const t = this.heldTransform(pose, this.held.mid)
      body.setTransform(Vec2(t.x, t.y), t.a)
      this.held.last = t
    }
    this.wakeAll()
  }

  /** Where the held body's origin (base centre) is for a pose pivoting about its middle. */
  private heldTransform(p: HeldPose, mid: number) {
    const a = angleFor(p.tilt, p.dir)
    const px = p.x * MM
    const py = (p.y + mid) * MM
    return { x: px + Math.sin(a) * mid * MM, y: py - Math.cos(a) * mid * MM, a }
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

  /** One fixed step, split so the held item moves at most 5 mm per sub-step. */
  private fixedStep(events: PhysicsEvent[]) {
    const h = this.held
    const to = h?.target ? this.heldTransform(h.target, h.mid) : null
    let n = 1
    if (h && to) {
      const at = h.body.getPosition()
      const mm = Math.hypot(to.x - at.x, to.y - at.y) / MM
      n = Math.min(16, Math.max(1, Math.ceil(mm / MAX_HELD_STEP_MM)))
    }
    // How hard the pointer itself accelerates the item this step: the hand always manages
    // that, and at most HAND_FORCE_N more against whatever it hits.
    let pace = { lin: 0, ang: 0 }
    if (h && to) {
      const last = h.last ?? to
      const v = {
        x: (to.x - last.x) / STEP_S,
        y: (to.y - last.y) / STEP_S,
        w: (to.a - last.a) / STEP_S,
      }
      pace = {
        lin: Math.hypot(v.x - h.lastV.x, v.y - h.lastV.y) / STEP_S,
        ang: Math.abs(v.w - h.lastV.w) / STEP_S,
      }
      h.last = to
      h.lastV = v
    }
    const dt = STEP_S / n
    for (let i = 0; i < n; i++) {
      if (h?.ghost && !this.overlapsVessel(h.body)) {
        h.ghost = false
        for (let f = h.body.getFixtureList(); f; f = f.getNext()) f.setFilterMaskBits(BACK)
      }
      if (h && to) this.drive(h.body, to, dt * (n - i), dt, pace)
      this.world.step(dt, 8, 3)
    }
    for (const it of this.items.values()) {
      if (it.body.getType() !== 'dynamic') continue
      this.followLean(it)
      const { tilt, dir } = leanOf(quat(it.body.getAngle()))
      const v = it.body.getLinearVelocity()
      const resting =
        !it.body.isAwake() ||
        (Math.hypot(v.x, v.y) < REST_V && Math.abs(it.body.getAngularVelocity()) < REST_W)
      const e = this.watcher.update(it.spec.id, tilt, dir, it.critical, resting, STEP_S)
      if (!e) continue
      if (e.type === 'tipped') this.tippedIds.set(e.id, e.dir)
      events.push(e)
    }
  }

  /**
   * The hand: the velocity that reaches the target in `left` seconds, changed by no more
   * than the pointer's own acceleration plus the hand's force (and torque) allow in one
   * sub-step. In free air the item follows the pointer; against a heavy cup it gives way.
   */
  private drive(
    b: Body,
    to: { x: number; y: number; a: number },
    left: number,
    dt: number,
    pace: { lin: number; ang: number },
  ) {
    const at = b.getPosition()
    const v = b.getLinearVelocity()
    // Never faster than a hand moves (a jump of the pointer is not a 100 m/s hit).
    let ux = (to.x - at.x) / left
    let uy = (to.y - at.y) / left
    const speed = Math.hypot(ux, uy)
    if (speed > HAND_MAX_SPEED) {
      ux *= HAND_MAX_SPEED / speed
      uy *= HAND_MAX_SPEED / speed
    }
    let dvx = ux - v.x
    let dvy = uy - v.y
    const m = b.getMass()
    const lim = (HAND_FORCE_N / m + pace.lin) * dt
    const dv = Math.hypot(dvx, dvy)
    if (dv > lim) {
      dvx *= lim / dv
      dvy *= lim / dv
    }
    b.applyLinearImpulse(Vec2(m * dvx, m * dvy), b.getWorldCenter(), true)
    const I = b.getInertia()
    const limW = (HAND_TORQUE_NM / I + pace.ang) * dt
    const dw = (to.a - b.getAngle()) / left - b.getAngularVelocity()
    b.applyAngularImpulse(I * Math.max(-limW, Math.min(limW, dw)), true)
  }

  /** Whether a body's shapes overlap any vessel's now (other than `except`). */
  private overlapsVessel(b: Body, except?: string): boolean {
    const xf = b.getTransform()
    for (const it of this.items.values()) {
      if (it.spec.id === except) continue
      const xv = it.body.getTransform()
      for (let f = b.getFixtureList(); f; f = f.getNext())
        for (let g = it.body.getFixtureList(); g; g = g.getNext())
          if (testOverlap(f.getShape(), 0, g.getShape(), 0, xf, xv)) return true
    }
    return false
  }

  private wakeAll() {
    for (const it of this.items.values())
      if (it.body.getType() === 'dynamic') it.body.setAwake(true)
  }

  pose(id: string): BodyPose | null {
    const it = this.items.get(id)
    const body = it?.body ?? (this.held?.id === id ? this.held.body : null)
    if (!body) return null
    const p = body.getPosition()
    const q = quat(body.getAngle())
    const { tilt, dir } = leanOf(q)
    const y = it ? Math.max(0, p.y / MM - SKIN_MM) : p.y / MM
    return { x: p.x / MM, y, z: it?.spec.z ?? this.z, q, tilt, dir }
  }

  awake(): boolean {
    if (this.held || this.queued.length) return true
    for (const it of this.items.values())
      if (it.body.getType() === 'dynamic' && it.body.isAwake()) return true
    return false
  }

  standUp(id: string) {
    const it = this.items.get(id)
    if (!it || it.body.getType() !== 'dynamic') return
    // Set back in its place, as a hand would; where it lies if something stands there now.
    // Never inside another cup, or it would be pushed straight over again.
    const lies = it.body.getPosition().x
    for (const x of [it.spec.x * MM, lies]) {
      it.body.setTransform(Vec2(x, 0), 0)
      if (!this.overlapsVessel(it.body, id)) break
    }
    it.body.setLinearVelocity(Vec2(0, 0))
    it.body.setAngularVelocity(0)
    it.body.setAwake(true)
    this.watcher.markTipped(id, false)
    if (this.tippedIds.delete(id)) this.queued.push({ type: 'stoodUp', id })
  }

  snapshot(): PhysicsSnapshot {
    const bodies: PhysicsSnapshot['bodies'] = {}
    for (const [id, it] of this.items) {
      const lean = leanOf(quat(it.body.getAngle()))
      const fell = this.tippedIds.get(id)
      // Keep the saved direction unless the body now lies the other way along x.
      const side = Math.sign(lean.dir.x) || 1
      const tipped = !fell ? null : (Math.sign(fell.x) || 1) === side ? fell : { x: side, z: 0 }
      bodies[id] = { dx: it.body.getPosition().x / MM - it.spec.x, dz: 0, tipped }
    }
    return { bodies }
  }

  restore(s: PhysicsSnapshot) {
    for (const [id, b] of Object.entries(s.bodies)) {
      const it = this.items.get(id)
      if (!it || it.body.getType() !== 'dynamic') continue
      it.body.setTransform(Vec2((it.spec.x + b.dx) * MM, 0), 0)
      if (b.tipped) this.layDown(it, b.tipped)
      else {
        this.watcher.markTipped(id, false)
        this.tippedIds.delete(id)
      }
    }
  }

  dispose() {
    // planck holds no native memory: dropping the world is enough.
    this.items.clear()
    this.held = null
  }
}
