// Issue: the camera can match the wrong object (an earphone case read as a clear cup).
// "Not right" stops counting the camera's match; the group can still vouch by hand.
import { getLesson, materialById } from '@/content'
import type { Inventory } from '@/features/finder/inventory'
import { resolveMaterials } from '@/features/rules/engine'
import { emptyProgress } from './session'
import { withManual, withoutRejected } from './usePlayer'

const lesson = getLesson('separating-mixtures')!
const cups = lesson.materials.find((m) => m.id === 'cups')!
const mid = cups.materialIds[0]
const seen: Inventory = new Map([[mid, { materialId: mid, count: 2, source: 'detected' }]])
const states = (manual: string[] = [], virtual: string[] = []) =>
  resolveMaterials(lesson, withManual(lesson, seen, manual), materialById, new Set(virtual))

describe('withoutRejected', () => {
  it('stops counting a camera match the group marked as wrong', () => {
    expect(states().cups.source).toBe('detected')
    expect(withoutRejected(lesson, states(), ['cups']).cups).toEqual({ count: 0, source: 'none' })
  })

  it('keeps items the group confirmed by hand or filled virtually', () => {
    expect(withoutRejected(lesson, states(['cups']), ['cups'], ['cups']).cups).toEqual({
      count: cups.quantity,
      source: 'manual',
    })
    const virtual = resolveMaterials(lesson, new Map(), materialById, new Set(['cups']))
    expect(withoutRejected(lesson, virtual, ['cups']).cups.source).toBe('virtual')
  })

  it('leaves other materials and the input untouched', () => {
    const before = states()
    const after = withoutRejected(lesson, before, ['cloth'])
    expect(after.cups).toEqual(before.cups)
    expect(before.cups.source).toBe('detected')
    expect(withoutRejected(lesson, before, [])).toBe(before)
  })

  it('starts every session with nothing rejected', () => {
    expect(emptyProgress().rejected).toEqual([])
  })
})
