import { catalogById, getChallenge, getLesson, tr } from '@/content'
import type { Locale, MissionNode } from '@/content/types'

/** Display title of a mission node (lesson, bug hunt or coming-soon catalog entry). */
export function nodeTitle(node: MissionNode, locale: Locale): string {
  if (node.kind === 'lesson') return tr(getLesson(node.lessonId)?.title, locale)
  if (node.kind === 'bughunt')
    return tr(getChallenge(node.lessonId, node.challengeId)?.title, locale)
  return tr(catalogById.get(node.catalogId)?.title, locale)
}

/** Where a mission node leads, or null for nodes without a page yet. */
export function nodeHref(node: MissionNode): string | null {
  if (node.kind === 'lesson') return `/lessons/${node.lessonId}`
  if (node.kind === 'bughunt') return `/challenge/${node.lessonId}/${node.challengeId}`
  return null
}
