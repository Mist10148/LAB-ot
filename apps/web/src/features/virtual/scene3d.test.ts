import { Vector3 } from 'three'
import { tiltQuaternion } from './scene3d'

describe('tiltQuaternion (B-108)', () => {
  const mouth = (ax: number, az: number, deg: number) =>
    new Vector3(0, 1, 0).applyQuaternion(tiltQuaternion(ax, az, deg))

  it('swings the mouth towards a target on +x', () => {
    const m = mouth(1, 0, 60)
    expect(m.x).toBeGreaterThan(0.8)
    expect(Math.abs(m.z)).toBeLessThan(1e-9)
  })

  it('swings the mouth towards a target on −z and on a diagonal', () => {
    expect(mouth(0, -1, 45).z).toBeLessThan(-0.6)
    const d = mouth(1, 1, 90)
    expect(d.x).toBeCloseTo(Math.SQRT1_2)
    expect(d.z).toBeCloseTo(Math.SQRT1_2)
  })

  it('stays a unit turn when the direction is zero', () => {
    const q = tiltQuaternion(0, 0, 80)
    expect(q.length()).toBeCloseTo(1)
    expect(mouth(0, 0, 80).y).toBeCloseTo(1)
  })
})
