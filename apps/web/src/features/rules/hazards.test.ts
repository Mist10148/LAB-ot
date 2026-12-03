import { hazardsFile, materialById } from '@/content'
import { checkCombos, matchSide } from './hazards'

describe('dangerous combinations', () => {
  it('flags bleach with any acid material (vinegar, calamansi)', () => {
    const r = checkCombos(['bleach', 'vinegar', 'container_clear'])
    expect(r.hazards.map((h) => h.id)).toEqual(['bleach'])
    expect(r.pairs.map((p) => p.pair.id)).toEqual(['bleach-acid'])
    expect(checkCombos(['citrus', 'bleach']).pairs[0]).toMatchObject({ a: 'bleach', b: 'citrus' })
  })

  it('flags hazard pairs and lists each pair once', () => {
    const r = checkCombos(['bleach', 'ammonia_cleaner', 'rubbing_alcohol', 'vinegar', 'citrus'])
    expect(r.pairs.map((p) => p.pair.id).sort()).toEqual([
      'bleach-acid',
      'bleach-alcohol',
      'bleach-ammonia',
    ])
  })

  it('reports nothing for the safe library materials alone', () => {
    const all = [...materialById.keys()]
    expect(checkCombos(all)).toEqual({ hazards: [], pairs: [] })
  })

  it('matches category sides against material categories', () => {
    expect(matchSide('category:acid', ['vinegar', 'water', 'citrus'])).toEqual([
      'vinegar',
      'citrus',
    ])
  })

  it('data: every pair side is a hazard, a material, or a material category', () => {
    const hazardIds = new Set(hazardsFile.hazards.map((h) => h.id))
    const cats = new Set([...materialById.values()].map((m) => m.category))
    for (const p of hazardsFile.pairs)
      for (const side of [p.a, p.b]) {
        const ok = side.startsWith('category:')
          ? cats.has(side.slice(9) as never)
          : hazardIds.has(side) || materialById.has(side)
        expect(ok, `${p.id}: ${side}`).toBe(true)
      }
  })

  it('data: no hazard is also a library material', () => {
    for (const h of hazardsFile.hazards) expect(materialById.has(h.id)).toBe(false)
  })
})
