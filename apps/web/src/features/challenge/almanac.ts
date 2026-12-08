/**
 * Lab Almanac (ASSESSMENT §7.8): every material a group has really used or scanned
 * becomes a card with its name in English and Filipino, its lab role and a
 * fact. Collecting links the game to the Finder and builds science vocabulary.
 */
import { materialById } from '@/content'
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
  // The substitute a group accepted for a lesson material, per session (P8-159).
  const substitute = new Map<string, string>()
  for (const e of events)
    if (e.type === 'gap_filled' && e.payload.how === 'substitute')
      substitute.set(
        `${e.sessionId}:${String(e.payload.materialId)}`,
        String(e.payload.substituteId),
      )
  for (const e of events) {
    if (e.type !== 'material_detected') continue
    if (e.payload.source === 'virtual') continue
    const id = String(e.payload.materialId)
    const lesson = lessonOfSession(e.sessionId)
    const lm = lesson?.materials.find((m) => m.id === id)
    // A substitute counts as what the group really used, not the item it stands in for.
    if (e.payload.source === 'substitute') {
      note(substitute.get(`${e.sessionId}:${id}`) ?? lm?.materialIds[0], e.clientTs)
      continue
    }
    // "Is this a beaker or a cup?" answers log the ontology id itself (P8-159).
    if (!lm && materialById.has(id)) note(id, e.clientTs)
    else note(lm?.materialIds[0], e.clientTs)
  }
  return found
}
