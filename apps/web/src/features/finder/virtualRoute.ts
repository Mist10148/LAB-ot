import type { Lesson, Mode } from '@/content/types'
import { availableModes } from '@/features/lesson/modes'
import type { Suggestion } from './score'

/**
 * Whether the Finder may offer Virtual mode for an experiment (P5-13): it has a guided
 * lesson with a Virtual mode, and the teacher's assignment (if any) allows Virtual.
 */
export function canStartVirtual(
  lesson: Pick<Lesson, 'modes'> | undefined,
  allowed?: readonly Mode[] | null,
): boolean {
  return !!lesson && availableModes(lesson, { camera: false, allowed }).includes('virtual')
}

/**
 * The "virtual" tier means the group cannot set the experiment up for real but can run
 * the whole lesson in Virtual mode. A virtual item is never shown as a physical stand-in,
 * so when Virtual cannot be started the suggestion is dropped instead of promising it.
 */
export function routeVirtualTier(
  suggestions: readonly Suggestion[],
  canVirtual: (entryId: string) => boolean,
): Suggestion[] {
  return suggestions.filter((s) => s.tier !== 'virtual' || canVirtual(s.entry.id))
}

/**
 * Where a suggestion's button goes. A virtual-tier card starts the lesson with Virtual
 * preselected; every other card opens the lesson page, where the group picks a mode.
 */
export function suggestionHref(s: Pick<Suggestion, 'tier' | 'entry'>, canVirtual: boolean) {
  return s.tier === 'virtual' && canVirtual
    ? `/lessons/${s.entry.id}?tier=virtual`
    : `/lessons/${s.entry.id}`
}
