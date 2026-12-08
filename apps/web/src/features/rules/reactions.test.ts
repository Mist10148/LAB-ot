import validatorScript from '../../../../../scripts/validate-lessons.mjs?raw'
import { lessons } from '@/content'
import type { Lesson } from '@/content/types'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { BASE_LIQUIDS, liquidTable } from '@/features/bench/liquids'
import {
  initialContents,
  pour,
  reachableStates,
  standUp,
  tip,
  totalMl,
  trayPuddle,
  PUDDLE_FILL_MS,
  virtualSetup,
  type BenchContents,
} from './reactions'

const capacity = (item: string) => CATALOG[item as ItemId].capacityMl
const cabbage = lessons.find((l) => l.id === 'red-cabbage-ph')!
const balloon = lessons.find((l) => l.id === 'baking-soda-balloon')!
const starch = lessons.find((l) => l.id === 'starch-iodine-test')!
const SAMPLES: [string, string][] = [
  ['rice', 'cupA'],
  ['kamote', 'cupB'],
  ['water', 'cupC'],
  ['sugar', 'cupD'],
]

function run(lesson: Lesson, pours: [string, string][]) {
  const setup = virtualSetup(lesson)
  let contents: BenchContents = initialContents(setup)
  const events = []
  for (const [source, vessel] of pours) {
    const r = pour(setup, contents, { source, vessel }, capacity)
    if (!r.ok) throw new Error(r.reason)
    contents = r.contents
    events.push(r.event)
  }
  return { contents, events }
}

describe('reaction engine (P8-28)', () => {
  it('turns each red-cabbage cup the colour the lesson expects', () => {
    const { contents } = run(cabbage, [
      ...['cupA', 'cupB', 'cupC', 'cupD', 'cupE'].map((c) => ['extract', c] as [string, string]),
      ['acid1', 'cupA'],
      ['acid2', 'cupB'],
      ['neutral', 'cupC'],
      ['base1', 'cupD'],
      ['base2', 'cupE'],
    ])
    expect(Object.fromEntries(Object.entries(contents).map(([k, v]) => [k, v.state]))).toEqual({
      cupA: 'red_pink',
      cupB: 'red_pink',
      cupC: 'purple',
      cupD: 'blue',
      cupE: 'blue_green',
    })
    // 45 mL of extract and a 5 mL spoonful: about 2 cm deep in the cup.
    expect(totalMl(contents.cupA)).toBe(50)
  })

  it('shows the extract alone as the neutral band', () => {
    const { events } = run(cabbage, [['extract', 'cupC']])
    expect(events[0]).toMatchObject({ state: 'purple', volumeMl: 45, effects: [] })
  })

  it('needs the indicator for a colour: acid alone stays the colour of the acid (B-120)', () => {
    const { contents } = run(cabbage, [['acid1', 'cupA']])
    expect(contents.cupA.state).toBe('calamansi')
    const later = run(cabbage, [
      ['acid2', 'cupB'],
      ['extract', 'cupB'],
    ])
    expect(later.contents.cupB.state).toBe('red_pink') // any order
  })

  it('fizzes and fills the balloon when baking soda meets vinegar, with the lesson timing', () => {
    const { contents, events } = run(balloon, [
      ['soda', 'soda_balloon'],
      ['soda', 'soda_balloon'],
      ['vinegar', 'bottle'],
      ['balloon', 'bottle'],
    ])
    events.splice(0, 2)
    expect(events[0]).toMatchObject({ state: 'vinegar', effects: [] })
    expect(events[1]).toMatchObject({
      action: 'attach',
      from: 'soda_balloon',
      state: 'fizzing_mixture',
      effects: ['fizz', 'bubbles', 'inflate'],
      timing: { delayMs: 250, durationMs: 6000, settleMs: 2500 },
    })
    expect(contents.bottle.inflated).toBe(true)
  })

  it('does nothing to the balloon without vinegar', () => {
    const { contents, events } = run(balloon, [
      ['soda', 'soda_balloon'],
      ['balloon', 'bottle'],
    ])
    events.shift()
    expect(events[0].effects).toEqual([])
    expect(contents.bottle.inflated).toBeFalsy()
    expect(contents.bottle.state).toBe('baking_soda_powder')
  })

  it('plays a reaction once: pouring more of the same only adds volume', () => {
    const { events } = run(cabbage, [
      ['extract', 'cupA'],
      ['acid1', 'cupA'],
      ['acid1', 'cupA'],
    ])
    expect(events[1].reaction).toBe('extract+calamansi')
    expect(events[2]).toMatchObject({ reaction: 'extract+calamansi', effects: [], volumeMl: 55 })
  })

  it('refuses a pour that would overflow, and leaves the contents alone', () => {
    const setup = virtualSetup(cabbage)
    let contents = initialContents(setup)
    for (let i = 0; i < 6; i++) {
      const r = pour(setup, contents, { source: 'extract', vessel: 'cupA' }, capacity)
      if (r.ok) contents = r.contents
    }
    const full = pour(setup, contents, { source: 'extract', vessel: 'cupA' }, capacity)
    expect(full).toEqual({ ok: false, vessel: 'cupA', reason: 'full' })
    expect(totalMl(contents.cupA)).toBeLessThanOrEqual(CATALOG.cup.capacityMl)
  })

  it('rejects unknown sources and vessels without throwing', () => {
    const setup = virtualSetup(cabbage)
    const c = initialContents(setup)
    expect(pour(setup, c, { source: 'bleach', vessel: 'cupA' }, capacity)).toMatchObject({
      ok: false,
      reason: 'unknown_source',
    })
    expect(pour(setup, c, { source: 'extract', vessel: 'cupZ' }, capacity)).toMatchObject({
      ok: false,
      reason: 'unknown_vessel',
    })
  })

  it('derives the same red-cabbage results for a lesson without a virtual block', () => {
    const plain = { ...cabbage, virtual: undefined }
    const derived = virtualSetup(plain)
    expect(Object.keys(derived.vessels)).toEqual(['cupA', 'cupB', 'cupC', 'cupD', 'cupE'])
    const { contents } = run(plain, [
      ['extract', 'cupD'],
      ['base1', 'cupD'],
      ['acid1', 'cupE'],
    ])
    expect(contents.cupD.state).toBe('blue')
    expect(contents.cupE.state).toBe('calamansi')
  })
})

describe('colour table and engine agree (P8-27, P8-28)', () => {
  it('has a table entry for every state the engine can return, in every lesson', () => {
    for (const lesson of lessons) {
      const table = liquidTable(lesson)
      for (const state of reachableStates(virtualSetup(lesson)))
        expect(table.has(state), `${lesson.id}: ${state}`).toBe(true)
    }
  })

  it('uses catalog items the bench can draw', () => {
    for (const lesson of lessons) {
      const setup = virtualSetup(lesson)
      for (const v of [...Object.values(setup.vessels), ...Object.values(setup.sources)])
        expect(v.item in CATALOG, `${lesson.id}: ${v.item}`).toBe(true)
    }
  })

  it('never starts a vessel fuller than it can hold (B-158)', () => {
    // An over-full start would refuse every pour into that vessel for the whole lesson.
    for (const lesson of lessons) {
      for (const [id, v] of Object.entries(virtualSetup(lesson).vessels))
        if (v.start) expect(v.start.ml, `${lesson.id}: ${id}`).toBeLessThanOrEqual(capacity(v.item))
    }
  })

  it("matches the content validator's list of base liquids", () => {
    const script = validatorScript
    const list = /const BASE_LIQUIDS = new Set\(\[([^\]]+)\]/.exec(script)![1]
    const ids = [...list.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort()
    expect(ids).toEqual(BASE_LIQUIDS.map((l) => l.id).sort())
  })
})

describe('starch test with iodine (Job B)', () => {
  it('pours each sample into its own cup, with no reaction before iodine', () => {
    const start = initialContents(virtualSetup(starch))
    expect(Object.values(start).every((v) => v.state === null)).toBe(true)
    const c = run(starch, SAMPLES).contents
    expect(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.state]))).toEqual({
      cupA: 'chalk',
      cupB: 'chalk',
      cupC: 'water',
      cupD: 'sugar_water',
    })
    expect(totalMl(c.cupA)).toBe(40)
  })

  it('turns starchy water blue-black with a slow fade', () => {
    const { contents, events: all } = run(starch, [
      ...SAMPLES,
      ['iodine', 'cupA'],
      ['iodine', 'cupB'],
    ])
    const events = all.slice(SAMPLES.length)
    expect(events[0].action).toBe('drop')
    expect(contents.cupA.state).toBe('iodine_starch')
    expect(contents.cupB.state).toBe('iodine_starch')
    expect(events[0].timing.durationMs).toBeGreaterThanOrEqual(3000)
    expect(events[0].timing.delayMs).toBeGreaterThan(0)
    expect(totalMl(contents.cupA)).toBe(42)
  })

  it('leaves plain water and sugar water amber: no starch', () => {
    const { contents } = run(starch, [...SAMPLES, ['iodine', 'cupC'], ['iodine', 'cupD']])
    expect(contents.cupC.state).toBe('iodine')
    expect(contents.cupD.state).toBe('iodine')
  })

  it('keeps the blue-black after more drops (the reaction plays once)', () => {
    const { events: all } = run(starch, [...SAMPLES, ['iodine', 'cupA'], ['iodine', 'cupA']])
    const events = all.slice(SAMPLES.length)
    expect(events[1].state).toBe('iodine_starch')
    expect(events[1].reaction).toBe(events[0].reaction)
  })

  it('has a colour for every state the bench can reach', () => {
    const table = liquidTable(starch)
    for (const s of reachableStates(virtualSetup(starch))) expect(table.has(s), s).toBe(true)
  })
})

describe('knocks (Job D)', () => {
  const keepNone = () => 0
  it('a tipped cup spills everything; the engine, not the bench, changes the volume', () => {
    const { contents } = run(cabbage, [
      ['extract', 'cupA'],
      ['acid1', 'cupA'],
    ])
    const out = tip(contents, 'cupA', { x: 1, z: 0 }, keepNone)!
    expect(out.event).toEqual({ vessel: 'cupA', dir: { x: 1, z: 0 }, spilledMl: 50, volumeMl: 0 })
    expect(totalMl(out.contents.cupA)).toBe(0)
    expect(out.contents.cupA.state).toBeNull()
    expect(contents.cupA.state).toBe('red_pink') // not mutated
  })

  it('a vessel that keeps some liquid keeps its mixture in proportion', () => {
    const { contents } = run(cabbage, [
      ['extract', 'cupA'],
      ['acid1', 'cupA'],
    ])
    const out = tip(contents, 'cupA', { x: 0, z: 1 }, (ml) => ml / 2)!
    expect(out.event.spilledMl).toBe(25)
    expect(out.contents.cupA.contents).toEqual({ cabbage_extract: 22.5, calamansi: 2.5 })
    expect(out.contents.cupA.state).toBe('red_pink')
  })

  it('refuses pours into a tipped vessel, and tipping it again does nothing', () => {
    const setup = virtualSetup(cabbage)
    const { contents } = run(cabbage, [['extract', 'cupA']])
    const tipped = tip(contents, 'cupA', { x: 1, z: 0 }, keepNone)!.contents
    expect(pour(setup, tipped, { source: 'extract', vessel: 'cupA' }, capacity)).toEqual({
      ok: false,
      vessel: 'cupA',
      reason: 'tipped',
    })
    expect(tip(tipped, 'cupA', { x: 1, z: 0 }, keepNone)).toBeNull()
  })

  it('standing it back up sets it as it was, so a lesson never gets stuck', () => {
    const setup = virtualSetup(cabbage)
    const { contents } = run(cabbage, [['extract', 'cupB']])
    const tipped = tip(contents, 'cupB', { x: -1, z: 0 }, keepNone)!.contents
    const up = standUp(tipped, 'cupB')
    expect(up.cupB).toEqual(contents.cupB)
    const next = pour(setup, up, { source: 'acid2', vessel: 'cupB' }, capacity)
    expect(next.ok && next.contents.cupB.state).toBe('red_pink')
    // Standing up a vessel that is not tipped changes nothing.
    expect(standUp(up, 'cupB')).toBe(up)
  })
})

describe('a stream that misses every cup (P8-199)', () => {
  it('leaves a puddle of what flowed, never more than one pour, and nothing else', () => {
    expect(trayPuddle({ pourMl: 10 }, PUDDLE_FILL_MS / 2)).toEqual({ ml: 5 })
    expect(trayPuddle({ pourMl: 10 }, PUDDLE_FILL_MS * 5)).toEqual({ ml: 10 })
    expect(trayPuddle({}, PUDDLE_FILL_MS)!.ml).toBeGreaterThan(0)
    expect(trayPuddle({ pourMl: 10 }, 1)).toBeNull()
    expect(trayPuddle({ pourMl: 10, action: 'attach' }, 2000)).toBeNull()
    expect(trayPuddle({ pourMl: 10, action: 'sun' }, 2000)).toBeNull()
  })
})
