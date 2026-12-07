// P7-05: correcting the recognized diagram keeps it within the lesson's spec.
import { describe, expect, it } from 'vitest'
import {
  PAPER_SETUPS,
  SHEET_MM,
  stepSpec,
  validateSetup,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'
import {
  addFlow,
  addItem,
  canAdd,
  confirmItem,
  confirmRelation,
  emptySetup,
  holderOf,
  holderOptions,
  needsReview,
  removeItem,
  removeRelation,
  reverseFlow,
  setHolder,
  updateItem,
} from './setupEdit'
import { evaporateSetup, filterWithFunnel } from './setupFixtures'

const spec = PAPER_SETUPS['separating-mixtures']

describe('diagram correction', () => {
  it('adds a missed item up to the lesson quantity', () => {
    let s = emptySetup()
    s = addItem(s, spec, 'cup', 'Cup A')
    s = addItem(s, spec, 'cup', 'Cup B')
    expect(canAdd(s, spec, 'cup')).toBe(false)
    expect(addItem(s, spec, 'cup', 'Cup C')).toBe(s)
    expect(new Set(s.apparatus.map((a) => a.id)).size).toBe(2)
    expect(validateSetup(s, spec).ok).toBe(true)
  })

  it('removes a mistaken item with every relationship that mentions it', () => {
    const s = removeItem(filterWithFunnel(), 'F')
    expect(s.apparatus.some((a) => a.id === 'F')).toBe(false)
    expect(s.relations).toEqual([{ type: 'flow', from: 'A', to: 'C', unsure: false }])
    expect(validateSetup(s, spec).ok).toBe(true)
  })

  it('corrects labels and keeps positions on the sheet', () => {
    let s = updateItem(filterWithFunnel(), spec, 'A', { label: 'Baso <A>' })
    expect(s.apparatus[0].label).toBe('Baso A')
    s = updateItem(s, spec, 'A', { x: 500, y: -20 })
    const a = s.apparatus[0]
    expect(a.x + a.w).toBeLessThanOrEqual(SHEET_MM.w)
    expect(a.y).toBe(0)
    s = updateItem(s, spec, 'A', { w: 0.2 })
    expect(s.apparatus[0].w).toBeGreaterThanOrEqual(3)
    expect(validateSetup(s, spec).ok).toBe(true)
  })

  it('changes a type only within the lesson quantities and drops relationships that no longer fit', () => {
    const s = filterWithFunnel()
    // A second funnel is not allowed (the lesson has one).
    expect(updateItem(s, spec, 'C', { type: 'funnel' })).toBe(s)
    // The cloth becomes the dish: its "in funnel" placement and the pour into it stay only if allowed.
    const t = updateItem(s, spec, 'C', { type: 'shallow_dish' })
    expect(t.apparatus.find((a) => a.id === 'C')?.type).toBe('shallow_dish')
    expect(t.relations.some((r) => r.type === 'in' && r.item === 'C')).toBe(false)
    expect(validateSetup(t, spec).ok).toBe(true)
  })

  it('corrects where things sit', () => {
    let s = filterWithFunnel()
    expect(holderOptions(s, spec, 'C').map((a) => a.id)).toEqual(['A', 'F', 'B'])
    s = setHolder(s, spec, 'C', 'B')
    expect(holderOf(s, 'C')).toBe('B')
    expect(s.relations.filter((r) => r.type === 'in' && r.item === 'C')).toHaveLength(1)
    // A cup cannot rest in a funnel.
    expect(setHolder(s, spec, 'B', 'F')).toBe(s)
    s = setHolder(s, spec, 'C', null)
    expect(holderOf(s, 'C')).toBeUndefined()
  })

  it('corrects where liquid is poured', () => {
    let s = filterWithFunnel()
    s = addFlow(s, spec, 'A', 'F')
    expect(s.relations.filter((r) => r.type === 'flow')).toHaveLength(2)
    expect(addFlow(s, spec, 'A', 'F')).toBe(s) // no duplicates
    expect(addFlow(s, spec, 'A', 'A')).toBe(s) // not into itself
    s = removeRelation(s, s.relations.length - 1)
    expect(s.relations.filter((r) => r.type === 'flow')).toHaveLength(1)
    expect(validateSetup(s, spec).ok).toBe(true)
  })

  it('counts unsure items and relationships until the student confirms or edits them', () => {
    let s = filterWithFunnel()
    s.apparatus[1] = { ...s.apparatus[1], unsure: true }
    s.apparatus[2] = { ...s.apparatus[2], unsure: true }
    s.relations[2] = { ...s.relations[2], unsure: true }
    expect(needsReview(s)).toBe(3)
    s = confirmItem(s, 'F')
    s = updateItem(s, spec, 'C', { label: 'Tela' })
    expect(needsReview(s)).toBe(1)
    s = confirmRelation(s, 2)
    expect(needsReview(s)).toBe(0)
  })
})

describe('turning a pour arrow round (P7-24)', () => {
  it('reverses a flow the step allows both ways, and marks it reviewed', () => {
    const filter = stepSpec('separating-mixtures', 'do-filter')!
    const s = filterWithFunnel()
    s.relations[2] = { type: 'flow', from: 'C', to: 'A', unsure: true }
    const out = reverseFlow(s, filter, 2)
    expect(out.relations[2]).toEqual({ type: 'flow', from: 'A', to: 'C', unsure: false })
  })

  it('leaves the setup unchanged when the reversed pour is not allowed in the step', () => {
    const evaporate = stepSpec('separating-mixtures', 'do-evaporate')!
    const s = evaporateSetup()
    // At the evaporating step liquid never flows out of the dish.
    expect(reverseFlow(s, evaporate, 0)).toBe(s)
    // Not a flow, or no such relation.
    const f = filterWithFunnel()
    expect(reverseFlow(f, stepSpec('separating-mixtures', 'do-filter')!, 0)).toBe(f)
    expect(reverseFlow(f, stepSpec('separating-mixtures', 'do-filter')!, 9)).toBe(f)
  })
})
