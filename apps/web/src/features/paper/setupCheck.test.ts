// P7-05: lesson-grounded setup rules, the cloth-only alternative, and stage matching.
import { describe, expect, it } from 'vitest'
import { checkSetup, setupPasses, type SetupCheck } from './setupCheck'
import { evaporateSetup, filterClothOnly, filterWithFunnel } from './setupFixtures'

const LESSON = 'separating-mixtures'
const status = (checks: SetupCheck[], id: string) => checks.find((c) => c.id === id)?.status

describe('filter setup', () => {
  it('passes with the cloth lining a funnel that rests in the receiving cup', () => {
    const c = checkSetup(LESSON, 'filter', filterWithFunnel())
    expect(setupPasses(c)).toBe(true)
    expect(status(c, 'cloth_held')).toBe('pass')
    expect(status(c, 'pour_into_cloth')).toBe('pass')
    expect(status(c, 'cloth_above')).toBe('pass')
    expect(status(c, 'funnel_optional')).toBeUndefined()
  })

  it('passes without a funnel, with a tip that a funnel is optional', () => {
    const c = checkSetup(LESSON, 'filter', filterClothOnly())
    expect(setupPasses(c)).toBe(true)
    expect(status(c, 'funnel_optional')).toBe('tip')
  })

  it('accepts pouring into the funnel the cloth lines', () => {
    const s = filterWithFunnel()
    s.relations[2] = { type: 'flow', from: 'A', to: 'F', unsure: false }
    expect(setupPasses(checkSetup(LESSON, 'filter', s))).toBe(true)
  })

  it('needs a cloth', () => {
    const s = filterWithFunnel()
    s.apparatus = s.apparatus.filter((a) => a.type !== 'cloth')
    s.relations = s.relations.filter((r) => r.type !== 'in' || r.item !== 'C')
    s.relations = s.relations.filter((r) => r.type !== 'flow')
    const c = checkSetup(LESSON, 'filter', s)
    expect(status(c, 'cloth_present')).toBe('fail')
    expect(setupPasses(c)).toBe(false)
  })

  it('needs the cloth to sit over a receiving cup', () => {
    const s = filterClothOnly()
    s.relations = s.relations.filter((r) => r.type !== 'in')
    expect(status(checkSetup(LESSON, 'filter', s), 'cloth_held')).toBe('fail')
  })

  it('needs the funnel to rest in a cup', () => {
    const s = filterWithFunnel()
    s.relations = s.relations.filter((r) => !(r.type === 'in' && r.item === 'F'))
    expect(status(checkSetup(LESSON, 'filter', s), 'funnel_in_cup')).toBe('fail')
  })

  it('needs the liquid poured from the other cup into the cloth', () => {
    const s = filterClothOnly()
    s.relations = s.relations.filter((r) => r.type !== 'flow')
    expect(status(checkSetup(LESSON, 'filter', s), 'pour_into_cloth')).toBe('fail')
  })

  it('flags liquid that skips the cloth', () => {
    const s = filterClothOnly()
    s.relations.push({ type: 'flow', from: 'A', to: 'B', unsure: false })
    const c = checkSetup(LESSON, 'filter', s)
    expect(status(c, 'no_bypass')).toBe('fail')
    expect(setupPasses(c)).toBe(false)
  })

  it('needs the cloth above the liquid it collects', () => {
    const s = filterClothOnly()
    s.apparatus[1] = { ...s.apparatus[1], y: 185 }
    expect(status(checkSetup(LESSON, 'filter', s), 'cloth_above')).toBe('fail')
  })

  it('does not ask a filtering drawing for the evaporating dish', () => {
    const c = checkSetup(LESSON, 'filter', filterClothOnly())
    expect(c.some((x) => x.id.startsWith('dish'))).toBe(false)
  })
})

describe('evaporate setup', () => {
  it('passes with a filled shallow dish and always shows the sun-only reminder', () => {
    const c = checkSetup(LESSON, 'evaporate', evaporateSetup())
    expect(setupPasses(c)).toBe(true)
    expect(status(c, 'dish_filled')).toBe('pass')
    expect(status(c, 'sun_only')).toBe('info')
  })

  it('does not ask an evaporating drawing for the cloth or funnel', () => {
    const c = checkSetup(LESSON, 'evaporate', evaporateSetup())
    expect(c.some((x) => x.id.startsWith('cloth') || x.id.startsWith('funnel'))).toBe(false)
  })

  it('needs the dish, and only suggests showing the pour', () => {
    const none = evaporateSetup()
    none.apparatus = none.apparatus.filter((a) => a.type !== 'shallow_dish')
    none.relations = []
    expect(status(checkSetup(LESSON, 'evaporate', none), 'dish_present')).toBe('fail')
    const unfilled = evaporateSetup()
    unfilled.relations = []
    const c = checkSetup(LESSON, 'evaporate', unfilled)
    expect(status(c, 'dish_filled')).toBe('tip')
    expect(setupPasses(c)).toBe(true)
  })
})

describe('heat source', () => {
  it('fails both setups when a flame, candle or stove is drawn', () => {
    for (const [stage, make] of [
      ['filter', filterWithFunnel],
      ['evaporate', evaporateSetup],
    ] as const) {
      const s = make()
      s.heatSource = true
      const c = checkSetup(LESSON, stage, s)
      expect(status(c, 'flame')).toBe('fail')
      expect(setupPasses(c)).toBe(false)
    }
  })
})

describe('stages', () => {
  it('checks a drawing only against the stage it is asked for (P7-21)', () => {
    // An evaporating drawing never passes the filter step, and a filtering one never
    // passes the evaporating step.
    expect(setupPasses(checkSetup(LESSON, 'filter', evaporateSetup()))).toBe(false)
    expect(setupPasses(checkSetup(LESSON, 'evaporate', filterWithFunnel()))).toBe(false)
    expect(setupPasses(checkSetup(LESSON, 'filter', filterWithFunnel()))).toBe(true)
    expect(setupPasses(checkSetup(LESSON, 'evaporate', evaporateSetup()))).toBe(true)
  })

  it('has no rules for unknown stages or lessons', () => {
    expect(checkSetup(LESSON, 'boil', filterWithFunnel())).toEqual([])
    expect(checkSetup('simple-circuits', 'filter', filterWithFunnel())).toEqual([])
    expect(setupPasses([])).toBe(false)
  })
})
