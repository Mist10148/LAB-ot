import type { CatalogEntry, Material } from '@/content/types'
import { catalog, materialById, materialsFile } from '@/content'
import { availability, findExperiments, gradeFit, scoreExperiment } from './score'
import { buildInventory } from './inventory'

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
  it('ready when everything is physically available (substitutes count)', () => {
    const s = scoreExperiment(e, new Set(['bottle', 'calamansi', 'bag']), materials)
    expect(s.tier).toBe('ready')
    expect(s.missing).toHaveLength(0)
    expect(s.coverage).toBeCloseTo((0.8 + 0.8 + 0.5) / 3)
  })
  it('almost when 1-2 items are missing', () => {
    expect(scoreExperiment(e, new Set(['cup', 'vinegar']), materials).tier).toBe('almost')
  })
  it('virtual when 3+ missing but all can be virtual', () => {
    expect(scoreExperiment(e, new Set(), materials).tier).toBe('virtual')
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
    const list = findExperiments(catalog, new Set(inv.keys()), materialById, { grade: 7 })
    const cabbage = list.find((s) => s.entry.id === 'red-cabbage-ph')!
    expect(cabbage.tier).toBe('ready')
    expect(list[0].tier).toBe('ready')
  })
})
