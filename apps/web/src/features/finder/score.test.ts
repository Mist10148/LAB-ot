import type { CatalogEntry, Material } from '@/content/types'
import { catalog, materialById, materialsFile } from '@/content'
import {
  availability,
  compareSuggestions,
  findExperiments,
  gradeFit,
  scoreExperiment,
  unlockSuggestions,
} from './score'
import { buildInventory, inventoryCounts } from './inventory'

const mat = (id: string, extra: Partial<Material> = {}): Material => ({
  id,
  name: { en: id },
  category: 'x',
  detectClasses: [],
  substitutes: [],
  virtual: false,
  ...extra,
})

const materials = new Map<string, Material>([
  ['cup', mat('cup', { substitutes: [{ id: 'bottle', quality: 0.8 }], virtual: true })],
  ['bottle', mat('bottle')],
  ['vinegar', mat('vinegar', { substitutes: [{ id: 'calamansi', quality: 0.8 }], virtual: true })],
  ['calamansi', mat('calamansi', { estimatedCostPHP: 20 })],
  ['balloon', mat('balloon', { substitutes: [{ id: 'bag', quality: 0.5 }], virtual: true })],
  ['bag', mat('bag', { estimatedCostPHP: 1 })],
  ['magnet', mat('magnet')],
])

const entry = (
  id: string,
  required: string[],
  extra: Partial<CatalogEntry> = {},
): CatalogEntry => ({
  id,
  title: { en: id },
  subject: 'chemistry',
  grades: [7],
  safety: 'S1',
  durationMinutes: 30,
  required,
  optional: [],
  competency: { en: '' },
  summary: { en: '' },
  hasLesson: false,
  ...extra,
})

describe('availability', () => {
  it('is 1 when the material is in the inventory', () => {
    expect(availability('cup', new Set(['cup']), materials)).toMatchObject({ a: 1, how: 'have' })
  })
  it('uses the best owned substitute', () => {
    expect(availability('cup', new Set(['bottle']), materials)).toMatchObject({
      a: 0.8,
      how: 'substitute',
      via: 'bottle',
    })
  })
  it('falls back to virtual with a cheap suggestion', () => {
    expect(availability('balloon', new Set(), materials)).toMatchObject({
      a: 0.3,
      how: 'virtual',
      suggestion: 'bag',
    })
  })
  it('is missing when there is no substitute and no virtual version', () => {
    expect(availability('magnet', new Set(), materials)).toMatchObject({ a: 0, how: 'missing' })
  })
})

describe('gradeFit', () => {
  it('rewards matching grades', () => {
    expect(gradeFit([7], 7)).toBe(1)
    expect(gradeFit([7], 8)).toBe(0.4)
    expect(gradeFit([7], 10)).toBe(0.1)
    expect(gradeFit([7])).toBe(0.7)
  })
})

describe('scoreExperiment tiers', () => {
  const e = entry('acid', ['cup', 'vinegar', 'balloon'])
  it('ready when everything is physically available (good substitutes count)', () => {
    const s = scoreExperiment(e, new Set(['bottle', 'calamansi', 'balloon']), materials)
    expect(s.tier).toBe('ready')
    expect(s.missing).toHaveLength(0)
    expect(s.coverage).toBeCloseTo((0.8 + 0.8 + 1) / 3)
  })
  it('B-52: a weak substitute (quality < 0.7) is "almost", not "ready"', () => {
    const s = scoreExperiment(e, new Set(['bottle', 'calamansi', 'bag']), materials)
    expect(s.tier).toBe('almost')
    expect(s.missing.map((m) => m.materialId)).toEqual(['balloon'])
  })
  it('almost when 1-2 items are missing', () => {
    expect(scoreExperiment(e, new Set(['cup', 'vinegar']), materials).tier).toBe('almost')
  })
  it('virtual when 3+ missing but all can be virtual', () => {
    expect(scoreExperiment(e, new Set(), materials).tier).toBe('virtual')
  })
  it('B-50: an empty table is never "almost ready"', () => {
    const two = entry('two', ['cup', 'balloon'])
    expect(scoreExperiment(two, new Set(), materials).tier).toBe('virtual')
  })
  it('hidden when an unobtainable item is missing among many', () => {
    const hard = entry('mag', ['magnet', 'cup', 'vinegar', 'balloon'])
    expect(scoreExperiment(hard, new Set(), materials).tier).toBe('hidden')
  })
  it('hides S2 experiments when only S1 is allowed', () => {
    const s2 = entry('hot', ['cup'], { safety: 'S2' })
    expect(scoreExperiment(s2, new Set(['cup']), materials, { maxSafety: 'S1' }).tier).toBe(
      'hidden',
    )
  })
  it('hides far-off grades when strict', () => {
    expect(
      scoreExperiment(e, new Set(['cup', 'vinegar', 'balloon']), materials, {
        grade: 4,
        strictGrade: true,
      }).tier,
    ).toBe('hidden')
  })
})

describe('findExperiments', () => {
  it('orders ready before almost before virtual, then by score', () => {
    const list = findExperiments(
      [
        entry('v', ['cup', 'vinegar', 'balloon']),
        entry('a', ['cup', 'balloon']),
        entry('r', ['cup']),
      ],
      new Set(['cup']),
      materials,
    )
    expect(list.map((s) => [s.entry.id, s.tier])).toEqual([
      ['r', 'ready'],
      ['a', 'almost'],
      ['v', 'almost'],
    ])
  })

  it('suggests red cabbage as ready for a typical improvised table', () => {
    const inv = buildInventory(new Map([['cup', 5]]), materialsFile.materials, {
      added: ['red_cabbage', 'vinegar', 'baking_soda', 'water'],
      removed: [],
    })
    const list = findExperiments(catalog, inventoryCounts(inv), materialById, { grade: 7 })
    const cabbage = list.find((s) => s.entry.id === 'red-cabbage-ph')!
    expect(cabbage.tier).toBe('ready')
    expect(list[0].tier).toBe('ready')
  })
})

describe('quantities and roles', () => {
  it('B-51: counts what the experiment needs (3 of 5 cups is partial)', () => {
    const five = entry('five', ['cup'], { quantities: { cup: 5 } })
    const s = scoreExperiment(five, new Map([['cup', 3]]), materials)
    expect(s.tier).toBe('almost')
    expect(s.required[0]).toMatchObject({ how: 'partial', count: 3, need: 5, a: 0.6 })
    expect(scoreExperiment(five, new Map([['cup', 5]]), materials).tier).toBe('ready')
  })
  it('B-92: one substitute does not cover a quantity (1 bottle is not 5 cups)', () => {
    const five = entry('five', ['cup'], { quantities: { cup: 5 } })
    const one = scoreExperiment(five, new Map([['bottle', 1]]), materials)
    expect(one.tier).not.toBe('ready')
    expect(one.required[0]).toMatchObject({ how: 'partial', via: 'bottle', count: 1, need: 5 })
    expect(one.required[0].a).toBeCloseTo(0.16)
    const enough = scoreExperiment(five, new Map([['bottle', 5]]), materials)
    expect(enough.required[0]).toMatchObject({ how: 'substitute', via: 'bottle' })
    expect(enough.tier).toBe('ready')
  })
  it('B-53: one item fills one role only', () => {
    // A bottle can stand in for the cup, but not also be the bottle itself.
    const both = entry('both', ['bottle', 'cup'])
    const s = scoreExperiment(both, new Set(['bottle']), materials)
    expect(s.required.map((r) => r.how)).toEqual(['have', 'virtual'])
  })
  it("uses an experiment's own substitutes before the general ones", () => {
    const own = entry('own', ['magnet'], { substitutes: { magnet: [{ id: 'bag', quality: 0.9 }] } })
    expect(scoreExperiment(own, new Set(['bag']), materials).tier).toBe('ready')
    expect(scoreExperiment(entry('gen', ['magnet']), new Set(['bag']), materials).tier).not.toBe(
      'ready',
    )
  })
})

describe('gradeFit bands (B-54)', () => {
  it('gives 0.7 inside the band and 0.4 one grade outside it', () => {
    expect(gradeFit([7, 10], 8)).toBe(0.7)
    expect(gradeFit([7, 10], 11)).toBe(0.4)
    expect(gradeFit([7, 10], 4)).toBe(0.1)
  })
})

describe('compareSuggestions (B-55)', () => {
  it('is a consistent order for near-ties', () => {
    const list = ['x', 'y', 'z'].map((id, i) =>
      scoreExperiment(entry(id, ['cup'], { hasLesson: i === 1 }), new Set(['cup']), materials),
    )
    const once = [...list].sort(compareSuggestions).map((s) => s.entry.id)
    const twice = [...list]
      .reverse()
      .sort(compareSuggestions)
      .map((s) => s.entry.id)
    expect(once).toEqual(twice)
    expect(once[0]).toBe('y') // the one with a guided lesson
  })
})

describe('unlockSuggestions', () => {
  it('names the single item that makes the most experiments ready', () => {
    const list = [
      entry('a', ['cup', 'vinegar']),
      entry('b', ['vinegar']),
      entry('c', ['cup', 'magnet']),
    ]
    const out = unlockSuggestions(list, new Set(['cup']), materials)
    expect(out[0]).toMatchObject({ materialId: 'vinegar', ready: ['a', 'b'] })
    expect(out.find((u) => u.materialId === 'magnet')?.ready).toEqual(['c'])
  })
})
