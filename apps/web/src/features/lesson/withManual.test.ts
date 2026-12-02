import { getLesson } from '@/content'
import type { Inventory } from '@/features/finder/inventory'
import { withManual } from './usePlayer'

describe('withManual (B-03)', () => {
  const lesson = getLesson('red-cabbage-ph')!
  const cups = lesson.materials.find((m) => m.quantity >= 5)!
  const mid = cups.materialIds[0]

  it('tops up a partial camera count to the lesson quantity', () => {
    const seen: Inventory = new Map([[mid, { materialId: mid, count: 3, source: 'detected' }]])
    const inv = withManual(lesson, seen, [cups.id])
    expect(inv.get(mid)).toEqual({ materialId: mid, count: cups.quantity, source: 'manual' })
  })

  it('keeps a camera count that already meets the quantity', () => {
    const seen: Inventory = new Map([[mid, { materialId: mid, count: 6, source: 'detected' }]])
    expect(withManual(lesson, seen, [cups.id]).get(mid)?.count).toBe(6)
  })

  it('does not change the input inventory', () => {
    const seen: Inventory = new Map()
    withManual(lesson, seen, [cups.id])
    expect(seen.size).toBe(0)
  })
})
