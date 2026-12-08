import { describe, expect, it } from 'vitest'
import { materialsFile } from '@/content'
import { buildInventory } from '@/features/finder/inventory'
import { BENCH_CONTAINERS, CLASS_ITEMS, fitOnBench, scanToBench } from './scanToBench'
import { CATALOG } from './catalog'
import { SANDBOX_VESSELS } from '@/features/sandbox/shelf'

const { materials, forbidden } = materialsFile
const run = (
  tally: Record<string, number>,
  edits: Parameters<typeof buildInventory>[2] = { added: [], removed: [] },
) => {
  const t = new Map(Object.entries(tally))
  return scanToBench(t, buildInventory(t, materials, edits), materials, forbidden)
}

describe('the scan → bench table (P8-182)', () => {
  it('maps every class to a container the sandbox bench can hold', () => {
    const sandbox = new Set(SANDBOX_VESSELS.map((v) => v.item))
    for (const [cls, item] of Object.entries(CLASS_ITEMS)) {
      expect(CATALOG[item], cls).toBeDefined()
      expect(sandbox.has(item), cls).toBe(true)
    }
    for (const item of BENCH_CONTAINERS) expect(sandbox.has(item)).toBe(true)
  })
  it('every mapped class is one the scan can count (a material uses it)', () => {
    const used = new Set(materials.flatMap((m) => m.detectClasses))
    const unused = Object.keys(CLASS_ITEMS).filter((c) => !used.has(c))
    // Lab model classes without a material yet are fine only if they are lab_ classes.
    for (const c of unused) expect(c.startsWith('lab_'), c).toBe(true)
  })
})

describe('scanToBench (P8-182)', () => {
  it('three beakers become three beakers', () => {
    expect(run({ lab_beaker: 3 }).offer).toEqual([{ item: 'beaker', count: 3 }])
  })
  it('two bottles and one cup, in the bench order', () => {
    expect(run({ bottle: 2, cup: 1 }).offer).toEqual([
      { item: 'cup', count: 1 },
      { item: 'bottle', count: 2 },
    ])
  })
  it('one material, several kinds: each kind as the camera saw it', () => {
    // container_clear counts cups, beakers and jars.
    expect(run({ cup: 2, lab_beaker: 1, jar: 1 }).offer).toEqual([
      { item: 'cup', count: 2 },
      { item: 'beaker', count: 1 },
      { item: 'jar', count: 1 },
    ])
  })
  it('lists what the bench cannot hold yet', () => {
    const r = run({ spoon: 2, bowl: 1, cup: 1 })
    expect(r.offer).toEqual([{ item: 'cup', count: 1 }])
    expect(r.notYet).toEqual(
      expect.arrayContaining([
        { materialId: 'spoon', count: 2 },
        { materialId: 'bowl', count: 1 },
      ]),
    )
  })
  it('the group’s edits win: removed is not offered, a set count is used, a hand-added item counts once', () => {
    expect(run({ bottle: 2 }, { added: [], removed: ['bottle'] }).offer).toEqual([])
    expect(run({ bottle: 2 }, { added: [], removed: [], counts: { bottle: 4 } }).offer).toEqual([
      { item: 'bottle', count: 4 },
    ])
    expect(run({}, { added: ['bottle'], removed: [] }).offer).toEqual([
      { item: 'bottle', count: 1 },
    ])
    // A hand-added clear container is a cup (the material's own bench item).
    expect(run({}, { added: ['container_clear'], removed: [] }).offer).toEqual([
      { item: 'cup', count: 1 },
    ])
  })
  it('nothing confirmed, nothing offered', () => {
    expect(run({})).toEqual({ offer: [], notYet: [], hazards: [] })
  })
})

describe('the hazard block (P8-183)', () => {
  it('a bleach bottle on the table blocks the whole offer', () => {
    const r = run({ bleach_bottle: 1, cup: 2 })
    expect(r.hazards).toEqual(['bleach'])
    expect(r.offer).toEqual([])
  })
  it('the bleach bottle itself is never a bottle on the bench', () => {
    expect(CLASS_ITEMS.bleach_bottle).toBeUndefined()
  })
})

describe('fitOnBench (P8-184)', () => {
  const offer = [
    { item: 'cup' as const, count: 2 },
    { item: 'bottle' as const, count: 3 },
  ]
  it('takes in order up to the room left; the rest waits', () => {
    expect(fitOnBench(offer, 3)).toEqual({
      now: [
        { item: 'cup', count: 2 },
        { item: 'bottle', count: 1 },
      ],
      later: [{ item: 'bottle', count: 2 }],
    })
  })
  it('all of it when there is room, none when the bench is full', () => {
    expect(fitOnBench(offer, 6).later).toEqual([])
    expect(fitOnBench(offer, 0)).toEqual({ now: [], later: offer })
    expect(fitOnBench(offer, -1).now).toEqual([])
  })
})
