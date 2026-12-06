import { catalog, hazardsFile, lessons } from '@/content'
import type { ItemId } from '@/features/bench/catalog'
import { addSource, addVessel, emptySandbox, pourSandbox, type SandboxState } from './bench'
import { buildCandidates, guessExperiment, touchedMaterials, MIN_CONFIDENCE } from './guess'
import { buildSandboxTable } from './table'

const table = buildSandboxTable(lessons, hazardsFile.hazards)
const candidates = buildCandidates(catalog, lessons)
const guess = (s: SandboxState) => guessExperiment(s.log, candidates, lessons, table)

/** A scripted session: containers, then pours "liquid>vessel". */
function play(
  items: (ItemId | 'bottleBalloon')[],
  pours: string[],
  start = emptySandbox('virtual'),
) {
  let s = start
  for (const i of items)
    s = (i === 'bottleBalloon' ? addVessel(s, 'bottle', true) : addVessel(s, i, false)) ?? s
  for (const p of pours) {
    const [liquid, vessel] = p.split('>')
    s = addSource(s, liquid) ?? s
    const r = pourSandbox(s, table, liquid, vessel)
    s = r.state
  }
  return s
}

describe('guessExperiment (P8-71)', () => {
  it('makes no guess from an empty log or a single pour', () => {
    expect(guess(emptySandbox('virtual'))).toBeNull()
    expect(guess(play(['cup'], ['vinegar>v1']))).toBeNull()
  })

  it('makes no guess while the student is only looking around', () => {
    // Water into two cups: nothing points anywhere yet.
    expect(guess(play(['cup', 'cup'], ['water>v1', 'water>v2']))).toBeNull()
  })

  it('stays quiet on weak evidence, then recognises the red-cabbage test once it is clear', () => {
    // Extract in one cup and water in another: one lesson reaction, not enough yet.
    const early = play(['cup', 'cup'], ['cabbage_extract>v1', 'water>v2'])
    expect(guess(early)).toBeNull()
    const clear = play(
      ['cup', 'cup'],
      ['cabbage_extract>v1', 'vinegar>v1', 'cabbage_extract>v2', 'baking_soda_solution>v2'],
    )
    const g = guess(clear)!
    expect(g).toMatchObject({ experimentId: 'red-cabbage-ph', lessonId: 'red-cabbage-ph' })
    expect(g.confidence).toBeGreaterThanOrEqual(MIN_CONFIDENCE)
    // The next useful step is a reaction of the lesson not seen yet, from the shelf.
    expect(g.nextStep.kind).toBe('reaction')
    if (g.nextStep.kind === 'reaction') {
      expect(g.nextStep.needs).toEqual(['cabbage_extract'])
      expect(['calamansi', 'water', 'soapy_water']).toContain(g.nextStep.adds)
    }
  })

  it('recognises the balloon test from vinegar and baking soda in a bottle with a balloon', () => {
    const s = play(['bottleBalloon'], ['vinegar>v1', 'baking_soda_powder>v1'])
    expect(s.contents.v1.inflated).toBe(true)
    expect(guess(s)).toMatchObject({ experimentId: 'baking-soda-balloon' })
  })

  it('recognises the starch test from iodine in rice water', () => {
    const s = play(['cup', 'cup'], ['chalk>v1', 'iodine>v1', 'water>v2', 'iodine>v2'])
    expect(guess(s)).toMatchObject({ experimentId: 'starch-iodine-test' })
  })

  it('changes a wrong guess when the evidence shifts', () => {
    // Vinegar and baking soda in a cup first looks like the balloon test …
    let s = play(['cup'], ['vinegar>v1', 'baking_soda_powder>v1'])
    expect(guess(s)?.experimentId).toBe('baking-soda-balloon')
    // … then extract with an acid, a base and soap in new cups is clearly the indicator.
    s = play(
      ['cup', 'cup', 'cup', 'cup'],
      [
        'water>v5',
        'cabbage_extract>v2',
        'calamansi>v2',
        'cabbage_extract>v3',
        'baking_soda_solution>v3',
        'cabbage_extract>v4',
        'soapy_water>v4',
      ],
      s,
    )
    expect(guess(s)?.experimentId).toBe('red-cabbage-ph')
  })

  it('makes no guess on a near tie between two experiments', () => {
    // A fizz in a cup and three indicator colours: both lessons fit, neither leads by 0.15.
    const s = play(
      ['cup', 'cup', 'cup', 'cup'],
      [
        'vinegar>v1',
        'baking_soda_powder>v1',
        'cabbage_extract>v2',
        'calamansi>v2',
        'cabbage_extract>v3',
        'baking_soda_solution>v3',
        'cabbage_extract>v4',
        'soapy_water>v4',
      ],
    )
    expect(guess(s)).toBeNull()
  })

  it('suggests the guided lesson once every reaction the data knows was seen', () => {
    const s = play(['bottleBalloon'], ['vinegar>v1', 'baking_soda_powder>v1'])
    const g = guess(s)!
    // The balloon lesson's only reaction fired; its required balloon and bottle are there.
    expect(g.nextStep).toEqual({ kind: 'done' })
  })

  it('counts containers and scanned items as touched, but not removed or blocked ones', () => {
    const touched = touchedMaterials([
      { t: 0, kind: 'add', id: 'cup' },
      { t: 0, kind: 'add', id: 'bottle', balloon: true },
      { t: 0, kind: 'scan', id: 'magnet' },
      { t: 0, kind: 'blocked', id: 'bleach', liquid: 'hazard_bleach' },
      { t: 0, kind: 'pour', liquid: 'calamansi' },
    ])
    expect(touched.has('container_clear')).toBe(true)
    expect(touched.has('balloon')).toBe(true)
    expect(touched.has('magnet')).toBe(true)
    expect(touched.has('citrus')).toBe(true)
    expect(touched.has('bleach')).toBe(false)
  })

  it('gives the same answer for the same log', () => {
    const s = play(['bottleBalloon'], ['vinegar>v1', 'baking_soda_powder>v1'])
    expect(guess(s)).toEqual(guess(s))
  })
})
