// P8-258: the baking-soda lesson names a repeated spoonful or pour, like the
// separating-mixtures lesson does for water, sand and salt.
import { getLesson } from '@/content'
import type { Step } from '@/content/types'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { evaluateStep, type CheckContext } from '@/features/rules/engine'
import { initialContents, pour, virtualSetup, type BenchContents } from '@/features/rules/reactions'

const lesson = getLesson('baking-soda-balloon')!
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
    materials: { cups: { count: 1, source: 'virtual' } },
    detectedClasses: new Set(),
    colors: {},
    completedSteps: new Set(steps.map((s) => s.id)),
    acknowledged: new Set(checks.flatMap((c) => (c.type === 'ack' ? [c.safetyNote] : []))),
    selfReports: new Set(checks.filter((c) => c.type === 'self_report').map((c) => c.id)),
    bench: b,
  }
}
const status = (id: string, b: BenchContents) => evaluateStep(step(id), ctx(b)).status
const issue = (id: string, b: BenchContents) => evaluateStep(step(id), ctx(b)).firstIssue?.id

describe('baking-soda-balloon bench checks (P8-258)', () => {
  it('soda: none is not ready; one spoonful is; a second is named', () => {
    expect(issue('prep-balloon', bench())).toBe('soda-amount')
    expect(issue('prep-balloon', bench(['soda', 'soda_balloon']))).not.toBe('soda-amount')
    expect(issue('prep-balloon', bench(['soda', 'soda_balloon'], ['soda', 'soda_balloon']))).toBe(
      'soda-amount',
    )
  })
  it('vinegar: none is not ready; one pour is; a second is named', () => {
    expect(issue('do-vinegar', bench())).toBe('vinegar-amount')
    expect(issue('do-vinegar', bench(['vinegar', 'bottle']))).not.toBe('vinegar-amount')
    expect(issue('do-vinegar', bench(['vinegar', 'bottle'], ['vinegar', 'bottle']))).toBe(
      'vinegar-amount',
    )
  })
})
