import { getLesson } from '@/content'
import { liquidTable } from '@/features/bench/liquids'
import { initialContents, pour, virtualSetup } from '@/features/rules/reactions'
import { benchVessels, capacityOf, knockOver } from './benchModel'

const cabbage = getLesson('red-cabbage-ph')!
const setup = virtualSetup(cabbage)
const liquids = liquidTable(cabbage)

describe('benchModel (P8-67)', () => {
  it('shows each vessel as the engine left it, named by its colour-guide region', () => {
    let contents = initialContents(setup)
    for (const source of ['extract', 'acid2']) {
      const out = pour(setup, contents, { source, vessel: 'cupA' }, capacityOf)
      if (!out.ok) throw new Error(out.reason)
      contents = out.contents
    }
    const vessels = benchVessels(
      setup,
      contents,
      liquids,
      'en',
      (id) => cabbage.colorGuide?.regions.find((r) => r.id === id)?.label,
    )
    const a = vessels.find((v) => v.id === 'cupA')!
    expect(a).toMatchObject({ state: 'red_pink', volumeMl: 50, item: 'cup', tipped: null })
    expect(a.stateName).toBeTruthy()
    expect(a.label).toBe(cabbage.colorGuide!.regions.find((r) => r.id === 'cupA')!.label.en)
    expect(vessels.find((v) => v.id === 'cupB')).toMatchObject({ state: null, liquid: null })
  })

  it('names a vessel with no label after its item, and knocks over through the engine', () => {
    const vessels = benchVessels({ vessels: { v: { item: 'beaker' } } }, {}, liquids, 'fil')
    expect(vessels[0].label).toBe('Beaker')
    const out = pour(
      {
        vessels: { v: { item: 'beaker' } },
        sources: { w: { liquid: 'water', pourMl: 50, item: 'bottle' } },
        reactions: [],
      },
      {},
      { source: 'w', vessel: 'v' },
      capacityOf,
    )
    if (!out.ok) throw new Error(out.reason)
    const tipped = knockOver({ vessels: { v: { item: 'beaker' } } }, out.contents, 'v', {
      x: 1,
      z: 0,
    })
    expect(tipped?.contents.v.tipped).toBeTruthy()
    expect(knockOver({ vessels: {} }, out.contents, 'v', { x: 1, z: 0 })).toBeNull()
    expect(capacityOf('nothing')).toBe(0)
  })
})

describe('a decant leaves the sand showing (P8-232)', () => {
  const mixtures = getLesson('separating-mixtures')!
  const sSetup = virtualSetup(mixtures)
  const sLiquids = liquidTable(mixtures)
  const run = (...pours: [string, string][]) => {
    let c = initialContents(sSetup)
    for (const [source, vessel] of pours) {
      const out = pour(sSetup, c, { source, vessel }, capacityOf)
      if (out.ok) c = out.contents
    }
    return benchVessels(sSetup, c, sLiquids, 'en')
  }
  const mixed: [string, string][] = [
    ['water', 'cupA'],
    ['sand', 'cupA'],
    ['salt', 'cupA'],
  ]

  it('shows the sand as a layer under the water before the pour', () => {
    const a = run(...mixed).find((v) => v.id === 'cupA')!
    expect(a.sediment).toMatchObject({ ml: 5 })
    expect(a.liquid?.id).toBe('salt_water')
  })

  it('keeps the sand as a layer in Cup A after the water went through the cloth', () => {
    const v = run(...mixed, ['decant', 'cupB'])
    const a = v.find((x) => x.id === 'cupA')!
    const b = v.find((x) => x.id === 'cupB')!
    expect(a.sediment).toMatchObject({ ml: 5 })
    expect(a.liquid).toBeNull() // no water left to fill the cup with a colour
    expect(a.stateName).toBe('Sand')
    expect(b.sediment).toBeNull()
    expect(b.liquid?.id).toBe('salt_water')
  })
})
