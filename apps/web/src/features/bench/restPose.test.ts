import { CATALOG, type ItemId } from './catalog'
import { innerRadiusAt, rimY } from './profile'
import {
  drawnOutline,
  leanLift,
  liquidSection,
  lowestPoint,
  mouthLow,
  pivotOf,
  restTilt,
  surfaceRing,
} from './restPose'
import { keptWhenTipped, volumeBelow } from './tilt'
import { SOURCE_FILL } from './physics/model'
import { shellOf } from './physics/model'
import { wobbleAngle, WOBBLE_MS } from './motion'

const VESSELS: ItemId[] = ['cup', 'jar', 'bottle', 'beaker', 'flask']
const TOL = 0.5 // mm below the tray we allow (the task's bar)

/** Every tilt a vessel passes through: upright, wobble peaks, the fall, and where it lies. */
function tilts(item: ItemId, ml: number): number[] {
  const rest = restTilt(item, keptWhenTipped(item, shellOf(item), ml))
  const wob = Array.from({ length: 10 }, (_, i) => Math.abs(wobbleAngle((i * WOBBLE_MS) / 10)))
  const fall = Array.from({ length: 13 }, (_, i) => (rest * i) / 12)
  return [0, ...wob, ...fall, rest]
}

describe('restPose: nothing passes through the tray (P8-117, B-170)', () => {
  it('turning about the base edge alone sinks a cup 18 mm; the lift puts it back on the tray', () => {
    const p = pivotOf('cup')
    // The rim on the low side at 90° about the base edge, without lift.
    const [rTop, yTop] = CATALOG.cup.outer[CATALOG.cup.outer.length - 1]
    expect(-(rTop - p)).toBeLessThan(-17)
    expect(yTop).toBeGreaterThan(0)
    expect(leanLift('cup', 90)).toBeGreaterThan(17)
    expect(lowestPoint('cup', 90, 0).shell).toBeCloseTo(0, 6)
  })

  it('an upright vessel is not lifted', () => {
    for (const item of VESSELS) expect(leanLift(item, 0)).toBe(0)
  })

  it('a knocked vessel lies at its real angle, not 90°', () => {
    expect(restTilt('cup')).toBeLessThan(80)
    expect(restTilt('beaker')).toBeGreaterThan(85)
    expect(restTilt('flask')).toBeGreaterThan(95)
    expect(restTilt('bottle')).toBeCloseTo(90, 0)
  })

  for (const item of VESSELS)
    for (const share of [0, 0.5, 1])
      it(`${item}, ${share * 100}% full: shell and liquid never below the tray`, () => {
        const ml = CATALOG[item].capacityMl * share
        const kept = keptWhenTipped(item, shellOf(item), ml)
        for (const deg of tilts(item, ml)) {
          // Upright and wobbling hold all of it; lying, what it keeps.
          const inside = deg > 20 ? kept : ml
          const low = lowestPoint(item, deg, inside)
          expect(low.shell).toBeGreaterThanOrEqual(-TOL)
          if (inside > 1) expect(low.liquid).toBeGreaterThanOrEqual(-TOL)
        }
      })

  for (const item of VESSELS)
    it(`${item}: the kept liquid stays inside the inner wall at every lean`, () => {
      const spec = CATALOG[item]
      for (const ml of [spec.capacityMl * 0.2, spec.capacityMl * 0.5])
        for (const deg of [10, 30, 60, 90, restTilt(item, ml)]) {
          const poly = liquidSection(item, ml, deg)
          for (const [x, y] of poly) {
            expect(y).toBeGreaterThanOrEqual(spec.base - 0.01)
            expect(y).toBeLessThanOrEqual(rimY(spec) + 0.01)
            expect(Math.abs(x)).toBeLessThanOrEqual(innerRadiusAt(spec, y) + 0.1)
          }
        }
    })

  it('the liquid surface is level: every cut point lies on one height', () => {
    const deg = 40
    const poly = liquidSection('beaker', 120, deg)
    const c = Math.cos((deg * Math.PI) / 180)
    const s = Math.sin((deg * Math.PI) / 180)
    const h = poly.map(([x, y]) => y * c - x * s)
    const top = Math.max(...h)
    // At least two points (the chord's ends) on the surface, none above it.
    expect(h.filter((v) => Math.abs(v - top) < 0.05).length).toBeGreaterThanOrEqual(2)
  })

  it('the 3D surface ring is level, inside the wall, and empty when upright', () => {
    const th = (35 * Math.PI) / 180
    const up = { x: -Math.sin(th), y: Math.cos(th), z: 0 }
    const ring = surfaceRing('beaker', 120, up, 24)
    expect(ring.length).toBeGreaterThanOrEqual(6)
    const hs = ring.map((p) => p.x * up.x + p.y * up.y + p.z * up.z)
    expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(0.1)
    const spec = CATALOG.beaker
    for (const p of ring)
      expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(innerRadiusAt(spec, p.y) + 0.1)
    expect(surfaceRing('beaker', 120, { x: 0, y: 1, z: 0 })).toEqual([])
  })

  it('the surface ring follows any lean direction (Realistic bodies turn every way)', () => {
    const th = (50 * Math.PI) / 180
    const a = surfaceRing('bottle', 200, { x: -Math.sin(th), y: Math.cos(th), z: 0 }, 16)
    const b = surfaceRing('bottle', 200, { x: 0, y: Math.cos(th), z: -Math.sin(th) }, 16)
    // The same ring turned a quarter: same heights along the axis.
    expect(a.map((p) => p.y.toFixed(2)).sort()).toEqual(b.map((p) => p.y.toFixed(2)).sort())
  })

  it('the mouth lies on the tray beyond the base when knocked over', () => {
    for (const item of VESSELS) {
      const m = mouthLow(item, restTilt(item))
      expect(m.H).toBeGreaterThanOrEqual(-TOL)
      expect(m.X).toBeGreaterThan(pivotOf(item))
    }
  })

  it('the drawn outline includes the rim bead', () => {
    const spec = CATALOG.cup
    const rTop = spec.outer[spec.outer.length - 1][0]
    expect(Math.max(...drawnOutline('cup').map((p) => p[0]))).toBeGreaterThan(rTop)
  })
})

describe('a source held to pour keeps a level, capped liquid (B-191)', () => {
  // The bottle and jar a lesson pours from, at their drawn fill, tipped up to 120°.
  for (const item of ['bottle', 'jar'] as ItemId[]) {
    const ml = CATALOG[item].capacityMl * SOURCE_FILL
    const spec = CATALOG[item]
    for (let deg = 5; deg <= 120; deg += 5) {
      it(`${item} at ${deg}°: the cap is level, inside the wall and holds ${ml} mL`, () => {
        const th = (deg * Math.PI) / 180
        const up = { x: -Math.sin(th), y: Math.cos(th), z: 0 }
        const ring = surfaceRing(item, ml, up, 32)
        expect(ring.length).toBeGreaterThanOrEqual(6)
        const hs = ring.map((p) => p.x * up.x + p.y * up.y + p.z * up.z)
        // Level: every point of the cap on one horizontal plane (the free surface).
        expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(0.2)
        // Never through the wall, never above the rim or under the floor.
        for (const p of ring) {
          expect(p.y).toBeGreaterThanOrEqual(spec.base - 0.01)
          expect(p.y).toBeLessThanOrEqual(rimY(spec) + 0.01)
          expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(innerRadiusAt(spec, p.y) + 0.1)
        }
        // The volume under the surface is the source's own (conserved as it leans).
        const s = hs[0]
        expect(volumeBelow(item, deg, s)).toBeCloseTo(ml, -1)
      })
    }
  }
})
