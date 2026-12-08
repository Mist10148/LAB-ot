// P7-29: a checked drawing is shown on the bench with the lesson's own actions, and only
// when this step's drawing passes its check now.
import { describe, expect, it } from 'vitest'
import { getLesson } from '@/content'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { emptyProgress } from '@/features/lesson/session'
import {
  initialContents,
  pour,
  virtualSetup,
  type BenchContents,
  type ReactionEvent,
} from '@/features/rules/reactions'
import { benchPlan } from './benchReplay'
import { evaporateSetup, filterClothOnly, filterWithFunnel } from './setupFixtures'
import { withPaperCheck } from './stepResult'

const mixtures = getLesson('separating-mixtures')!
const step = (id: string) => mixtures.stages.flatMap((s) => s.steps).find((s) => s.id === id)!
const capacity = (item: string) => CATALOG[item as ItemId].capacityMl

describe('benchPlan (P7-29)', () => {
  it('plans the lesson’s own pours for a passed filtering drawing', () => {
    const p = withPaperCheck(emptyProgress(), mixtures, step('do-filter'), filterWithFunnel())!
    expect(benchPlan(mixtures, 'do-filter', p)).toEqual({
      stepId: 'do-filter',
      actions: [{ source: 'decant', vessel: 'cupB' }],
    })
    const cloth = withPaperCheck(emptyProgress(), mixtures, step('do-filter'), filterClothOnly())!
    expect(benchPlan(mixtures, 'do-filter', cloth)?.actions).toHaveLength(1)
  })

  it('plans the dish and the sun for a passed evaporating drawing', () => {
    const p = withPaperCheck(emptyProgress(), mixtures, step('do-evaporate'), evaporateSetup())!
    expect(benchPlan(mixtures, 'do-evaporate', p)?.actions).toEqual([
      { source: 'filtrate', vessel: 'dish' },
      { source: 'sun', vessel: 'dish' },
    ])
  })

  it('plans nothing for a failed, unchecked or missing drawing', () => {
    const bad = filterClothOnly()
    bad.relations = bad.relations.filter((r) => r.type !== 'flow')
    const failed = withPaperCheck(emptyProgress(), mixtures, step('do-filter'), bad)!
    expect(benchPlan(mixtures, 'do-filter', failed)).toBeNull()
    const unsure = filterWithFunnel()
    unsure.apparatus[0].unsure = true
    const unreviewed = withPaperCheck(emptyProgress(), mixtures, step('do-filter'), unsure)!
    expect(benchPlan(mixtures, 'do-filter', unreviewed)).toBeNull()
    expect(benchPlan(mixtures, 'do-filter', emptyProgress())).toBeNull()
  })

  it('a filtering drawing never plans the evaporating step, or the other way round', () => {
    const f = withPaperCheck(emptyProgress(), mixtures, step('do-filter'), filterWithFunnel())!
    expect(benchPlan(mixtures, 'do-evaporate', f)).toBeNull()
    const e = withPaperCheck(emptyProgress(), mixtures, step('do-evaporate'), evaporateSetup())!
    expect(benchPlan(mixtures, 'do-filter', e)).toBeNull()
  })

  it('plans nothing at steps with no drawable setup, or for another lesson', () => {
    const f = withPaperCheck(emptyProgress(), mixtures, step('do-filter'), filterWithFunnel())!
    expect(benchPlan(mixtures, 'prep-mix', f)).toBeNull()
    const cabbage = getLesson('red-cabbage-ph')!
    expect(benchPlan(cabbage, 'do-a', f)).toBeNull()
  })

  it('runs through the reaction engine to the same result as pouring by hand', () => {
    const setup = virtualSetup(mixtures)
    let contents: BenchContents = initialContents(setup)
    const events: ReactionEvent[] = []
    const run = (source: string, vessel: string) => {
      const out = pour(setup, contents, { source, vessel }, capacity)
      expect(out.ok).toBe(true)
      if (out.ok) {
        contents = out.contents
        events.push(out.event)
      }
    }
    for (const [s, v] of [
      ['water', 'cupA'],
      ['sand', 'cupA'],
      ['salt', 'cupA'],
    ])
      run(s, v)
    const f = withPaperCheck(emptyProgress(), mixtures, step('do-filter'), filterWithFunnel())!
    for (const a of benchPlan(mixtures, 'do-filter', f)!.actions) run(a.source, a.vessel)
    const e = withPaperCheck(emptyProgress(), mixtures, step('do-evaporate'), evaporateSetup())!
    for (const a of benchPlan(mixtures, 'do-evaporate', e)!.actions) run(a.source, a.vessel)
    expect(contents.cupA.contents).toEqual({ sand: 5 })
    expect(contents.cupB.state).toBe('salt_water')
    expect(contents.dish).toMatchObject({ state: 'salt_crystals', contents: { salt_crystals: 1 } })
    expect(events[events.length - 1]).toMatchObject({ action: 'sun', effects: ['evaporate'] })
  })
})
