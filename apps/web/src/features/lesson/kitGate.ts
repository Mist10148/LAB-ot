/**
 * Preparation check before the guided steps (Full Kit P5-10, Improvised P5-12). The group
 * confirms that every required lesson material is there in the quantity the lesson needs.
 * A camera scan only suggests what it saw; nothing counts until the group confirms it.
 * In Improvised, a documented substitute the group accepts also covers a material (see
 * substitutes.ts). Optional materials never block the start, and virtual stand-ins never
 * count as real materials.
 */
import type { Lesson, Mode } from '@/content/types'
import type { MaterialState } from '@/features/rules/engine'

export interface KitItem {
  /** Lesson material id. */
  id: string
  quantity: number
  required: boolean
  /** The group confirmed it (checklist tick, or a camera suggestion the group accepted). */
  confirmed: boolean
  /** How many the camera currently sees (a suggestion only; 0 without a scan). */
  seen: number
  /** Substitute material id the group accepted instead (Improvised only). */
  substitute?: string
  /** Confirmed, or covered by an accepted substitute. */
  covered: boolean
}

export interface KitStatus {
  items: KitItem[]
  /** Every required material is confirmed. */
  ready: boolean
  /** Required materials still to confirm, with the quantity the lesson needs. */
  missing: KitItem[]
}

/**
 * @param confirmed lesson material ids the group confirmed (the session's `manual` list;
 *   a confirmation always stands for the lesson's full quantity, as in `withManual`)
 * @param camera material states built from camera detections only (no manual or virtual
 *   sources), used for suggestions
 */
export function kitStatus(
  lesson: Pick<Lesson, 'materials'>,
  confirmed: readonly string[],
  camera: Readonly<Record<string, MaterialState>> = {},
  /** Lesson material id -> accepted substitute material id (Improvised). */
  substitutes: Readonly<Record<string, string>> = {},
): KitStatus {
  const items = lesson.materials.map((m) => {
    const st = camera[m.id]
    const fromCamera = st && (st.source === 'detected' || st.source === 'substitute')
    const isConfirmed = confirmed.includes(m.id)
    const substitute = isConfirmed ? undefined : substitutes[m.id]
    return {
      id: m.id,
      quantity: m.quantity,
      required: m.required,
      confirmed: isConfirmed,
      seen: fromCamera ? st.count : 0,
      ...(substitute ? { substitute } : {}),
      covered: isConfirmed || !!substitute,
    }
  })
  const missing = items.filter((i) => i.required && !i.covered)
  return { items, ready: missing.length === 0, missing }
}

/** The camera sees enough of this item for the group to accept the suggestion. */
export const seenEnough = (i: KitItem) => i.seen >= i.quantity

/**
 * Does this session still need its preparation check? Only Full Kit and Improvised
 * sessions created with the check (`kitReady: false`); sessions saved before P5-10/P5-12
 * have no flag and start as before.
 */
export const needsKitCheck = (mode: Mode, progress: { kitReady?: boolean }) =>
  (mode === 'full_kit' || mode === 'improvised') && progress.kitReady === false
