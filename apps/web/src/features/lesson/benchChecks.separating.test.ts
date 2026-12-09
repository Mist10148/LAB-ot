// P8-231: in Virtual, the separating-mixtures steps pass only when the bench shows it,
// however many boxes are ticked.
import { getLesson } from '@/content'
import type { Step } from '@/content/types'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { evaluateStep, type CheckContext } from '@/features/rules/engine'
import { initialContents, pour, virtualSetup, type BenchContents } from '@/features/rules/reactions'

const lesson = getLesson('separating-mixtures')!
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

/** Everything but the bench is satisfied: boxes ticked, notes accepted, earlier steps done. */
function ctx(b: BenchContents): CheckContext {
  const checks = steps.flatMap((s) => s.checks)
  return {
    materials: { cups: { count: 2, source: 'virtual' } },
    detectedClasses: new Set(),
    colors: {},
    completedSteps: new Set(steps.map((s) => s.id)),
    acknowledged: new Set(checks.flatMap((c) => (c.type === 'ack' ? [c.safetyNote] : []))),
    selfReports: new Set(checks.filter((c) => c.type === 'self_report').map((c) => c.id)),
    bench: b,
  }
}
const mixed: [string, string][] = [
  ['water', 'cupA'],
  ['sand', 'cupA'],
  ['salt', 'cupA'],
  ['stir', 'cupA'],
]
const filtered: [string, string][] = [...mixed, ['decant', 'cupB']]
const evaporated: [string, string][] = [...filtered, ['filtrate', 'dish'], ['sun', 'dish']]
const issue = (id: string, b: BenchContents) => evaluateStep(step(id), ctx(b)).firstIssue?.id

describe('separating-mixtures bench checks (P8-231)', () => {
  it('make the mixture: nothing poured is not correct, even with every box ticked', () => {
    expect(evaluateStep(step('prep-mix'), ctx(bench())).status).toBe('not_yet')
    expect(issue('prep-mix', bench())).toBe('mix-water')
    expect(issue('prep-mix', bench(['water', 'cupA']))).toBe('mix-sand')
    expect(issue('prep-mix', bench(['water', 'cupA'], ['sand', 'cupA']))).toBe('mix-salt')
    // All three in but not stirred: the step still waits for the stir (P8-256).
    const unstirred = bench(['water', 'cupA'], ['sand', 'cupA'], ['salt', 'cupA'])
    expect(issue('prep-mix', unstirred)).toBe('mix-stir')
    expect(evaluateStep(step('prep-mix'), ctx(unstirred)).status).toBe('not_yet')
    expect(evaluateStep(step('prep-mix'), ctx(bench(...mixed))).status).toBe('correct')
  })

  it('make the mixture: a second spoonful of sand or salt is caught too (P8-254)', () => {
    const twoSand = bench(['water', 'cupA'], ['sand', 'cupA'], ['sand', 'cupA'], ['salt', 'cupA'])
    expect(issue('prep-mix', twoSand)).toBe('mix-sand')
    const twoSalt = bench(['water', 'cupA'], ['sand', 'cupA'], ['salt', 'cupA'], ['salt', 'cupA'])
    expect(issue('prep-mix', twoSalt)).toBe('mix-salt')
  })

  it('stirring needs something in the cup, and more going in undoes it (P8-256)', () => {
    // Nothing in the cup: the stir is refused and nothing is marked.
    const empty = bench(['stir', 'cupA'])
    expect(empty.cupA?.stirred).toBeUndefined()
    // Stirred, then a second spoonful of salt goes in: it must be stirred again.
    const again = bench(...mixed, ['salt', 'cupA'])
    expect(again.cupA?.stirred).toBeUndefined()
    expect(issue('prep-mix', again)).toBe('mix-salt')
    // Stirring changes no amount.
    const before = bench(['water', 'cupA'])
    const after = bench(['water', 'cupA'], ['stir', 'cupA'])
    expect(after.cupA?.contents).toEqual(before.cupA?.contents)
    expect(after.cupA?.stirred).toBe(true)
  })

  it('make the mixture: too much water is caught', () => {
    const tooMuch = bench(['water', 'cupA'], ['water', 'cupA'], ['sand', 'cupA'], ['salt', 'cupA'])
    expect(issue('prep-mix', tooMuch)).toBe('mix-water')
  })

  it('settle: needs the sand and water in Cup A', () => {
    expect(issue('do-settle', bench())).toBe('settle-sand')
    expect(evaluateStep(step('do-settle'), ctx(bench(...mixed))).status).toBe('correct')
  })

  it('filter: nothing decanted fails with a hint, a decant passes', () => {
    expect(issue('do-filter', bench(...mixed))).toBe('filter-water')
    expect(evaluateStep(step('do-filter'), ctx(bench(...filtered))).status).toBe('correct')
  })

  it('filter: sand in Cup B, or none left in Cup A, is caught', () => {
    const sandInB: BenchContents = bench(...filtered)
    sandInB.cupB = { ...sandInB.cupB, contents: { ...sandInB.cupB.contents, sand: 3 } }
    expect(issue('do-filter', sandInB)).toBe('filter-no-sand')
    const noSandLeft: BenchContents = bench(...filtered)
    noSandLeft.cupA = { ...noSandLeft.cupA, contents: {} }
    expect(issue('do-filter', noSandLeft)).toBe('filter-sand-left')
  })

  it('evaporate: a dish with filtrate but no sun is not done; with the sun it is', () => {
    expect(issue('do-evaporate', bench(...filtered, ['filtrate', 'dish']))).toBe('evap-crystals')
    expect(evaluateStep(step('do-evaporate'), ctx(bench(...evaporated))).status).toBe('correct')
  })

  it('steps without a bench check are unchanged', () => {
    expect(evaluateStep(step('observe-results'), ctx(bench())).status).toBe('correct')
  })

  it('outside Virtual (no bench), the ticked boxes decide as before', () => {
    const c = ctx(bench())
    delete c.bench
    expect(evaluateStep(step('prep-mix'), c).status).toBe('correct')
  })
})
