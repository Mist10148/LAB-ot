import { hazardsFile, lessons } from '@/content'
import {
  addFromScan,
  addSource,
  addVessel,
  clearBench,
  emptySandbox,
  knockSandbox,
  MAX_LOG,
  MAX_VESSELS,
  pourSandbox,
  removeItem,
  roomForScan,
  standUpSandbox,
  startSandbox,
  type SandboxState,
} from './bench'
import { buildSandboxTable, hazardLiquid } from './table'

const table = buildSandboxTable(lessons, hazardsFile.hazards)

function bench(...liquids: string[]): SandboxState {
  let s = addVessel(emptySandbox('virtual'), 'cup', false, 1)!
  for (const l of liquids) s = addSource(s, l, 2)!
  return s
}

describe('sandbox bench state (P8-67)', () => {
  it('puts containers and liquids on the bench, labelled A, B, …, up to the limit', () => {
    let s = emptySandbox('virtual')
    for (let i = 0; i < MAX_VESSELS; i++) s = addVessel(s, 'cup', false)!
    expect(Object.keys(s.vessels)).toHaveLength(MAX_VESSELS)
    expect(s.vessels.v1.label?.en).toBe('Cup A')
    expect(s.vessels.v2.label?.en).toBe('Cup B')
    expect(addVessel(s, 'cup', false)).toBeNull()
    const withBalloon = addVessel(emptySandbox('virtual'), 'bottle', true)!
    expect(withBalloon.vessels.v1.balloon).toBe(true)
    const src = addSource(emptySandbox('virtual'), 'vinegar')!
    expect(src.sources).toEqual(['vinegar'])
    expect(src.explored).toEqual(['vinegar'])
    expect(addSource(src, 'vinegar')).toBeNull()
  })

  it('pours through the rules engine: extract then vinegar turns pink-red', () => {
    let s = bench('cabbage_extract', 'vinegar')
    const a = pourSandbox(s, table, 'cabbage_extract', 'v1')
    if (!a.ok) throw new Error(a.reason)
    s = a.state
    const b = pourSandbox(s, table, 'vinegar', 'v1')
    if (!b.ok) throw new Error(b.reason)
    expect(b.state.contents.v1.state).toBe('red_pink')
    expect(b.nothing).toBe(false)
    expect(b.state.log.at(-1)).toMatchObject({
      kind: 'pour',
      liquid: 'vinegar',
      reaction: 'red-cabbage-ph/extract+vinegar',
      state: 'red_pink',
    })
    expect(b.state.explored).toEqual(['red_cabbage', 'vinegar'])
  })

  it('says nothing visible happens for an unknown mix', () => {
    let s = bench('vinegar', 'sugar_water')
    s = (pourSandbox(s, table, 'vinegar', 'v1') as { state: SandboxState }).state
    const r = pourSandbox(s, table, 'sugar_water', 'v1')
    expect(r.ok && r.nothing).toBe(true)
  })

  it('blocks bleach meeting vinegar before the engine runs, and logs the block', () => {
    let s = bench('vinegar', hazardLiquid('bleach'))
    s = (pourSandbox(s, table, 'vinegar', 'v1') as { state: SandboxState }).state
    const r = pourSandbox(s, table, hazardLiquid('bleach'), 'v1')
    expect(r.ok).toBe(false)
    if (r.ok || r.reason !== 'never_mix') throw new Error('not blocked')
    expect(r.warning.pair.id).toBe('bleach-acid')
    expect(r.state.contents.v1.contents).toEqual({ vinegar: 5 })
    expect(r.state.log.at(-1)).toMatchObject({ kind: 'blocked', id: 'bleach' })
  })

  it('refuses pours into a tipped cup until it stands up, and removes or clears items', () => {
    let s = bench('water')
    s = (pourSandbox(s, table, 'water', 'v1') as { state: SandboxState }).state
    s = knockSandbox(s, 'v1', { x: 1, z: 0 })
    expect(s.contents.v1.tipped).toBeTruthy()
    expect(pourSandbox(s, table, 'water', 'v1')).toMatchObject({ ok: false, reason: 'tipped' })
    s = standUpSandbox(s, 'v1')
    expect(s.contents.v1.tipped).toBeUndefined()
    s = removeItem(s, 'water')
    expect(s.sources).toEqual([])
    s = removeItem(s, 'v1')
    expect(s.vessels).toEqual({})
    expect(clearBench(bench('water')).sources).toEqual([])
  })

  it('keeps the log short', () => {
    let s = bench('water')
    for (let i = 0; i < MAX_LOG + 10; i++)
      s = removeItem(addSource(removeItem(s, 'water'), 'water')!, 'nothing')
    expect(s.log.length).toBeLessThanOrEqual(MAX_LOG)
  })
})

describe('real-lab start and the table', () => {
  it('starts the Real lab with cups A to D and an empty log', async () => {
    const { startSandbox, sawOnTable } = await import('./bench')
    const s = startSandbox('real')
    expect(Object.values(s.vessels).map((v) => v.label?.en)).toEqual([
      'Cup A',
      'Cup B',
      'Cup C',
      'Cup D',
    ])
    expect(s.log).toEqual([])
    expect(startSandbox('virtual').vessels).toEqual({})
    const seen = sawOnTable(s, ['vinegar', 'vinegar', 'red_cabbage'])
    expect(seen.explored).toEqual(['vinegar', 'red_cabbage'])
    expect(seen.log.map((a) => a.kind)).toEqual(['scan', 'scan'])
    expect(sawOnTable(seen, ['vinegar'])).toBe(seen)
  })
})

describe('scanned containers on the bench (P8-184, P8-185)', () => {
  it('the Real lab’s empty starter cups make way for the group’s own table', () => {
    const s = startSandbox('real', 1)
    expect(Object.keys(s.vessels)).toHaveLength(4)
    expect(roomForScan(s)).toBe(MAX_VESSELS)
    const { state, added } = addFromScan(s, [{ item: 'beaker', count: 3 }], 2)
    expect(added).toBe(3)
    const items = Object.values(state.vessels).map((v) => v.item)
    expect(items.filter((i) => i === 'beaker')).toHaveLength(3)
    // Only as many starter cups as needed make way: one, so three stay.
    expect(items.filter((i) => i === 'cup')).toHaveLength(3)
    expect(items).toHaveLength(MAX_VESSELS)
    expect(state.scanAdds).toEqual([{ item: 'beaker', count: 3 }])
    expect(state.log.filter((a) => a.kind === 'add' && a.scan)).toHaveLength(3)
  })
  it('never takes off a vessel that holds something, and stops when full', () => {
    let s = startSandbox('real', 1)
    s = addSource(s, 'vinegar', 2)!
    const first = Object.keys(s.vessels)[0]
    s = {
      ...s,
      contents: { ...s.contents, [first]: { contents: { vinegar: 50 }, state: null, pours: 1 } },
    }
    expect(roomForScan(s)).toBe(MAX_VESSELS - 1)
    const { state, added } = addFromScan(s, [{ item: 'bottle', count: 9 }], 3)
    expect(added).toBe(MAX_VESSELS - 1)
    expect(state.vessels[first]).toBeDefined()
    expect(Object.keys(state.vessels)).toHaveLength(MAX_VESSELS)
    expect(state.scanAdds).toEqual([{ item: 'bottle', count: MAX_VESSELS - 1 }])
  })
  it('scanned containers start empty', () => {
    const { state } = addFromScan(emptySandbox('mixed'), [{ item: 'jar', count: 1 }], 1)
    const id = Object.keys(state.vessels)[0]
    expect(state.contents[id]).toEqual({ contents: {}, state: null, pours: 0 })
  })
})
