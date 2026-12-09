// P8-258: the starch lesson names a repeated pour of a sample or of iodine, like the
// separating-mixtures lesson does for water, sand and salt.
import { getLesson } from '@/content'
import type { Step } from '@/content/types'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { evaluateStep, type CheckContext } from '@/features/rules/engine'
import { initialContents, pour, virtualSetup, type BenchContents } from '@/features/rules/reactions'

const lesson = getLesson('starch-iodine-test')!
const setup = virtualSetup(lesson)
const steps = lesson.stages.flatMap((s) => s.steps)
const step = (id: string): Step => steps.find((s) => s.id === id)!
const capacity = (item: string) => CATALOG[item as ItemId].capacityMl
function bench(...pours: [string, string][]): BenchContents {
  let c = initialContents(setup)
  for (const [source, vessel] of pours) {
    const out = pour(setup, c, { source, vessel }, capacity)
    if (out.ok) c = out.contents
  }
  return c
}
function ctx(b: BenchContents): CheckContext {
  const checks = steps.flatMap((s) => s.checks)
  return {
    materials: { cups: { count: 4, source: 'virtual' } },
    detectedClasses: new Set(),
    colors: {},
    completedSteps: new Set(steps.map((s) => s.id)),
    acknowledged: new Set(checks.flatMap((c) => (c.type === 'ack' ? [c.safetyNote] : []))),
    selfReports: new Set(checks.filter((c) => c.type === 'self_report').map((c) => c.id)),
    bench: b,
  }
}
const samples: [string, string][] = [
  ['rice', 'cupA'],
  ['kamote', 'cupB'],
  ['water', 'cupC'],
  ['sugar', 'cupD'],
]
const status = (id: string, b: BenchContents) => evaluateStep(step(id), ctx(b)).status
const issue = (id: string, b: BenchContents) => evaluateStep(step(id), ctx(b)).firstIssue?.id

describe('starch-iodine-test bench checks (P8-258)', () => {
  it('samples: nothing poured is not ready, even with the box ticked; one pour each is', () => {
    expect(status('prep-samples', bench())).toBe('not_yet')
    expect(status('prep-samples', bench(...samples))).toBe('correct')
  })
  it('samples: a second pour of the same sample is named', () => {
    expect(issue('prep-samples', bench(...samples, ['rice', 'cupA']))).toBe('sample-cupA')
  })
  it('iodine: one set of drops in each cup is right, a second set is named', () => {
    const drops = (): [string, string][] =>
      ['cupA', 'cupB', 'cupC', 'cupD'].map((v) => ['iodine', v])
    expect(status('do-drop', bench(...samples, ...drops()))).toBe('correct')
    expect(issue('do-drop', bench(...samples, ...drops(), ['iodine', 'cupB']))).toBe('iodine-cupB')
    expect(status('do-drop', bench(...samples))).toBe('not_yet')
  })
})
