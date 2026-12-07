import { Thresholds } from './thresholds'

const det = (label: string, score: number) => ({ label, score })

describe('per-class thresholds (P8-88)', () => {
  const t = new Thresholds(undefined, undefined, ['bleach_bottle', 'poison_jar'])

  it('keeps the old defaults for an ordinary class', () => {
    expect(t.rule('spoon')).toEqual({ minScore: 0.35, confirmScore: 0.5, need: 3, window: 5 })
  })

  it('is stricter for look-alikes', () => {
    expect(t.rule('cup').minScore).toBeGreaterThan(t.default.minScore)
    expect(t.rule('lab_beaker').minScore).toBeGreaterThan(t.default.minScore)
    expect(t.filter([det('cup', 0.38), det('spoon', 0.38)]).map((d) => d.label)).toEqual(['spoon'])
  })

  it('never misses a hazard: a lower bar and fewer frames to confirm', () => {
    const bleach = t.rule('bleach_bottle')
    expect(bleach.minScore).toBeLessThan(t.default.minScore)
    expect(bleach.need).toBeLessThan(t.default.need)
    // A forbidden class from materials.json gets the hazard rule too.
    expect(t.rule('poison_jar').minScore).toBe(bleach.minScore)
    expect(t.filter([det('bleach_bottle', 0.22)])).toHaveLength(1)
  })

  it('tells the decoder the lowest score any class keeps', () => {
    expect(t.floor()).toBe(0.2)
  })
})
