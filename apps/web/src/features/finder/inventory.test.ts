import type { Material } from '@/content/types'
import { buildInventory, materialsForClass } from './inventory'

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

  it('finds materials for a detector class', () => {
    expect(materialsForClass('cup', materials).map((x) => x.id)).toEqual(['container_clear'])
  })
})
