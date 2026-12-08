import type { Lesson } from '@/content/types'
import { lessonHasBench } from '@/features/lesson/modes'

/** Circuit boards and lessons without a 3D bench do not use the marker-mat overlay. */
export function supportsArMat(lesson: Pick<Lesson, 'modes' | 'virtual' | 'colorGuide' | 'stages'>) {
  return (
    lesson.modes.includes('virtual') &&
    lessonHasBench(lesson) &&
    !lesson.stages.some((stage) => stage.steps.some((step) => step.bench?.circuit))
  )
}
