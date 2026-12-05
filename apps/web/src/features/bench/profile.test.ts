import { CATALOG, ITEM_IDS, itemHeight, MATERIAL_ITEMS } from './catalog'
import {
  balloonOutline,
  brimVolume,
  innerRadiusAt,
  levelForVolume,
  liquidOutline,
  mouthRadius,
  outerRadiusAt,
  rimY,
  volumeAt,
  wallOutline,
} from './profile'

describe('item catalog (P8-26)', () => {
  it('has the real sizes from BENCH-ART §7', () => {
    const cup = CATALOG.cup
    expect(outerRadiusAt(cup, cup.base) * 2).toBeCloseTo(57.2, 0)
    expect(itemHeight(cup)).toBeCloseTo(73, 0)
    expect((outerRadiusAt(cup, rimY(cup)) + cup.lip) * 2).toBeGreaterThan(94)
    expect(itemHeight(CATALOG.bottle)).toBeCloseTo(205, -1)
    expect(outerRadiusAt(CATALOG.bottle, 100) * 2).toBeCloseTo(65, 0)
    expect(itemHeight(CATALOG.testTube)).toBeCloseTo(150, 0)
    expect(outerRadiusAt(CATALOG.flask, 4) * 2).toBeCloseTo(85, 0)
  })

  it('holds what the real item holds (brim volume within 5%)', () => {
    for (const id of ITEM_IDS) {
      const s = CATALOG[id]
      if (!s.nominalMl || s.id === 'dropper') continue
      expect(Math.abs(brimVolume(s) - s.nominalMl) / s.nominalMl, id).toBeLessThan(0.05)
      expect(s.capacityMl, id).toBeLessThanOrEqual(brimVolume(s))
    }
  })

  it('has outlines that never overhang and stay off the axis', () => {
    for (const id of ITEM_IDS) {
      const o = CATALOG[id].outer
      for (let i = 1; i < o.length; i++) expect(o[i][1], id).toBeGreaterThanOrEqual(o[i - 1][1])
      for (const p of wallOutline(CATALOG[id])) expect(p[0], id).toBeGreaterThanOrEqual(0)
    }
  })

  it('maps lesson materials to catalog items', () => {
    expect(MATERIAL_ITEMS.container_clear).toBe('cup')
    expect(Object.values(MATERIAL_ITEMS).every((id) => id in CATALOG)).toBe(true)
  })
})

describe('profile maths (P8-26)', () => {
  it('puts 50 mL about 2 cm deep in the cup', () => {
    const depth = levelForVolume(CATALOG.cup, 50) - CATALOG.cup.base
    expect(depth).toBeGreaterThan(16)
    expect(depth).toBeLessThan(21)
  })

  it('round-trips volume and height', () => {
    for (const id of ['cup', 'jar', 'bottle', 'beaker', 'flask', 'testTube'] as const) {
      const s = CATALOG[id]
      for (const ml of [1, s.capacityMl / 3, s.capacityMl]) {
        expect(volumeAt(s, levelForVolume(s, ml)), `${id} ${ml}`).toBeCloseTo(ml, 0)
      }
    }
  })

  it('rises faster in a narrow neck than in the body', () => {
    const b = CATALOG.bottle
    const body = levelForVolume(b, 200) - levelForVolume(b, 150)
    const neck = levelForVolume(b, 540) - levelForVolume(b, 530)
    expect(neck / 10).toBeGreaterThan(body / 50)
  })

  it('has an empty level at the floor and clamps at the rim', () => {
    const s = CATALOG.cup
    expect(levelForVolume(s, 0)).toBe(s.base)
    expect(levelForVolume(s, 10_000)).toBe(rimY(s))
    expect(innerRadiusAt(s, 0)).toBe(0)
    expect(mouthRadius(s)).toBeCloseTo(47.2 - 0.4, 1)
  })

  it('keeps the liquid inside the wall with a meniscus at the edge', () => {
    const s = CATALOG.cup
    const level = levelForVolume(s, 50)
    const liquid = liquidOutline(s, level)
    for (const [r, y] of liquid)
      expect(r).toBeLessThanOrEqual(innerRadiusAt(s, Math.min(y, level)) - 0.59)
    const top = Math.max(...liquid.map((p) => p[1]))
    expect(top - level).toBeCloseTo(1, 1) // PET meniscus
    expect(liquidOutline(s, s.base)).toEqual([])
  })

  it('grows the balloon as it fills', () => {
    const b = CATALOG.balloon
    const width = (f: number) => Math.max(...balloonOutline(b, f).map((p) => p[0]))
    const height = (f: number) => Math.max(...balloonOutline(b, f).map((p) => p[1]))
    expect(width(0)).toBeLessThan(14)
    expect(width(1)).toBeGreaterThan(55)
    expect(height(1)).toBeGreaterThan(height(0.5))
    expect(balloonOutline(b, 1).at(-1)?.[0]).toBe(0)
  })
})
