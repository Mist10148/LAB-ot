import type { Lesson, Mode } from '@/content/types'

/**
 * Modes a group can start for a lesson (PRD §8.3): those the lesson supports, narrowed
 * by the teacher's assignment (P6-05), and only camera-free Virtual on a device without
 * a camera. Used by the lesson page and by the Full Kit check's "choose another mode".
 */
export function availableModes(
  lesson: Pick<Lesson, 'modes'>,
  opts: { camera: boolean; allowed?: readonly Mode[] | null },
): Mode[] {
  return lesson.modes.filter(
    (m) => (m === 'virtual' || opts.camera) && (!opts.allowed || opts.allowed.includes(m)),
  )
}

/**
 * Modes an open session may switch to (P5-11): another mode the group could start here
 * (lesson, device and teacher assignment all allow it). Switching into Full Kit is not
 * offered, because its kit check belongs before the first step.
 */
export function switchTargets(current: Mode, available: readonly Mode[]): Mode[] {
  return available.filter((m) => m !== current && m !== 'full_kit')
}

/**
 * Whether a step shows the virtual bench (or, in circuit lessons, the circuit board on
 * its circuit steps). Both belong to Virtual mode only: Full Kit and Improvised never mix
 * in virtual stand-ins (P5-13). A lesson whose bench has no vessels (separating-mixtures,
 * which reaches Virtual for its Paper Mode pathway, P5-14) shows no bench: the group
 * follows the steps and reads each step's result instead.
 */
export function showsBench(
  mode: Mode,
  step: { bench?: { circuit?: unknown } },
  steps: readonly { bench?: { circuit?: unknown } }[],
  hasBench = true,
): boolean {
  if (mode !== 'virtual') return false
  const circuitLesson = steps.some((s) => s.bench?.circuit)
  return circuitLesson ? !!step.bench?.circuit : hasBench
}

/**
 * Whether the lesson has something to show on the Virtual bench: vessels from its own
 * virtual setup or its colour guide, or circuit steps for the circuit board. Mirrors
 * `virtualSetup` without loading the reaction engine.
 */
export function lessonHasBench(lesson: Pick<Lesson, 'virtual' | 'colorGuide' | 'stages'>): boolean {
  if (lesson.stages.some((st) => st.steps.some((s) => s.bench?.circuit))) return true
  if (lesson.virtual) return Object.keys(lesson.virtual.vessels).length > 0
  return (lesson.colorGuide?.regions.length ?? 0) > 0
}
