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
