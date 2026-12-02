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
import { questBonus, weekKey, weekQuests, type QuestState } from './quests'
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

export interface ChallengeView extends ChallengeProgress {
  ready: boolean
  /** This week's offered quests with progress. */
  quests: QuestState[]
  week: string
  /** Material id -> first time found (Lab Almanac). */
  almanac: Map<string, number>
}

export function useChallenge(): ChallengeView {
  const { sessions, events, ready } = useChallengeData()
  const group = useCurrentGroup()
  const gk = groupKey(group?.name)
  const acceptedByWeek = useQuestStore((s) => s.accepted[gk])
  const finderSeen = useFinderStore((s) => s.seen)
  return useMemo(() => {
    const now = Date.now()
    const week = weekKey(now)
    const base = computeProgress(sessions, events, { getLesson, group })
    const mine = groupData(sessions, events, group)
    // Finished quests add a bonus on top of the process points.
    const bonus = questBonus(mine.sessions, mine.events, acceptedByWeek ?? {}, now)
    const points = base.points + bonus
    const lessonOf = new Map(mine.sessions.map((s) => [s.id, getLesson(s.lessonId)]))
    return {
      ...base,
      points,
      level: levelFor(points),
      ready,
      week,
      quests: weekQuests(mine.sessions, mine.events, acceptedByWeek?.[week] ?? [], now),
      almanac: collectedMaterials(mine.events, (id) => lessonOf.get(id), finderSeen),
    }
  }, [sessions, events, ready, group, acceptedByWeek, finderSeen])
}
