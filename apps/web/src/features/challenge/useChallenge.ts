import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getLesson } from '@/content'
import type { LabEvent } from '@/features/assessment/events'
import { useFinderStore } from '@/features/finder/store'
import { useAuth } from '@/lib/auth'
import { db, type SessionRecord } from '@/lib/db'
import { useSettings } from '@/lib/settings'
import { collectedMaterials } from './almanac'
import {
  computeProgress,
  isLooseEvent,
  levelFor,
  sessionInGroup,
  type ChallengeProgress,
  type ProgressOptions,
} from './progress'
import {
  questBonus,
  weekKey,
  weekQuests,
  type AcceptedAt,
  type QuestId,
  type QuestState,
} from './quests'
import { groupKey, useQuestStore } from './questStore'

const EMPTY_S: SessionRecord[] = []
const EMPTY_E: LabEvent[] = []

/** Live Challenge Mode data for this device. */
export function useChallengeData(): {
  sessions: SessionRecord[]
  events: LabEvent[]
  ready: boolean
} {
  const sessions = useLiveQuery(() => db.sessions.filter((s) => !s.demo).toArray(), [])
  const events = useLiveQuery(() => db.events.toArray(), [])
  return {
    sessions: sessions ?? EMPTY_S,
    events: events ?? EMPTY_E,
    ready: sessions !== undefined && events !== undefined,
  }
}

/** The group this phone is set to (Settings), so groups sharing a phone stay separate. */
export function useCurrentGroup(): ProgressOptions['group'] {
  const name = useSettings((s) => s.groupName).trim()
  const classId = useAuth((a) => a.classId)
  return useMemo(() => (name ? { name, classId } : undefined), [name, classId])
}

/** Sessions and events of one group (all of this device's when no group is set). */
export function groupData(
  sessions: readonly SessionRecord[],
  events: readonly LabEvent[],
  group: ProgressOptions['group'],
) {
  const mine = sessions.filter((s) => sessionInGroup(s, group))
  const ids = new Set(mine.map((s) => s.id))
  const name = group?.name.trim().toLowerCase()
  const evs = events.filter((e) =>
    ids.has(e.sessionId)
      ? true
      : isLooseEvent(e) &&
        (!name ||
          typeof e.payload.group !== 'string' ||
          e.payload.group.trim().toLowerCase() === name),
  )
  return { sessions: mine, events: evs }
}

/** A group's quest choices: accepted ids and when each was accepted, per week. */
export interface QuestChoices {
  accepted?: Readonly<Record<string, readonly QuestId[]>>
  acceptedAt?: Readonly<Record<string, AcceptedAt>>
}

/** The quest choices of a group, from the quest store. */
export function useQuestChoices(group: ProgressOptions['group']): QuestChoices {
  const gk = groupKey(group?.name)
  const accepted = useQuestStore((s) => s.accepted[gk])
  const acceptedAt = useQuestStore((s) => s.acceptedAt?.[gk])
  return useMemo(() => ({ accepted, acceptedAt }), [accepted, acceptedAt])
}

/**
 * Process points plus finished-quest bonuses, and the level they reach. Every view
 * (home, badges, lesson summary) uses this, so the level shown is always the same.
 */
export function withQuestBonus(
  base: ChallengeProgress,
  sessions: readonly SessionRecord[],
  events: readonly LabEvent[],
  group: ProgressOptions['group'],
  choices: QuestChoices,
  { now = Date.now(), excludeSessionId }: { now?: number; excludeSessionId?: string } = {},
): ChallengeProgress {
  const mine = groupData(
    sessions.filter((s) => s.id !== excludeSessionId),
    events.filter((e) => e.sessionId !== excludeSessionId),
    group,
  )
  const bonus = questBonus(
    mine.sessions,
    mine.events,
    choices.accepted ?? {},
    now,
    choices.acceptedAt ?? {},
  )
  const points = base.points + bonus
  return { ...base, points, level: levelFor(points) }
}

export interface ChallengeView extends ChallengeProgress {
  ready: boolean
  /** This week's offered quests with progress. */
  quests: QuestState[]
  week: string
  /** Process stars earned on this phone by every group (the offline class lantern). */
  stars: number
  /** Material id -> first time found (Lab Almanac). */
  almanac: Map<string, number>
}

export function useChallenge(): ChallengeView {
  const { sessions, events, ready } = useChallengeData()
  const group = useCurrentGroup()
  const choices = useQuestChoices(group)
  const finderSeen = useFinderStore((s) => s.seen)
  return useMemo(() => {
    const now = Date.now()
    const week = weekKey(now)
    // Finished quests add a bonus on top of the process points.
    const progress = withQuestBonus(
      computeProgress(sessions, events, { getLesson, group }),
      sessions,
      events,
      group,
      choices,
      { now },
    )
    const mine = groupData(sessions, events, group)
    const lessonOf = new Map(mine.sessions.map((s) => [s.id, getLesson(s.lessonId)]))
    return {
      ...progress,
      ready,
      week,
      stars: deviceStars(sessions),
      quests: weekQuests(
        mine.sessions,
        mine.events,
        choices.accepted?.[week] ?? [],
        now,
        choices.acceptedAt?.[week],
      ),
      almanac: collectedMaterials(mine.events, (id) => lessonOf.get(id), finderSeen),
    }
  }, [sessions, events, ready, group, choices, finderSeen])
}

/** Stars on every completed (non-demo) session on this phone: the whole class's light. */
export function deviceStars(sessions: readonly SessionRecord[]): number {
  return sessions
    .filter((s) => !s.demo && s.status === 'completed')
    .reduce((n, s) => n + (s.score?.stars.length ?? 0), 0)
}
