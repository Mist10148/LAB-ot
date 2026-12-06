import {
  contactOf,
  hullPoints,
  massProps,
  materialOf,
  pair,
  silhouette,
  tippingAngle,
  WATER_DENSITY,
} from './model'

describe('physical model (P8-51)', () => {
  it('weighs items like the real ones', () => {
    // A 270 mL PET cup weighs about 10 g; a 250 mL borosilicate beaker about 80–100 g.
    expect(massProps('cup').mass * 1000).toBeGreaterThan(7)
    expect(massProps('cup').mass * 1000).toBeLessThan(20)
    expect(massProps('beaker').mass * 1000).toBeGreaterThan(60)
    expect(massProps('beaker').mass * 1000).toBeLessThan(120)
  })

  it('adds the liquid by its volume and density', () => {
    const empty = massProps('cup')
    const full = massProps('cup', 250)
    expect(full.liquidKg).toBeCloseTo(0.25 * (WATER_DENSITY / 1000), 2)
    expect(full.mass).toBeCloseTo(empty.mass + full.liquidKg, 6)
  })

  it('moves the centre of mass with the fill: lower in a straight beaker at first', () => {
    const empty = massProps('beaker').comY
    const quarter = massProps('beaker', 40).comY
    expect(quarter).toBeLessThan(empty)
  })

  it('gives the tipping angle from the base radius and the centre of mass', () => {
    const t = tippingAngle('cup')
    expect(t).toBeGreaterThan(30)
    expect(t).toBeLessThan(60)
    // A tall bottle tips at a much smaller angle than a squat cup.
    expect(tippingAngle('bottle')).toBeLessThan(t)
  })

  it('names glassware borosilicate, the jar soda-lime and the cup PET', () => {
    expect(materialOf('beaker')).toBe('borosilicate')
    expect(materialOf('jar')).toBe('sodaLime')
    expect(materialOf('cup')).toBe('pet')
    expect(contactOf('cup')).toBe('plastic')
  })

  it('has symmetric material pairs with low restitution for glass', () => {
    expect(pair('glass', 'plastic')).toEqual(pair('plastic', 'glass'))
    expect(pair('glass', 'tray').restitution).toBeLessThanOrEqual(0.15)
  })

  it('builds collider outlines in metres from the catalog shape', () => {
    const p = hullPoints('cup')
    let maxY = 0
    for (let i = 1; i < p.length; i += 3) maxY = Math.max(maxY, p[i])
    expect(maxY).toBeGreaterThan(0.07)
    expect(maxY).toBeLessThan(0.08)
    for (const poly of silhouette('bottle')) expect(poly.length).toBeLessThanOrEqual(12)
  })
})
