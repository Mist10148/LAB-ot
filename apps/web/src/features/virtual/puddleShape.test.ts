import { blotchExtent, blotchShape } from './puddleShape'

describe('blotchShape (P8-241)', () => {
  it('is the same for the same puddle and differs between puddles', () => {
    expect(blotchShape(3, 20)).toEqual(blotchShape(3, 20))
    expect(blotchShape(3, 20)).not.toEqual(blotchShape(4, 20))
  })

  it('is one main pool with 4 to 6 lobes, not a single circle', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const b = blotchShape(seed, 20)
      expect(b.length).toBeGreaterThanOrEqual(5)
      expect(b.length).toBeLessThanOrEqual(7)
      expect(b[0]).toMatchObject({ dx: 0, dz: 0 })
    }
  })

  it('grows with the radius, so a bigger spill is a bigger blotch', () => {
    expect(blotchExtent(blotchShape(7, 40))).toBeGreaterThan(blotchExtent(blotchShape(7, 10)))
    expect(blotchExtent(blotchShape(7, 40))).toBeCloseTo(4 * blotchExtent(blotchShape(7, 10)), 6)
  })

  it('stays within about twice the radius of its centre', () => {
    for (let seed = 1; seed <= 30; seed++)
      expect(blotchExtent(blotchShape(seed, 20))).toBeLessThanOrEqual(20 * 2)
  })
})
