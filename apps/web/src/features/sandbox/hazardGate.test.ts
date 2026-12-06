import { hazardsFile, lessons, materialById } from '@/content'
import { buildSandboxTable, hazardLiquid } from './table'
import { checkPour, checkSandboxPour, checkTable, idOfLiquid } from './hazardGate'

const table = buildSandboxTable(lessons, hazardsFile.hazards)
const hazardIds = new Set(hazardsFile.hazards.map((h) => h.id))

/** Every id a pair side names: a hazard, a material, or each material of a category. */
function sideIds(side: string): string[] {
  if (side.startsWith('category:')) {
    const cat = side.slice('category:'.length)
    return [...materialById.values()].filter((m) => m.category === cat).map((m) => m.id)
  }
  return [side]
}

/** Bench liquids for an id (hazards and materials with a sandbox liquid). */
function liquidsFor(id: string): string[] {
  if (hazardIds.has(id)) return [hazardLiquid(id)]
  return Object.values(table.sources)
    .filter((s) => s.materialId === id)
    .map((s) => s.liquid)
}

describe('sandbox hazard gate (P8-65)', () => {
  it.each(hazardsFile.pairs.map((p) => [p.id, p] as const))(
    'blocks %s in the Virtual sandbox, either way round, and says why',
    (_id, pair) => {
      let tried = 0
      for (const a of sideIds(pair.a))
        for (const b of sideIds(pair.b))
          for (const la of liquidsFor(a))
            for (const lb of liquidsFor(b)) {
              if (la === lb) continue
              tried++
              for (const [first, second] of [
                [la, lb],
                [lb, la],
              ]) {
                const check = checkSandboxPour({ [first]: 5 }, second)
                expect(check.ok, `${first} then ${second}`).toBe(false)
                if (!check.ok && check.reason === 'never_mix') {
                  expect(check.warning.pair.id).toBe(pair.id)
                  expect(check.warning.pair.why.en.length).toBeGreaterThan(10)
                }
                expect(checkPour({ [first]: 5 }, second)?.pair.id).toBe(pair.id)
              }
            }
      expect(tried, `no bench liquids for ${pair.id}`).toBeGreaterThan(0)
    },
  )

  it.each(hazardsFile.pairs.map((p) => [p.id, p] as const))(
    'gives a stop warning for %s in the Real lab, for every material it names',
    (_id, pair) => {
      for (const a of sideIds(pair.a))
        for (const b of sideIds(pair.b)) {
          if (a === b) continue
          const found = checkTable([a, b, 'water'])
          expect(
            found.some((w) => w.pair.id === pair.id),
            `${a} + ${b}`,
          ).toBe(true)
        }
    },
  )

  it('lets safe pairs and lesson mixes through', () => {
    for (const p of hazardsFile.safePairs) {
      for (const la of liquidsFor(p.a))
        for (const lb of liquidsFor(p.b))
          expect(checkSandboxPour({ [la]: 5 }, lb)).toEqual({ ok: true })
    }
    expect(checkSandboxPour({ cabbage_extract: 45 }, 'vinegar')).toEqual({ ok: true })
    expect(checkSandboxPour({}, 'vinegar')).toEqual({ ok: true })
  })

  it('keeps a household chemical alone in its own cup', () => {
    expect(checkSandboxPour({}, hazardLiquid('bleach'))).toEqual({ ok: true })
    expect(checkSandboxPour({ [hazardLiquid('bleach')]: 5 }, hazardLiquid('bleach'))).toEqual({
      ok: true,
    })
    expect(checkSandboxPour({ water: 5 }, hazardLiquid('hydrogen_peroxide'))).toEqual({
      ok: false,
      reason: 'keep_alone',
    })
    expect(checkSandboxPour({ [hazardLiquid('ammonia_cleaner')]: 5 }, 'water')).toEqual({
      ok: false,
      reason: 'keep_alone',
    })
  })

  it('ignores an empty cup and maps liquids to their materials', () => {
    expect(checkPour({ vinegar: 0 }, hazardLiquid('bleach'))).toBeNull()
    expect(idOfLiquid('calamansi')).toBe('citrus')
    expect(idOfLiquid(hazardLiquid('bleach'))).toBe('bleach')
  })
})
