// Every lesson with a Virtual mode: its bench does what each step says, in the lesson's
// order, with the right action (pour, spoon, drops, balloon, sun), and nothing happens
// before its step (the balloon is not on the bottle until it is attached, the samples
// are not in their cups before they are poured, gathering liquids pours nothing).
import { describe, expect, it } from 'vitest'
import { lessons } from '@/content'
import type { Lesson } from '@/content/types'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { benchVessels } from '@/features/virtual/benchModel'
import { liquidTable } from '@/features/bench/liquids'
import {
  initialContents,
  pour,
  virtualSetup,
  type BenchContents,
  type ReactionEvent,
} from './reactions'

const capacity = (item: string) => CATALOG[item as ItemId].capacityMl
const lesson = (id: string) => lessons.find((l) => l.id === id)!

/** Sources the player offers on a step: those naming it, or listing a step material. */
function offered(l: Lesson, stepId: string) {
  const setup = virtualSetup(l)
  const step = l.stages.flatMap((s) => s.steps).find((s) => s.id === stepId)!
  return Object.entries(setup.sources)
    .filter(([id, s]) => (s.steps ? s.steps.includes(stepId) : (step.materials ?? []).includes(id)))
    .map(([id]) => id)
}

function walk(l: Lesson, plan: Record<string, [string, string][]>) {
  const setup = virtualSetup(l)
  let contents: BenchContents = initialContents(setup)
  const events: Record<string, ReactionEvent[]> = {}
  for (const step of l.stages.flatMap((s) => s.steps)) {
    for (const [source, vessel] of plan[step.id] ?? []) {
      expect(offered(l, step.id), `${step.id}: ${source}`).toContain(source)
      const r = pour(setup, contents, { source, vessel }, capacity)
      if (!r.ok) throw new Error(`${step.id}: ${source} -> ${vessel}: ${r.reason}`)
      contents = r.contents
      ;(events[step.id] ??= []).push(r.event)
    }
  }
  return { contents, events, setup }
}

const states = (c: BenchContents) =>
  Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.gone ? 'gone' : v.state]))

describe('every Virtual lesson has a bench (or the circuit board)', () => {
  it('covers each lesson with a Virtual mode', () => {
    for (const l of lessons.filter((x) => x.modes.includes('virtual'))) {
      const circuit = l.stages.some((s) => s.steps.some((st) => st.bench?.circuit))
      expect(circuit || !!l.virtual, l.id).toBe(true)
    }
  })

  it('offers something to do on every step whose checks need the bench', () => {
    // Prepare and do steps that list a material the bench has (not predict/observe/explain).
    for (const l of lessons.filter((x) => x.virtual)) {
      const setup = virtualSetup(l)
      for (const step of l.stages.flatMap((s) => s.steps)) {
        const uses = Object.entries(setup.sources).some(([id, s]) =>
          s.steps ? s.steps.includes(step.id) : (step.materials ?? []).includes(id),
        )
        if (step.bench?.inflates || step.result?.regions)
          expect(uses, `${l.id}/${step.id}`).toBe(true)
      }
    }
  })
})

describe('baking soda balloon', () => {
  const l = lesson('baking-soda-balloon')

  it('spoons soda into the balloon, pours vinegar, then attaches the balloon', () => {
    const { contents, events, setup } = walk(l, {
      'prep-balloon': [
        ['soda', 'soda_balloon'],
        ['soda', 'soda_balloon'],
      ],
      'do-vinegar': [['vinegar', 'bottle']],
      'do-attach': [['balloon', 'bottle']],
    })
    expect(events['prep-balloon'][0]).toMatchObject({
      action: 'spoon',
      state: 'baking_soda_powder',
    })
    expect(events['do-vinegar'][0]).toMatchObject({ action: 'pour', state: 'vinegar' })
    expect(events['do-attach'][0]).toMatchObject({
      action: 'attach',
      effects: ['fizz', 'bubbles', 'inflate'],
    })
    expect(contents.bottle).toMatchObject({ balloonOn: true, inflated: true })
    expect(contents.soda_balloon.gone).toBe(true)
    // The balloon on the table has left it; the bottle wears it now.
    const shown = benchVessels(setup, contents, liquidTable(), 'en')
    expect(shown.map((v) => v.id)).toEqual(['bottle'])
    expect(shown[0].balloon).toEqual({ inflated: true })
  })

  it('shows no balloon on the bottle before it is attached', () => {
    const setup = virtualSetup(l)
    const start = benchVessels(setup, initialContents(setup), liquidTable(), 'en')
    expect(start.find((v) => v.id === 'bottle')!.balloon).toBeUndefined()
    expect(start.find((v) => v.id === 'soda_balloon')).toBeDefined()
  })

  it('offers only the step’s own action', () => {
    expect(offered(l, 'prep-bottle')).toEqual([])
    expect(offered(l, 'prep-balloon')).toEqual(['soda'])
    expect(offered(l, 'do-vinegar')).toEqual(['vinegar'])
    expect(offered(l, 'do-attach')).toEqual(['balloon'])
  })

  it('never pours vinegar from the balloon, and a balloon goes only on the bottle', () => {
    const setup = virtualSetup(l)
    const c = initialContents(setup)
    expect(pour(setup, c, { source: 'balloon', vessel: 'soda_balloon' }, capacity)).toMatchObject({
      ok: false,
      reason: 'wrong_vessel',
    })
    // An empty balloon cannot be tipped in: the soda goes in first.
    expect(pour(setup, c, { source: 'balloon', vessel: 'bottle' }, capacity)).toMatchObject({
      ok: false,
      reason: 'empty',
    })
  })
})

describe('red cabbage pH', () => {
  const l = lesson('red-cabbage-ph')

  it('pours nothing while the liquids are gathered, and each liquid on its own step', () => {
    expect(offered(l, 'prep-liquids')).toEqual([])
    expect(offered(l, 'prep-extract')).toEqual(['extract'])
    expect(offered(l, 'do-a')).toEqual(['acid1'])
    expect(offered(l, 'do-e')).toEqual(['base2'])
  })

  it('turns every cup the lesson’s colour', () => {
    const cups = ['cupA', 'cupB', 'cupC', 'cupD', 'cupE']
    const { contents } = walk(l, {
      'prep-extract': cups.map((c) => ['extract', c] as [string, string]),
      'do-a': [['acid1', 'cupA']],
      'do-b': [['acid2', 'cupB']],
      'do-c': [['neutral', 'cupC']],
      'do-d': [['base1', 'cupD']],
      'do-e': [['base2', 'cupE']],
    })
    for (const step of l.stages.flatMap((s) => s.steps))
      for (const [cup, label] of Object.entries(step.result?.regions ?? {}))
        expect(contents[cup].state, `${step.id}: ${cup}`).toBe(label)
  })
})

describe('starch test with iodine', () => {
  const l = lesson('starch-iodine-test')

  it('starts with empty cups, fills each with its own sample, then drops iodine', () => {
    const setup = virtualSetup(l)
    expect(Object.values(initialContents(setup)).every((v) => v.state === null)).toBe(true)
    expect(offered(l, 'prep-iodine')).toEqual([])
    const { contents, events } = walk(l, {
      'prep-samples': [
        ['rice', 'cupA'],
        ['kamote', 'cupB'],
        ['water', 'cupC'],
        ['sugar', 'cupD'],
      ],
      'do-drop': ['cupA', 'cupB', 'cupC', 'cupD'].map((c) => ['iodine', c] as [string, string]),
    })
    expect(events['do-drop'].every((e) => e.action === 'drop')).toBe(true)
    expect(states(contents)).toEqual({
      cupA: 'iodine_starch',
      cupB: 'iodine_starch',
      cupC: 'iodine',
      cupD: 'iodine',
    })
  })

  it('keeps each sample to its labelled cup', () => {
    const setup = virtualSetup(l)
    const r = pour(setup, initialContents(setup), { source: 'rice', vessel: 'cupD' }, capacity)
    expect(r).toMatchObject({ ok: false, reason: 'wrong_vessel' })
  })
})

describe('separating mixtures', () => {
  const l = lesson('separating-mixtures')
  const plan: Record<string, [string, string][]> = {
    'prep-mix': [
      ['water', 'cupA'],
      ['sand', 'cupA'],
      ['salt', 'cupA'],
    ],
    'do-filter': [['decant', 'cupB']],
    'do-evaporate': [
      ['filtrate', 'dish'],
      ['sun', 'dish'],
    ],
  }

  it('mixes, filters and evaporates as the lesson does', () => {
    const { contents, events, setup } = walk(l, plan)
    expect(events['prep-mix'].map((e) => e.action)).toEqual(['pour', 'spoon', 'spoon'])
    // Sand sinks under clear salt water in Cup A.
    const mixed = benchVessels(
      setup,
      walk(l, { 'prep-mix': plan['prep-mix'] }).contents,
      liquidTable(),
      'en',
    )
    const cupA = mixed.find((v) => v.id === 'cupA')!
    expect(cupA.state).toBe('salt_water')
    expect(cupA.sediment).toMatchObject({ ml: 5 })
    // Through the cloth: the sand stays in Cup A, the salt water goes to Cup B.
    expect(events['do-filter'][0]).toMatchObject({ from: 'cupA', liquid: 'salt_water' })
    expect(contents.cupA.contents).toEqual({ sand: 5 })
    expect(contents.cupB.state).toBe('salt_water')
    expect(contents.cupB.contents.sand).toBeUndefined()
    // A little filtrate in the dish; the sun leaves only salt crystals.
    expect(events['do-evaporate'][1]).toMatchObject({ action: 'sun', effects: ['evaporate'] })
    expect(contents.dish).toMatchObject({ state: 'salt_crystals', contents: { salt_crystals: 1 } })
  })

  it('puts the cloth on Cup B from the filtering step on', () => {
    const setup = virtualSetup(l)
    const steps = l.stages.flatMap((s) => s.steps).map((s) => s.id)
    const at = (stepId: string) =>
      benchVessels(
        setup,
        initialContents(setup),
        liquidTable(),
        'en',
        undefined,
        (id) => steps.indexOf(id) <= steps.indexOf(stepId),
      ).find((v) => v.id === 'cupB')!.cover
    expect(at('prep-mix')).toBeUndefined()
    expect(at('do-filter')).toBe('cloth')
  })

  it('refuses the sun on an empty dish, and filtering before there is a mixture', () => {
    const setup = virtualSetup(l)
    const c = initialContents(setup)
    expect(pour(setup, c, { source: 'sun', vessel: 'dish' }, capacity)).toMatchObject({
      ok: false,
      reason: 'nothing',
    })
    expect(pour(setup, c, { source: 'decant', vessel: 'cupB' }, capacity)).toMatchObject({
      ok: false,
      reason: 'empty',
    })
  })
})
