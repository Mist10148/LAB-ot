import { getLesson } from '@/content'
import { predictionForRegion } from './ObservePanel'
import { predictionMatches } from './PredictionPicker'

const lesson = getLesson('red-cabbage-ph')!
const predE = lesson.predictions.find((p) => p.id === 'pred-E')!

describe('predictionMatches (B-11)', () => {
  it('accepts the expected answer', () => {
    expect(predictionMatches(predE, predE.answer)).toBe(true)
  })
  it('accepts a choice that matches what the group observed', () => {
    expect(predictionMatches(predE, 'blue', 'blue')).toBe(true)
    expect(predictionMatches(predE, 'green', 'blue_green')).toBe(true)
  })
  it('rejects a choice that matches neither', () => {
    expect(predictionMatches(predE, 'red_pink', 'blue')).toBe(false)
    expect(predictionMatches(predE, undefined, 'blue')).toBe(false)
  })
})

describe('predictionForRegion (B-12)', () => {
  it('follows the step that compares the region', () => {
    expect(predictionForRegion(lesson, 'cupA')).toBe('pred-A')
    expect(predictionForRegion(lesson, 'cupE')).toBe('pred-E')
  })
  it('does not depend on the prediction id naming', () => {
    const renamed = structuredClone(lesson)
    renamed.predictions = renamed.predictions.map((p) => ({ ...p, id: `x-${p.id}` }))
    for (const st of renamed.stages)
      for (const s of st.steps) if (s.compareWith) s.compareWith = `x-${s.compareWith}`
    expect(predictionForRegion(renamed, 'cupB')).toBe('x-pred-B')
  })
})
