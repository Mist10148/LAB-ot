import type { Detection } from './decode'
import { familyOf, fuse, topLabels } from './fusion'

const box = (label: string, score: number, x1 = 100, y1 = 100, x2 = 200, y2 = 260): Detection => ({
  x1,
  y1,
  x2,
  y2,
  score,
  classId: 0,
  label,
})

describe('cross-model fusion (P8-89)', () => {
  it('puts look-alikes from both models into one family', () => {
    expect(familyOf('lab_beaker')).toBe(familyOf('cup'))
    expect(familyOf('lab_conical_flask')).toBe(familyOf('bottle'))
    expect(familyOf('spoon')).toBe('spoon')
  })

  it('fuses a beaker the lab model sees with the cup COCO sees: one object, two votes', () => {
    const out = fuse([box('lab_beaker', 0.8), box('cup', 0.6, 104, 98, 204, 262)])
    expect(out).toHaveLength(1)
    expect(Object.keys(out[0].votes).sort()).toEqual(['cup', 'lab_beaker'])
    // Agreement raises the confidence above either alone.
    expect(out[0].score).toBeGreaterThan(0.8)
    // The fused box sits between the two, nearer the stronger one.
    expect(out[0].x1).toBeGreaterThan(100)
    expect(out[0].x1).toBeLessThan(102)
  })

  it('never counts one cup twice when COCO also calls it a wine glass', () => {
    expect(fuse([box('cup', 0.7), box('wine glass', 0.5, 102, 100, 202, 258)])).toHaveLength(1)
  })

  it('fuses a box one model drew around only part of the object', () => {
    // The lab model boxes the whole beaker; COCO only its body.
    expect(
      fuse([box('lab_beaker', 0.9, 100, 20, 520, 380), box('cup', 0.6, 150, 60, 470, 360)]),
    ).toHaveLength(1)
  })

  it('keeps two cups side by side as two', () => {
    expect(fuse([box('cup', 0.7), box('cup', 0.7, 220, 100, 320, 260)])).toHaveLength(2)
  })

  it('never fuses different families, however much they overlap', () => {
    expect(fuse([box('cup', 0.7), box('spoon', 0.7)])).toHaveLength(2)
  })

  it('ranks labels by weighted votes', () => {
    const votes = { cup: 0.6, lab_beaker: 0.5 }
    expect(topLabels(votes)[0].label).toBe('cup')
    expect(topLabels(votes, (l) => (l.startsWith('lab_') ? 1.5 : 1))[0].label).toBe('lab_beaker')
  })
})
