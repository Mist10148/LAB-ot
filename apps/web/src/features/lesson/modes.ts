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
