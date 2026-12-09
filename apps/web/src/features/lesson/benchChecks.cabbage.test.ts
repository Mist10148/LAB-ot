// P8-258: the red-cabbage lesson names a repeated pour of extract or of a test liquid, like the
// separating-mixtures lesson does for water, sand and salt.
import { getLesson } from '@/content'
import type { Step } from '@/content/types'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { evaluateStep, type CheckContext } from '@/features/rules/engine'
import { initialContents, pour, virtualSetup, type BenchContents } from '@/features/rules/reactions'

const lesson = getLesson('red-cabbage-ph')!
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
    materials: { cups: { count: 5, source: 'virtual' } },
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
const extract = (cup: string): [string, string] => ['extract', cup]

describe('red-cabbage-ph bench checks (P8-258)', () => {
  it('extract: an empty cup is named; one pour in each cup is not an amount problem', () => {
    expect(issue('prep-extract', bench())).toBe('extract-cupA')
    const all = bench(...['cupA', 'cupB', 'cupC', 'cupD', 'cupE'].map(extract))
    const ids = evaluateStep(step('prep-extract'), ctx(all)).results.filter(
      (r) => r.check.id.startsWith('extract-cup') && r.outcome === 'fail',
    )
    expect(ids).toEqual([])
  })
  it('extract: a second pour into a cup is named', () => {
    const b = bench(...['cupA', 'cupB', 'cupC', 'cupD', 'cupE'].map(extract), extract('cupC'))
    expect(issue('prep-extract', b)).toBe('extract-cupC')
  })
  it('test liquids: none is named, one pour is fine, a second is named', () => {
    const base = ['cupA', 'cupB', 'cupC', 'cupD', 'cupE'].map(extract)
    expect(issue('do-a', bench(...base))).toBe('liquid-cupA')
    expect(status('do-a', bench(...base, ['acid1', 'cupA']))).not.toBe('unsafe')
    expect(issue('do-a', bench(...base, ['acid1', 'cupA'], ['acid1', 'cupA']))).toBe('liquid-cupA')
    expect(issue('do-e', bench(...base, ['base2', 'cupE'], ['base2', 'cupE']))).toBe('liquid-cupE')
  })
})
