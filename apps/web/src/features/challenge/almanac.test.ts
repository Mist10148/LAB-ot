import { getLesson } from '@/content'
import type { LabEvent } from '@/features/assessment/events'
import { collectedMaterials } from './almanac'

const lesson = getLesson('red-cabbage-ph')!
const ev = (type: LabEvent['type'], payload: Record<string, unknown>, ts = 1): LabEvent => ({
  id: `${type}-${ts}`,
  sessionId: 's1',
  type,
  payload,
  clientTs: ts,
})
const collect = (events: LabEvent[]) => collectedMaterials(events, () => lesson)

describe('collectedMaterials (Almanac, P8-159)', () => {
  it('credits a lesson material by its first ontology id, and never a virtual one', () => {
    const lm = lesson.materials[0]
    const found = collect([
      ev('material_detected', { materialId: lm.id, source: 'detected' }, 5),
      ev('material_detected', { materialId: lesson.materials[1].id, source: 'virtual' }, 6),
    ])
    expect([...found.keys()]).toEqual([lm.materialIds[0]])
  })

  it('credits the answer to "beaker or cup?", which logs an ontology id', () => {
    const found = collect([
      ev('material_detected', { materialId: 'container_clear', source: 'manual' }),
    ])
    expect(found.has('container_clear')).toBe(true)
  })

  it('credits the substitute a group really used, not the item it replaced', () => {
    const lm = lesson.materials.find((m) => m.materialIds.length)!
    const found = collect([
      ev('gap_filled', { materialId: lm.id, how: 'substitute', substituteId: 'bowl' }, 1),
      ev('material_detected', { materialId: lm.id, source: 'substitute' }, 2),
    ])
    expect(found.has('bowl')).toBe(true)
    expect(found.has(lm.materialIds[0])).toBe(false)
  })

  it('keeps the earliest time and merges Finder sightings', () => {
    const found = collectedMaterials(
      [ev('material_detected', { materialId: 'container_clear', source: 'manual' }, 50)],
      () => lesson,
      { container_clear: 10, spoon: 20 },
    )
    expect(found.get('container_clear')).toBe(10)
    expect(found.get('spoon')).toBe(20)
  })
})
