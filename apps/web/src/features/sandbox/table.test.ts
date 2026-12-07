import { hazardsFile, lessons } from '@/content'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { pour, type BenchContents } from '@/features/rules/reactions'
import {
  buildSandboxTable,
  hazardLiquid,
  materialOfLiquid,
  nothingVisible,
  reactionConflicts,
  sandboxSetup,
} from './table'

const table = buildSandboxTable(lessons, hazardsFile.hazards)
const capacityOf = (item: string) => CATALOG[item as ItemId]?.capacityMl ?? 0

/** Pours each liquid in turn into one vessel; returns the last outcome's contents. */
function mix(liquids: string[], vessel: { item: string; balloon?: boolean } = { item: 'cup' }) {
  const setup = sandboxSetup(table, { v: vessel }, liquids)
  let contents: BenchContents = {}
  let last
  for (const l of liquids) {
    const out = pour(setup, contents, { source: l, vessel: 'v' }, capacityOf)
    if (!out.ok) throw new Error(`${l}: ${out.reason}`)
    last = { before: contents.v, after: out.contents.v, event: out.event, liquid: l }
    contents = out.contents
  }
  return last!
}

describe('sandbox reaction table (P8-64)', () => {
  it('has no two lessons that disagree about the same mix', () => {
    expect(reactionConflicts(lessons)).toEqual([])
  })

  it('takes every reaction from the lessons, tagged with its lesson', () => {
    // All but those only the sun starts (evaporation): there is no sun on the shelf.
    const fromLessons = lessons.flatMap((l) => {
      const sun = Object.values(l.virtual?.sources ?? {})
        .filter((s) => s.action === 'sun')
        .map((s) => s.liquid)
      return (l.virtual?.reactions ?? []).filter((r) => !sun.includes(r.adds))
    })
    expect(table.reactions).toHaveLength(fromLessons.length)
    for (const r of table.reactions) expect(r.id.startsWith(`${r.lessonId}/`)).toBe(true)
  })

  it('gives each lesson reaction its own result when the same liquids are mixed', () => {
    for (const lesson of lessons) {
      const sun = new Set(
        Object.values(lesson.virtual?.sources ?? {})
          .filter((s) => s.action === 'sun')
          .map((s) => s.liquid),
      )
      for (const r of lesson.virtual?.reactions ?? []) {
        if (sun.has(r.adds)) continue
        const vessel = r.effects.includes('inflate')
          ? { item: 'bottle', balloon: true }
          : { item: 'cup' }
        const { after, event } = mix([...r.needs, r.adds], vessel)
        expect(after.state, `${lesson.id}:${r.id}`).toBe(r.result)
        if (r.effects.includes('inflate')) expect(after.inflated).toBe(true)
        expect(event.reaction).toBe(`${lesson.id}/${r.id}`)
      }
    }
  })

  it('turns extract and vinegar pink-red, and extract and baking-soda solution blue', () => {
    expect(mix(['cabbage_extract', 'vinegar']).after.state).toBe('red_pink')
    expect(mix(['cabbage_extract', 'baking_soda_solution']).after.state).toBe('blue')
    // Order doesn't matter: needs + adds must all be in.
    expect(mix(['vinegar', 'cabbage_extract']).after.state).toBe('red_pink')
  })

  it('says "Nothing visible happens" for a mix no lesson defines, and invents nothing', () => {
    const { before, after, event, liquid } = mix(['vinegar', 'sugar_water'])
    expect(event.reaction).toBeUndefined()
    expect(event.effects).toEqual([])
    expect(after.state === 'vinegar' || after.state === 'sugar_water').toBe(true)
    expect(nothingVisible(before, after, liquid)).toBe(true)
  })

  it('is not "nothing visible" for a first pour, a top-up, or a known reaction', () => {
    const first = mix(['vinegar'])
    expect(nothingVisible(first.before, first.after, first.liquid)).toBe(false)
    const topUp = mix(['vinegar', 'vinegar'])
    expect(nothingVisible(topUp.before, topUp.after, topUp.liquid)).toBe(false)
    const known = mix(['cabbage_extract', 'vinegar'])
    expect(nothingVisible(known.before, known.after, known.liquid)).toBe(false)
  })

  it('offers every liquid the lessons pour or start with, with a colour for each', () => {
    for (const lesson of lessons) {
      const v = lesson.virtual
      if (!v) continue
      for (const s of Object.values(v.sources))
        if (s.action !== 'sun') expect(table.sources[s.liquid]).toBeDefined()
      for (const vessel of Object.values(v.vessels))
        if (vessel.start) expect(table.sources[vessel.start.liquid]).toBeDefined()
      for (const r of v.reactions) expect(table.liquids.has(r.result), r.result).toBe(true)
    }
    for (const id of Object.keys(table.sources)) expect(table.liquids.has(id), id).toBe(true)
  })

  it('keeps the smallest pour a lesson uses and names the material of each liquid', () => {
    expect(table.sources.vinegar.pourMl).toBe(5)
    expect(table.sources.vinegar.lessonIds).toEqual(
      expect.arrayContaining(['red-cabbage-ph', 'baking-soda-balloon']),
    )
    expect(materialOfLiquid('baking_soda_powder')).toBe('baking_soda')
    expect(materialOfLiquid('cabbage_extract')).toBe('red_cabbage')
    expect(table.sources.baking_soda_powder.item).toBe('spoon')
  })

  it('shows household chemicals as labelled liquids that never react', () => {
    for (const h of hazardsFile.hazards) {
      const id = hazardLiquid(h.id)
      expect(table.sources[id]).toMatchObject({ hazardId: h.id })
      expect(table.reactions.some((r) => r.adds === id || r.needs.includes(id))).toBe(false)
    }
  })
})
