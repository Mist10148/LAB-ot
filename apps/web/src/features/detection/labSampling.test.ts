import type { Detection } from './decode'
import { LabHistory, shouldRunLab } from './labSampling'

const beaker: Detection = {
  label: 'lab_beaker',
  classId: 0,
  score: 0.9,
  x1: 0,
  y1: 0,
  x2: 10,
  y2: 10,
}

it('runs equipment detection once in three frames', () => {
  expect([1, 2, 3, 4, 5, 6, 7].filter(shouldRunLab)).toEqual([1, 4, 7])
})

it('confirms only real lab inferences and expires old results', () => {
  const h = new LabHistory()
  h.update([beaker], 100, 3000)
  h.update(undefined, 200, 3000)
  h.update(undefined, 300, 3000)
  expect(h.confirmed().size).toBe(0)
  h.update([beaker], 400, 3000)
  h.update([beaker], 700, 3000)
  expect(h.confirmed().get('lab_beaker')).toBe(1)
  h.update(undefined, 3700, 3000)
  expect(h.current()).toEqual([])
  expect(h.confirmed().size).toBe(0)
  expect(h.fresh(3700, 3000)).toBe(false)
})

it('clears detections when the equipment is no longer seen', () => {
  const h = new LabHistory()
  for (const n of [100, 200, 300]) h.update([beaker], n, 3000)
  for (const n of [400, 500, 600]) h.update([], n, 3000)
  expect(h.current()).toEqual([])
  expect(h.confirmed().size).toBe(0)
})
