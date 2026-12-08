// P8-212, P8-213: demo paths are derived from the full lessons, which stay unchanged.
import { describe, expect, it } from 'vitest'
import { flattenSteps, lessons } from '@/content'
import { demoLesson, hasDemo } from './demo'

const DEMO_LESSONS = [
  'refraction-water',
  'starch-iodine-test',
  'baking-soda-balloon',
  'magnet-properties',
  'red-cabbage-ph',
  'separating-mixtures',
]

describe('demo paths', () => {
  it('exist for the six demo lessons, in the modes the brief names', () => {
    const by = new Map(lessons.map((l) => [l.id, l]))
    for (const id of DEMO_LESSONS) expect(hasDemo(by.get(id)!), id).toBe(true)
    expect(by.get('refraction-water')!.demo!.modes).toContain('improvised')
    expect(by.get('red-cabbage-ph')!.demo!.modes).toEqual(['virtual'])
    expect(by.get('separating-mixtures')!.demo!.modes).toEqual(['virtual'])
    for (const id of ['starch-iodine-test', 'baking-soda-balloon'])
      expect(by.get(id)!.demo!.modes).toEqual(expect.arrayContaining(['virtual', 'improvised']))
    expect(by.get('magnet-properties')!.demo!.modes).toContain('improvised')
  })

  for (const lesson of lessons.filter((l) => l.demo)) {
    describe(lesson.id, () => {
      const before = JSON.stringify(lesson)
      const d = demoLesson(lesson)
      const steps = flattenSteps(d)

      it('keeps the full lesson unchanged', () => {
        expect(JSON.stringify(lesson)).toBe(before)
        expect(flattenSteps(lesson).length).toBeGreaterThan(steps.length)
      })
      it('runs only the demo steps, in lesson order', () => {
        const order = flattenSteps(lesson).map((s) => s.id)
        expect(steps.map((s) => s.id)).toEqual(
          order.filter((id) => lesson.demo!.steps.includes(id)),
        )
      })
      it('asks exactly the demo prediction and reflection', () => {
        expect(steps.flatMap((s) => s.predictions ?? [])).toEqual(lesson.demo!.predictions)
        expect(steps.flatMap((s) => s.reflections ?? [])).toEqual(lesson.demo!.reflections)
      })
      it('never waits on a skipped step', () => {
        const ids = new Set(steps.map((s) => s.id))
        for (const s of steps)
          for (const c of s.checks) if (c.type === 'order') expect(ids.has(c.after)).toBe(true)
      })
      it('keeps every safety acknowledgement of the steps it runs', () => {
        const full = new Map(flattenSteps(lesson).map((s) => [s.id, s]))
        for (const s of steps)
          expect(s.checks.filter((c) => c.type === 'ack')).toEqual(
            full.get(s.id)!.checks.filter((c) => c.type === 'ack'),
          )
      })
      it('is short: at most four steps and one or two questions each way', () => {
        expect(steps.length).toBeLessThanOrEqual(4)
        expect(lesson.demo!.predictions.length).toBeLessThanOrEqual(2)
      })
    })
  }
})
