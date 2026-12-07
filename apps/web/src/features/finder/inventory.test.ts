import type { Material } from '@/content/types'
import { materialsFile } from '@/content'
import { buildInventory, inventoryCounts, MANUAL_COUNT, materialsForClass } from './inventory'

const m = (id: string, detectClasses: string[]): Material => ({
  id,
  name: { en: id },
  category: 'x',
  detectClasses,
  substitutes: [],
  virtual: false,
})
const materials = [
  m('container_clear', ['cup', 'wine glass']),
  m('bottle', ['bottle']),
  m('vinegar', []),
]

describe('buildInventory', () => {
  it('maps detector classes to material ids and sums counts', () => {
    const inv = buildInventory(
      new Map([
        ['cup', 3],
        ['wine glass', 1],
      ]),
      materials,
    )
    expect(inv.get('container_clear')).toEqual({
      materialId: 'container_clear',
      count: 4,
      source: 'detected',
    })
    expect(inv.has('bottle')).toBe(false)
  })

  it('applies manual additions and removals (manual wins)', () => {
    const inv = buildInventory(new Map([['bottle', 1]]), materials, {
      added: ['vinegar'],
      removed: ['bottle'],
    })
    expect(inv.has('bottle')).toBe(false)
    expect(inv.get('vinegar')?.source).toBe('manual')
  })

  it('takes a count the group fixed by hand as it is, and 0 removes the item (P8-94)', () => {
    const inv = buildInventory(new Map([['cup', 3]]), materials, {
      added: [],
      removed: [],
      counts: { container_clear: 2, bottle: 0 },
    })
    expect(inv.get('container_clear')).toEqual({
      materialId: 'container_clear',
      count: 2,
      source: 'counted',
    })
    expect(inventoryCounts(inv).get('container_clear')).toBe(2)
    expect(
      buildInventory(new Map([['cup', 3]]), materials, {
        added: [],
        removed: [],
        counts: { container_clear: 0 },
      }).has('container_clear'),
    ).toBe(false)
  })

  it('finds materials for a detector class', () => {
    expect(materialsForClass('cup', materials).map((x) => x.id)).toEqual(['container_clear'])
  })
})

describe('inventoryCounts', () => {
  it('keeps camera counts and treats hand-ticked items as enough', () => {
    const inv = buildInventory(new Map([['cup', 3]]), materialsFile.materials, {
      added: ['vinegar'],
      removed: [],
    })
    const counts = inventoryCounts(inv)
    expect(counts.get('container_clear')).toBe(3)
    expect(counts.get('vinegar')).toBe(MANUAL_COUNT)
  })
})
