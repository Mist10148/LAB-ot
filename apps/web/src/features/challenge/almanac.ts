/**
 * Lab Almanac (ASSESSMENT §7.8): every material a group has really used or scanned
 * becomes a card with its name in English, Filipino and Hiligaynon, its lab role and a
 * fact. Collecting links the game to the Finder and builds science vocabulary.
 */
import type { Lesson } from '@/content/types'
import type { LabEvent } from '@/features/assessment/events'

/**
 * Ontology material ids the group has found, with the first time: materials confirmed
 * in a lesson (camera or "we have it"; virtual ones don't count) and items seen in the
 * Experiment Finder (`finderSeen`).
 */
export function collectedMaterials(
  events: readonly LabEvent[],
  lessonOfSession: (sessionId: string) => Lesson | undefined,
  finderSeen: Readonly<Record<string, number>> = {},
): Map<string, number> {
  const found = new Map<string, number>()
  const note = (id: string | undefined, ts: number) => {
    if (!id) return
    const prev = found.get(id)
    if (prev === undefined || ts < prev) found.set(id, ts)
  }
  for (const [id, ts] of Object.entries(finderSeen)) note(id, ts)
  for (const e of events) {
    if (e.type !== 'material_detected') continue
    if (e.payload.source === 'virtual') continue
    const lesson = lessonOfSession(e.sessionId)
    const lm = lesson?.materials.find((m) => m.id === e.payload.materialId)
    note(lm?.materialIds[0], e.clientTs)
  }
  return found
}
