import { getLesson, miniGames } from '@/content'
import type { LabEvent } from '@/features/assessment/events'
import { collectedMaterials } from './almanac'
import { pickRound } from './games'

const ev = (sessionId: string, payload: Record<string, unknown>, ts: number): LabEvent => ({
  id: `${sessionId}-${ts}`,
  sessionId,
  type: 'material_detected',
  payload,
  clientTs: ts,
})

describe('collectedMaterials (Lab Almanac)', () => {
  const cabbage = getLesson('red-cabbage-ph')!
  it('maps lesson materials to ontology ids, skips virtual ones, keeps the first time', () => {
    const found = collectedMaterials(
      [
        ev('s1', { materialId: 'container', source: 'detected' }, 20),
        ev('s1', { materialId: 'extract', source: 'virtual' }, 30),
        ev('s1', { materialId: 'acid2', source: 'manual' }, 40),
      ],
      () => cabbage,
      { container_clear: 10, salt: 5 },
    )
    expect(found.get('container_clear')).toBe(10)
    expect(found.get('vinegar')).toBe(40)
    expect(found.has('red_cabbage')).toBe(false)
    expect(found.get('salt')).toBe(5)
  })
})

describe('pickRound', () => {
  it('returns a reproducible shuffled subset without repeats', () => {
    const cards = miniGames.safeOrNot
    const a = pickRound(cards, 6, 42)
    expect(a).toHaveLength(6)
    expect(new Set(a.map((c) => c.id)).size).toBe(6)
    expect(pickRound(cards, 6, 42).map((c) => c.id)).toEqual(a.map((c) => c.id))
  })
  it('the data has both safe and unsafe situations, and answers for every liquid', () => {
    expect(miniGames.safeOrNot.some((c) => c.safe)).toBe(true)
    expect(miniGames.safeOrNot.some((c) => !c.safe)).toBe(true)
    const families = new Set(miniGames.colourDetective.families.map((f) => f.id))
    for (const l of miniGames.colourDetective.liquids) expect(families.has(l.answer)).toBe(true)
  })
})
