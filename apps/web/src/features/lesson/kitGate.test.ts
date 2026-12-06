// P5-10: the Full Kit materials check. Only the group's confirmations count; camera
// matches are suggestions; optional materials never block; quantities come from the lesson.
import { getLesson, materialById } from '@/content'
import { buildInventory } from '@/features/finder/inventory'
import { resolveMaterials } from '@/features/rules/engine'
import { materialsFile } from '@/content'
import { kitStatus, seenEnough } from './kitGate'
import { availableModes } from './modes'

const lesson = getLesson('separating-mixtures')!
const required = lesson.materials.filter((m) => m.required).map((m) => m.id)
const optional = lesson.materials.filter((m) => !m.required).map((m) => m.id)
const cameraSees = (counts: Record<string, number>) =>
  resolveMaterials(
    lesson,
    buildInventory(new Map(Object.entries(counts)), materialsFile.materials),
    materialById,
    new Set(),
  )

describe('kitStatus', () => {
  it('passes with the checklist alone, no camera', () => {
    const k = kitStatus(lesson, required)
    expect(k.ready).toBe(true)
    expect(k.missing).toEqual([])
  })

  it('does not require optional materials', () => {
    expect(optional.length).toBeGreaterThan(0)
    expect(
      kitStatus(lesson, required)
        .items.filter((i) => !i.confirmed)
        .map((i) => i.id),
    ).toEqual(optional)
    expect(kitStatus(lesson, required).ready).toBe(true)
  })

  it('lists each missing required item with the quantity the lesson needs', () => {
    const k = kitStatus(
      lesson,
      required.filter((id) => id !== 'cups'),
    )
    expect(k.ready).toBe(false)
    expect(k.missing).toEqual([expect.objectContaining({ id: 'cups', quantity: 2 })])
  })

  it('treats camera matches as suggestions until the group confirms them', () => {
    const seen = cameraSees({ cup: 2 })
    const k = kitStatus(lesson, [], seen)
    const cups = k.items.find((i) => i.id === 'cups')!
    expect(cups.seen).toBe(2)
    expect(seenEnough(cups)).toBe(true)
    expect(cups.confirmed).toBe(false)
    expect(k.ready).toBe(false)
  })

  it('passes once the group accepts the camera suggestions and ticks the rest', () => {
    const seen = cameraSees({ cup: 2 })
    const accepted = ['cups', ...required.filter((id) => id !== 'cups')]
    expect(kitStatus(lesson, accepted, seen).ready).toBe(true)
  })

  it('does not offer to accept a camera count that is short of the lesson quantity', () => {
    const cups = kitStatus(lesson, [], cameraSees({ cup: 1 })).items.find((i) => i.id === 'cups')!
    expect(cups.seen).toBe(1)
    expect(seenEnough(cups)).toBe(false)
  })

  it('never counts virtual stand-ins as real equipment', () => {
    const virtual = resolveMaterials(lesson, new Map(), materialById, new Set(required))
    const k = kitStatus(lesson, [], virtual)
    expect(k.ready).toBe(false)
    expect(k.items.every((i) => i.seen === 0)).toBe(true)
  })
})

describe('availableModes (teacher assignment and device)', () => {
  const all = getLesson('red-cabbage-ph')!
  it('keeps only the modes the teacher allowed', () => {
    expect(availableModes(all, { camera: true, allowed: ['improvised'] })).toEqual(['improvised'])
    expect(availableModes(all, { camera: true, allowed: ['full_kit', 'virtual'] })).toEqual([
      'full_kit',
      'virtual',
    ])
  })
  it('offers only Virtual without a camera, and every lesson mode without an assignment', () => {
    expect(availableModes(all, { camera: false })).toEqual(['virtual'])
    expect(availableModes(all, { camera: true })).toEqual(all.modes)
  })
})
