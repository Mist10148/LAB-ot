import { CATALOG } from './catalog'
import { retainedMl } from './motion'
import { baseRadius, massProps, MM, shellOf, tippingAngle } from './physics/model'
import { brimVolume } from './profile'
import {
  combinedCom,
  holdsAt,
  keptWhenTipped,
  liquidCentroid,
  restAngle,
  tiltTippingAngle,
  volumeBelow,
} from './tilt'

/** The tipping angle before §11: the liquid upright on the axis whatever the lean. */
const uprightTip = (item: 'cup' | 'beaker' | 'bottle', ml: number) =>
  (Math.atan(baseRadius(item) / (massProps(item, ml).comY / MM)) * 180) / Math.PI

describe('the level liquid surface (P8-81)', () => {
  it('matches the upright model exactly when the vessel stands straight', () => {
    for (const item of ['cup', 'beaker', 'bottle', 'flask', 'jar'] as const) {
      const ml = CATALOG[item].capacityMl / 2
      const c = combinedCom(item, shellOf(item), ml, 0)
      expect(c.x).toBeCloseTo(0, 6)
      // The two slicers find the level differently (0.2 mm vs bisection): within 0.3 mm.
      expect(Math.abs(c.y - massProps(item, ml).comY / MM)).toBeLessThan(0.3)
    }
  })

  it('gathers a half-full beaker’s liquid on the low side as it leans', () => {
    const upright = liquidCentroid('beaker', 125, 0)
    const leaning = liquidCentroid('beaker', 125, 20)
    expect(upright.x).toBeCloseTo(0, 6)
    expect(leaning.x).toBeGreaterThan(2)
    // The volume itself never changes with the lean.
    expect(leaning.ml).toBeCloseTo(125, 0)
    // More lean, further over.
    expect(liquidCentroid('beaker', 125, 40).x).toBeGreaterThan(leaning.x)
  })

  it('finds the same volume below the surface that it was given', () => {
    // An empty vessel holds nothing below any surface under its floor.
    expect(volumeBelow('beaker', 30, -500)).toBe(0)
    // A whole vessel below a surface over its top.
    expect(volumeBelow('beaker', 0, 1000)).toBeCloseTo(brimVolume(CATALOG.beaker), 0)
  })

  it('gives a full cup a smaller tipping angle than the upright model did', () => {
    const before = uprightTip('cup', 250)
    const now = tippingAngle('cup', 250)
    expect(now).toBeLessThan(before - 2)
    // Empty there is nothing to move: the same angle as before.
    expect(tippingAngle('cup', 0)).toBeCloseTo(uprightTip('cup', 0), 1)
  })

  it('agrees with the old formula at zero lean for every free-standing vessel', () => {
    for (const item of ['cup', 'beaker', 'bottle'] as const)
      expect(tiltTippingAngle(item, shellOf(item), 0, baseRadius(item))).toBeCloseTo(
        uprightTip(item, 0),
        1,
      )
  })

  it('caches by whole mL and whole degree', () => {
    expect(liquidCentroid('cup', 100.2, 10.4)).toBe(liquidCentroid('cup', 99.8, 9.6))
  })
})

describe('where a knocked-over vessel lies and what it keeps (P8-82)', () => {
  it('lies a beaker and a bottle flat, a flared cup with its wide mouth raised', () => {
    expect(restAngle('bottle', shellOf('bottle')).deg).toBeCloseTo(90, 0)
    // The beaker's rim bead is 1 mm wider than its body: its mouth sits a little low.
    expect(restAngle('beaker', shellOf('beaker')).deg).toBeGreaterThan(88)
    expect(restAngle('beaker', shellOf('beaker')).deg).toBeLessThan(91)
    // Ø 57 mm base, Ø 94 mm mouth: it lies about 15° short of flat, mouth up.
    const cup = restAngle('cup', shellOf('cup')).deg
    expect(cup).toBeGreaterThan(70)
    expect(cup).toBeLessThan(80)
  })

  it('lies a conical flask on its cone with the narrow neck lowered', () => {
    // Ø 85 mm base and Ø 34 mm neck: the neck end is the low end (about 100°).
    const flask = restAngle('flask', shellOf('flask'), 250).deg
    expect(flask).toBeGreaterThan(95)
    expect(flask).toBeLessThan(105)
  })

  it('keeps nothing in a cup, a trace at most in a beaker, a quarter in a bottle', () => {
    expect(retainedMl('cup', 250)).toBe(0)
    expect(retainedMl('beaker', 250)).toBeLessThan(2)
    const bottle = retainedMl('bottle', 500) / CATALOG.bottle.capacityMl
    expect(bottle).toBeGreaterThan(0.2)
    expect(bottle).toBeLessThan(0.3)
    // Never more than was in it.
    expect(retainedMl('bottle', 30)).toBe(30)
  })

  it('keeps a flask’s liquid only below its lowered neck: a film at most', () => {
    // The prompt for this task expected "much more" from a flask; its real shape lies it
    // neck-down, so it keeps less than the old cylinder rule's 63 mL (plan §11).
    expect(retainedMl('flask', 250)).toBeLessThan(2)
  })

  it('holds more liquid at a lean when its mouth is narrow', () => {
    expect(holdsAt('cup', 90)).toBeLessThan(1)
    expect(holdsAt('bottle', 90)).toBeGreaterThan(100)
    expect(holdsAt('beaker', 0)).toBeCloseTo(brimVolume(CATALOG.beaker), 0)
  })

  it('is the same function for both motion styles', () => {
    expect(retainedMl('bottle', 300)).toBe(keptWhenTipped('bottle', shellOf('bottle'), 300))
  })
})
