// P8-217: every Improvised lesson can be finished without a scan. With every material
// ticked by hand, no camera at all, and the group's own confirmations, each step must pass:
// no step may wait on something only the camera could give.
import { lessons, flattenSteps } from '@/content'
import type { Lesson } from '@/content/types'
import { evaluateStep, type CheckContext, type MaterialState } from './engine'

const IMPROVISED = [
  'refraction-water',
  'starch-iodine-test',
  'baking-soda-balloon',
  'magnet-properties',
]

function handContext(lesson: Lesson, done: Set<string>): CheckContext {
  const materials: Record<string, MaterialState> = {}
  for (const m of lesson.materials) materials[m.id] = { count: m.quantity ?? 1, source: 'manual' }
  const steps = flattenSteps(lesson)
  return {
    materials,
    detectedClasses: new Set(),
    colors: {},
    completedSteps: done,
    acknowledged: new Set(Object.keys(lesson.safety?.notes ?? {})),
    selfReports: new Set(steps.flatMap((s) => s.checks.map((c) => c.id))),
    // No detector: the group never pressed Scan.
  }
}

describe('Improvised lessons finish with hand ticks only (P8-217)', () => {
  for (const id of IMPROVISED) {
    const lesson = lessons.find((l) => l.id === id)!

    it(`${id} is an Improvised lesson`, () => {
      expect(lesson.modes).toContain('improvised')
    })

    it(`${id}: every step passes with no camera`, () => {
      const done = new Set<string>()
      for (const step of flattenSteps(lesson)) {
        const result = evaluateStep(step, handContext(lesson, done))
        expect(
          result.status,
          `${step.id}: ${result.firstIssue?.id ?? ''} (${result.firstIssue?.type ?? ''})`,
        ).toBe('correct')
        done.add(step.id)
      }
    })

    it(`${id}: no check reads a colour the group cannot confirm by hand`, () => {
      const colour = flattenSteps(lesson).flatMap((s) =>
        s.checks.filter((c) => c.type === 'color_in' || c.type === 'color_changed'),
      )
      expect(colour.map((c) => c.id)).toEqual([])
    })
  }
})
