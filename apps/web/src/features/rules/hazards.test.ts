import { hazardsFile, materialById, materialsFile } from '@/content'
import { checkCombos, hazardsSeen, matchSide } from './hazards'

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

describe('hazardsSeen (P8-158)', () => {
  const forbidden = [{ detectClass: 'bleach_bottle', hazard: 'bleach' }, { detectClass: 'odd' }]
  it('turns a counted bleach bottle into the bleach hazard', () => {
    expect(hazardsSeen(new Map([['bleach_bottle', 1]]), forbidden)).toEqual(['bleach'])
  })
  it('ignores items not seen and entries with no hazard id', () => {
    expect(
      hazardsSeen(
        new Map([
          ['odd', 2],
          ['cup', 1],
        ]),
        forbidden,
      ),
    ).toEqual([])
  })
  it('the shipped bleach bottle names a real hazard, so the safety card shows it', () => {
    const seen = hazardsSeen(new Map([['bleach_bottle', 1]]), materialsFile.forbidden)
    expect(checkCombos([...seen, 'vinegar']).pairs.length).toBeGreaterThan(0)
  })
})
