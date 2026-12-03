import type { Detection } from './decode'
import { mergeDetections } from './merge'

const box = (label: string, x: number, score = 0.9): Detection => ({
  label,
  score,
  classId: 0,
  x1: x,
  x2: x + 100,
  y1: 0,
  y2: 100,
})

it('keeps a separate cup but does not double-count a beaker as a cup', () => {
  const result = mergeDetections([box('cup', 0), box('cup', 200), box('lab_beaker', 0)])
  expect(result.map((d) => [d.label, d.x1])).toEqual([
    ['cup', 200],
    ['lab_beaker', 0],
  ])
})

it('keeps the cup when the overlapping equipment prediction is not confirmed', () => {
  expect(mergeDetections([box('cup', 0), box('lab_beaker', 0, 0.4)]).map((d) => d.label)).toEqual([
    'cup',
    'lab_beaker',
  ])
})
