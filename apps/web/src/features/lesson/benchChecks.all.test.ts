// P8-267 (P8-237, P8-249): every lesson with a Virtual bench can be finished on the bench.
// Walk the full lesson in order, as a group would: on each step, pour what its bench checks
// ask for, from the sources that step offers, until each amount reaches its band. Then every
// bench check of the step must pass, and nothing may have gone over a band on the way. A
// lesson whose one pour overshoots its own band, or whose step offers no source for what it
// checks, fails here before a group gets stuck on it.
import { lessons } from '@/content'
import type { Check, Lesson, Step } from '@/content/types'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { evaluateCheck, type CheckContext } from '@/features/rules/engine'
import { initialContents, pour, virtualSetup, type BenchContents } from '@/features/rules/reactions'

type BenchCheck = Extract<Check, { type: 'bench' }>
const capacity = (item: string) => CATALOG[item as ItemId].capacityMl

function ctx(bench: BenchContents): CheckContext {
  return {
    materials: {},
    detectedClasses: new Set(),
    colors: {},
    completedSteps: new Set(),
    acknowledged: new Set(),
    selfReports: new Set(),
    bench,
  }
}

/** Sources a step offers: those limited to it, and those with no step list. */
function offered(lesson: Lesson, step: Step) {
  const setup = virtualSetup(lesson)
  return Object.entries(setup.sources).filter(([, s]) => !s.steps || s.steps.includes(step.id))
}

/**
 * Pour until the check's liquid reaches its band, from an offered source that adds it. When
 * none adds it directly (salt crystals need the filtrate in the dish, then the sun), make
 * one accepted pour that changes the vessel, each source at most once.
 */
function satisfy(lesson: Lesson, step: Step, check: BenchCheck, bench: BenchContents) {
  const setup = virtualSetup(lesson)
  const least = check.min ?? 1e-6
  const has = (b: BenchContents) => b[check.vessel]?.contents[check.liquid] ?? 0
  const sources = offered(lesson, step).filter(([, s]) => s.action !== 'stir')
  const enabled = new Set<string>()
  let b = bench
  for (let guard = 0; guard < 8 && has(b) < least; guard++) {
    const tries = sources.map(([id]) => ({
      id,
      out: pour(setup, b, { source: id, vessel: check.vessel }, capacity),
    }))
    const direct = tries.find((x) => x.out.ok && has(x.out.contents) > has(b))
    const enabling = tries.find(
      (x) =>
        x.out.ok &&
        !enabled.has(x.id) &&
        JSON.stringify(x.out.contents[check.vessel]) !== JSON.stringify(b[check.vessel]),
    )
    const pick = direct ?? enabling
    if (!pick || !pick.out.ok) break
    if (!direct) enabled.add(pick.id)
    b = pick.out.contents
  }
  if (check.stirred) {
    const stir = offered(lesson, step).find(([, s]) => s.action === 'stir')
    if (stir) {
      const out = pour(setup, b, { source: stir[0], vessel: check.vessel }, capacity)
      if (out.ok) b = out.contents
    }
  }
  return b
}

const virtualLessons = lessons.filter((l) => l.modes.includes('virtual') && l.virtual)

describe('every Virtual bench lesson can be finished on the bench (P8-267)', () => {
  it('covers the lessons with a bench', () => {
    expect(virtualLessons.map((l) => l.id).sort()).toEqual([
      'baking-soda-balloon',
      'red-cabbage-ph',
      'separating-mixtures',
      'starch-iodine-test',
    ])
  })

  for (const lesson of virtualLessons)
    it(`${lesson.id}: each step's bench checks pass with the pours it offers`, () => {
      let bench = initialContents(virtualSetup(lesson))
      for (const step of lesson.stages.flatMap((s) => s.steps)) {
        const checks = step.checks.filter((c): c is BenchCheck => c.type === 'bench')
        for (const check of checks) bench = satisfy(lesson, step, check, bench)
        for (const check of checks)
          expect(evaluateCheck(check, ctx(bench)), `${lesson.id} › ${step.id} › ${check.id}`).toBe(
            'pass',
          )
      }
    })
})
