/**
 * Mission path unlocks (P7-13). A node is open when any node listed in `after`
 * is done (default: the node before it in the whole path). "Soon" nodes are
 * catalog experiments without a lesson yet: they show, but never open.
 */
import type { MissionNode, MissionsFile } from '@/content/types'
import type { ChallengeProgress } from './progress'

export type NodeState = 'done' | 'open' | 'locked' | 'soon'

export function nodeDone(
  node: MissionNode,
  p: Pick<ChallengeProgress, 'completedLessons' | 'fixedChallenges'>,
): boolean {
  if (node.kind === 'lesson') return p.completedLessons.has(node.lessonId)
  if (node.kind === 'bughunt') return p.fixedChallenges.has(`${node.lessonId}:${node.challengeId}`)
  return false
}

export function missionStates(
  file: MissionsFile,
  p: Pick<ChallengeProgress, 'completedLessons' | 'fixedChallenges'>,
): Map<string, NodeState> {
  const flat = file.units.flatMap((u) => u.nodes)
  const done = new Set(flat.filter((n) => nodeDone(n, p)).map((n) => n.id))
  const states = new Map<string, NodeState>()
  flat.forEach((n, i) => {
    if (done.has(n.id)) return states.set(n.id, 'done')
    const after = n.after ?? (i > 0 ? [flat[i - 1].id] : [])
    // A "soon" node in the chain counts as passed so later nodes are not blocked by it.
    const open = after.length === 0 || after.some((a) => done.has(a) || states.get(a) === 'soon')
    states.set(n.id, n.kind === 'soon' ? (open ? 'soon' : 'locked') : open ? 'open' : 'locked')
  })
  return states
}

/** The first open node: what Home suggests next. */
export function nextMission(
  file: MissionsFile,
  states: Map<string, NodeState>,
): MissionNode | undefined {
  return file.units.flatMap((u) => u.nodes).find((n) => states.get(n.id) === 'open')
}
