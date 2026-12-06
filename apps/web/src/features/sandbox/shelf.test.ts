import { almanac, catalog, hazardsFile, lessons, materialById, materialsFile } from '@/content'
import { buildCard } from './card'
import { adultAccess, adultMaterials } from './safety'
import { buildShelf, searchShelf } from './shelf'
import { buildSandboxTable } from './table'

const table = buildSandboxTable(lessons, hazardsFile.hazards)
const shelf = buildShelf(table, materialsFile.materials, hazardsFile.hazards, {
  en: 'Balloon',
  fil: 'Lobo',
})
const adult = adultMaterials(lessons, catalog, materialById)
const data = { materials: materialById, almanac, lessons, catalog, hazards: hazardsFile, adult }

describe('sandbox safety levels and the adult rule', () => {
  it('needs an adult for the cabbage extract and the iodine only (from S2 teacher-only steps)', () => {
    expect([...adult].sort()).toEqual(['povidone_iodine', 'red_cabbage'])
  })
  it('lets the class supervision setting decide in a class, and asks a student alone', () => {
    expect(adultAccess({ inClass: true, teacherSupervision: true, answer: null })).toBe('allowed')
    expect(adultAccess({ inClass: true, teacherSupervision: false, answer: 'yes' })).toBe('blocked')
    expect(adultAccess({ inClass: false, teacherSupervision: true, answer: null })).toBe('ask')
    expect(adultAccess({ inClass: false, teacherSupervision: true, answer: 'yes' })).toBe('allowed')
    expect(adultAccess({ inClass: false, teacherSupervision: true, answer: 'no' })).toBe('blocked')
  })
  it('has no S3 anywhere', () => {
    expect(catalog.every((e) => e.safety === 'S1' || e.safety === 'S2')).toBe(true)
  })
})

describe('sandbox shelf (P8-66)', () => {
  it('holds every pourable liquid, every container, look-only materials and the never-mix chemicals', () => {
    const groups = new Set(shelf.map((e) => e.group))
    expect(groups).toEqual(new Set(['liquids', 'containers', 'materials', 'household']))
    expect(shelf.filter((e) => e.kind === 'liquid' && !e.hazardId)).toHaveLength(
      Object.values(table.sources).filter((s) => !s.hazardId).length,
    )
    expect(shelf.filter((e) => e.group === 'household')).toHaveLength(hazardsFile.hazards.length)
    expect(shelf.some((e) => e.kind === 'look' && e.materialId === 'magnet')).toBe(true)
    expect(new Set(shelf.map((e) => e.key)).size).toBe(shelf.length)
  })
  it('finds things in English and Filipino, by alias and by category', () => {
    const keys = (q: string) => searchShelf(shelf, q).map((e) => e.key)
    expect(keys('vinegar')).toContain('liquid:vinegar')
    expect(keys('suka')).toContain('liquid:vinegar')
    expect(keys('zonrox')).toContain('liquid:hazard_bleach')
    expect(keys('acid')).toEqual(expect.arrayContaining(['liquid:vinegar', 'liquid:calamansi']))
    expect(keys('lobo')).toContain('vessel:bottleBalloon')
    expect(searchShelf(shelf, '')).toHaveLength(shelf.length)
    expect(keys('nothing-like-this')).toEqual([])
  })
})

describe('material cards (P8-66)', () => {
  it('builds a card for every shelf material and household chemical, never empty', () => {
    for (const e of shelf) {
      const id =
        e.kind === 'vessel' ? null : e.kind === 'look' ? e.materialId : (e.hazardId ?? e.materialId)
      if (!id) continue
      const card = buildCard(id, data)
      expect(card, id).not.toBeNull()
      const says =
        !!card!.fact ||
        !!card!.role ||
        card!.handling.length + card!.lessons.length + card!.experiments.length > 0
      expect(says, `${id} card says nothing`).toBe(true)
    }
  })
  it('takes every line from the data: almanac fact, step safety notes, never-mix reasons, lessons', () => {
    const card = buildCard('vinegar', data)!
    expect(card.fact).toEqual(almanac.facts.vinegar)
    expect(card.lessons.map((l) => l.id)).toEqual(
      expect.arrayContaining(['red-cabbage-ph', 'baking-soda-balloon']),
    )
    expect(card.experiments.length).toBeGreaterThan(1)
    // vinegar is an acid: never with bleach or drain cleaner, and never with peroxide.
    expect(card.neverMix.map((n) => n.source)).toEqual(expect.arrayContaining(['R85', 'R87']))
    const bleach = buildCard('bleach', data)!
    expect(bleach.category).toBe('hazard')
    expect(bleach.handling[0]).toEqual(hazardsFile.hazards.find((h) => h.id === 'bleach')!.why)
    expect(bleach.lessons).toEqual([])
    expect(buildCard('red_cabbage', data)!.needsAdult).toBe(true)
    expect(buildCard('nope', data)).toBeNull()
  })
})
