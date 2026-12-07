// P7-05, P7-24: lesson-grounded setup rules for the step the session is on. A check passes
// only when every required rule of that step passes; optional apparatus only gives tips.
import { describe, expect, it } from 'vitest'
import type { PaperSetup } from '../../../../../supabase/functions/_shared/paper-setups.ts'
import { checkSetup, type SetupResult } from './setupCheck'
import { evaporateSetup, filterClothOnly, filterWithFunnel } from './setupFixtures'

const LESSON = 'separating-mixtures'
const filter = (s: PaperSetup) => checkSetup(LESSON, 'do-filter', s)
const evaporate = (s: PaperSetup) => checkSetup(LESSON, 'do-evaporate', s)
const status = (r: SetupResult, id: string) => r.checks.find((c) => c.id === id)?.status
const flow = (from: string, to: string) => ({ type: 'flow' as const, from, to, unsure: false })

describe('filter step (do-filter)', () => {
  it('passes with the cloth lining a funnel that rests in the receiving cup', () => {
    const r = filter(filterWithFunnel())
    expect(r.passed).toBe(true)
    expect(status(r, 'cloth_held')).toBe('pass')
    expect(status(r, 'pour_into_cloth')).toBe('pass')
    expect(status(r, 'cloth_above')).toBe('pass')
    expect(status(r, 'funnel_optional')).toBeUndefined()
  })

  it('passes without a funnel (the lesson’s option), with a tip that it is optional', () => {
    const r = filter(filterClothOnly())
    expect(r.passed).toBe(true)
    expect(status(r, 'funnel_optional')).toBe('tip')
  })

  it('accepts pouring into the funnel the cloth lines, and an arrow on into the receiving cup', () => {
    const s = filterWithFunnel()
    s.relations[2] = flow('A', 'F')
    s.relations.push(flow('C', 'B'), flow('F', 'C'))
    expect(filter(s).passed).toBe(true)
  })

  it('needs a cloth', () => {
    const s = filterWithFunnel()
    s.apparatus = s.apparatus.filter((a) => a.type !== 'cloth')
    s.relations = s.relations.filter((r) => r.type === 'in' && r.item === 'F')
    const r = filter(s)
    expect(status(r, 'cloth_present')).toBe('fail')
    expect(r.passed).toBe(false)
  })

  it('needs the cloth placed over the receiving cup or in a funnel resting in it', () => {
    const loose = filterClothOnly()
    loose.relations = loose.relations.filter((r) => r.type !== 'in')
    expect(status(filter(loose), 'cloth_held')).toBe('fail')
    expect(filter(loose).passed).toBe(false)
    const funnelAlone = filterWithFunnel()
    funnelAlone.relations = funnelAlone.relations.filter(
      (r) => !(r.type === 'in' && r.item === 'F'),
    )
    expect(status(filter(funnelAlone), 'funnel_in_cup')).toBe('fail')
    expect(filter(funnelAlone).passed).toBe(false)
  })

  it('needs the liquid poured from the other cup into the cloth', () => {
    const s = filterClothOnly()
    s.relations = s.relations.filter((r) => r.type !== 'flow')
    const r = filter(s)
    expect(status(r, 'pour_into_cloth')).toBe('fail')
    // The optional-funnel tip never makes the incomplete setup pass.
    expect(status(r, 'funnel_optional')).toBe('tip')
    expect(r.passed).toBe(false)
  })

  it('flags liquid that skips the cloth', () => {
    const s = filterClothOnly()
    s.relations.push(flow('A', 'B'))
    const r = filter(s)
    expect(status(r, 'no_bypass')).toBe('fail')
    expect(r.passed).toBe(false)
  })

  it.each([
    ['from the receiving cup into the cloth', flow('B', 'C')],
    ['from the cloth back into the source cup', flow('C', 'A')],
    ['from the receiving cup back into the source cup', flow('B', 'A')],
  ])('rejects a reversed pour %s', (_n, rel) => {
    const s = filterClothOnly()
    s.relations.push(rel)
    const r = filter(s)
    expect(status(r, 'reversed_flow')).toBe('fail')
    expect(r.passed).toBe(false)
  })

  it('does not count a pour from the receiving cup itself as the source', () => {
    const s = filterClothOnly()
    s.relations = [{ type: 'in', item: 'C', holder: 'B', unsure: false }, flow('B', 'C')]
    const r = filter(s)
    expect(status(r, 'pour_into_cloth')).toBe('fail')
    expect(r.passed).toBe(false)
  })

  it('needs the cloth above the liquid it collects', () => {
    const s = filterClothOnly()
    s.apparatus[1] = { ...s.apparatus[1], y: 185 }
    const r = filter(s)
    expect(status(r, 'cloth_above')).toBe('fail')
    expect(r.passed).toBe(false)
  })

  it('never asks a filtering drawing for the evaporating dish, and rejects one drawn in', () => {
    expect(filter(filterClothOnly()).checks.some((x) => x.id.startsWith('dish'))).toBe(false)
    const s = filterClothOnly()
    s.apparatus.push(evaporateSetup().apparatus[1])
    const r = filter(s)
    expect(status(r, 'other_step')).toBe('fail')
    expect(r.passed).toBe(false)
  })
})

describe('evaporate step (do-evaporate)', () => {
  it('passes with the filtrate poured into a shallow dish, and always shows sun-only', () => {
    const r = evaporate(evaporateSetup())
    expect(r.passed).toBe(true)
    expect(status(r, 'dish_present')).toBe('pass')
    expect(status(r, 'dish_filled')).toBe('pass')
    expect(status(r, 'sun_only')).toBe('info')
  })

  it('needs the dish', () => {
    const s = evaporateSetup()
    s.apparatus = s.apparatus.filter((a) => a.type !== 'shallow_dish')
    s.relations = []
    const r = evaporate(s)
    expect(status(r, 'dish_present')).toBe('fail')
    expect(status(r, 'sun_only')).toBe('info')
    expect(r.passed).toBe(false)
  })

  it('needs the pour into the dish (no longer only a tip)', () => {
    const s = evaporateSetup()
    s.relations = []
    const r = evaporate(s)
    expect(status(r, 'dish_filled')).toBe('fail')
    expect(r.passed).toBe(false)
  })

  it('rejects a pour out of the dish', () => {
    const s = evaporateSetup()
    s.relations = [flow('D', 'B')]
    const r = evaporate(s)
    expect(status(r, 'dish_filled')).toBe('fail')
    expect(status(r, 'reversed_flow')).toBe('fail')
    expect(r.passed).toBe(false)
  })

  it('never asks for the cloth or funnel, and rejects them drawn in', () => {
    expect(
      evaporate(evaporateSetup()).checks.some(
        (x) => x.id.startsWith('cloth') || x.id.startsWith('funnel'),
      ),
    ).toBe(false)
    const s = evaporateSetup()
    s.apparatus.push(filterClothOnly().apparatus[1])
    expect(status(evaporate(s), 'other_step')).toBe('fail')
    expect(evaporate(s).passed).toBe(false)
  })
})

describe('rules for both steps', () => {
  it('fails either step when a flame, candle or stove is drawn; evaporating keeps sun-only', () => {
    const f = filterWithFunnel()
    f.heatSource = true
    expect(status(filter(f), 'flame')).toBe('fail')
    expect(filter(f).passed).toBe(false)
    const e = evaporateSetup()
    e.heatSource = true
    const r = evaporate(e)
    expect(status(r, 'flame')).toBe('fail')
    expect(status(r, 'sun_only')).toBe('info')
    expect(r.passed).toBe(false)
  })

  it('never passes with unreviewed AI items or relations', () => {
    const item = filterWithFunnel()
    item.apparatus[1] = { ...item.apparatus[1], unsure: true }
    expect(status(filter(item), 'review')).toBe('fail')
    expect(filter(item).passed).toBe(false)
    const rel = evaporateSetup()
    rel.relations[0] = { ...rel.relations[0], unsure: true }
    expect(status(evaporate(rel), 'review')).toBe('fail')
    expect(evaporate(rel).passed).toBe(false)
  })

  it('a correct setup for one step never passes the other step', () => {
    expect(filter(evaporateSetup()).passed).toBe(false)
    expect(evaporate(filterWithFunnel()).passed).toBe(false)
  })

  it('has no rules, and never passes, at a step without a drawable setup', () => {
    for (const stepId of ['do-settle', 'filter', ''])
      expect(checkSetup(LESSON, stepId, filterWithFunnel())).toEqual({ checks: [], passed: false })
    expect(checkSetup('simple-circuits', 'do-filter', filterWithFunnel()).passed).toBe(false)
  })
})
