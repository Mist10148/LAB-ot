import type { Check } from '@/content/types'
import type { BenchContents } from '@/features/rules/reactions'
import { benchProblems, needsRestart } from './benchCoach'

const water = (): Check => ({
  id: 'mix-water',
  type: 'bench',
  vessel: 'cupA',
  liquid: 'water',
  min: 60,
  max: 200,
  fail: { en: 'x' },
})
const noSand: Check = {
  id: 'filter-no-sand',
  type: 'bench',
  vessel: 'cupB',
  liquid: 'sand',
  max: 0,
  fail: { en: 'x' },
}
const bench = (cupA: Record<string, number>, cupB: Record<string, number> = {}): BenchContents => ({
  cupA: { contents: cupA, state: 'water' },
  cupB: { contents: cupB, state: null },
})

describe('benchProblems (P8-245 to P8-247)', () => {
  it('says nothing when the bench is right or the step has not asked yet', () => {
    expect(benchProblems([water()], bench({ water: 120 }))).toEqual([])
    expect(benchProblems([water()], bench({}))).toEqual([]) // too little is "not yet"
    expect(benchProblems([], bench({ water: 999 }))).toEqual([]) // no bench check, no verdict
    expect(benchProblems([water()], undefined)).toEqual([])
  })

  it('flags too much of a liquid, with the amounts', () => {
    expect(benchProblems([water()], bench({ water: 240 }))).toEqual([
      { kind: 'too_much', vessel: 'cupA', liquid: 'water', ml: 240, max: 200 },
    ])
  })

  it('the edge of the band is fine and just over is not', () => {
    expect(benchProblems([water()], bench({ water: 200 }))).toEqual([])
    expect(benchProblems([water()], bench({ water: 200.5 }))).toHaveLength(1)
  })

  it('flags a liquid that must not be there (a maximum of zero)', () => {
    expect(benchProblems([noSand], bench({}, { sand: 5 }))).toHaveLength(1)
    expect(benchProblems([noSand], bench({ sand: 5 }, {}))).toEqual([])
  })

  it('flags a tipped vessel whatever the step asks', () => {
    const b = bench({ water: 120 })
    b.cupA.tipped = { dir: { x: 1, z: 0 }, spilledMl: 90, before: { contents: {}, state: null } }
    expect(benchProblems([], b)).toEqual([{ kind: 'tipped', vessel: 'cupA' }])
  })

  it('only too much needs a restart; a tipped cup is stood up instead', () => {
    expect(needsRestart([{ kind: 'tipped', vessel: 'cupA' }])).toBe(false)
    expect(
      needsRestart([{ kind: 'too_much', vessel: 'cupA', liquid: 'water', ml: 240, max: 200 }]),
    ).toBe(true)
    expect(needsRestart([])).toBe(false)
  })
})
