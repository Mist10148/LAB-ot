// Where a stream meets the cloth and where the filtered drip lands (P8-268).
import { CATALOG } from '@/features/bench/catalog'
import { levelForVolume, mouthRadius, rimY } from '@/features/bench/profile'
import { clothBottomY, clothDrip, clothSag, streamEndY } from './cloth'

const cup = CATALOG.cup

describe('the cloth over a cup (P8-268)', () => {
  it('sags below the rim, by at least 4 mm', () => {
    expect(clothSag(2)).toBe(4)
    expect(clothBottomY(cup)).toBeCloseTo(rimY(cup) - clothSag(mouthRadius(cup)))
    expect(clothBottomY(cup)).toBeLessThan(rimY(cup))
  })

  it('stops a stream on the cloth, above the liquid; without a cloth, on the liquid', () => {
    const level = levelForVolume(cup, 40) + 1
    expect(streamEndY(cup, 40)).toBeCloseTo(level)
    expect(streamEndY(cup, 40, 'cloth')).toBeCloseTo(clothBottomY(cup))
    expect(streamEndY(cup, 40, 'cloth')).toBeGreaterThan(level)
  })

  it('drips from under the cloth onto the liquid, and not when the liquid reaches the cloth', () => {
    const d = clothDrip(cup, 40, 'cloth')!
    expect(d.from).toBeCloseTo(clothBottomY(cup))
    expect(d.to).toBeCloseTo(levelForVolume(cup, 40) + 1)
    expect(clothDrip(cup, 40)).toBeNull()
    expect(clothDrip(cup, cup.capacityMl, 'cloth')).toBeNull()
  })
})
