import { useMemo, useSyncExternalStore } from 'react'
import { liveQuery, type Subscription } from 'dexie'
import { getLesson, labBook, lessons } from '@/content'
import type { LabEvent } from '@/features/assessment/events'
import { useFinderStore } from '@/features/finder/store'
import { useAuth } from '@/lib/auth'
import { db, isDemoSessionId, type SessionRecord } from '@/lib/db'
import { useSettings } from '@/lib/settings'
import { collectedMaterials } from './almanac'
import { labBookFrom, type LabBookView } from '@/features/labbook/unlock'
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
  weekStartOf,
  weekQuests,
  type AcceptedAt,
  type QuestId,
  type QuestState,
} from './quests'
import { groupKey, useQuestStore } from './questStore'

const EMPTY_S: SessionRecord[] = []
const EMPTY_E: LabEvent[] = []

interface ChallengeData {
  sessions: SessionRecord[]
  events: LabEvent[]
  ready: boolean
}

/**
 * One shared live query for every Challenge Mode view (perf): Home, its quest card and
 * the Missions extras each used to read the whole events table on every write. The last
 * result is kept after the last view unmounts, so the next page shows at once.
 */
let data: ChallengeData = { sessions: EMPTY_S, events: EMPTY_E, ready: false }
const listeners = new Set<() => void>()
let subscription: Subscription | null = null

function subscribeData(fn: () => void) {
  listeners.add(fn)
  if (!subscription) {
    subscription = liveQuery(() =>
      // Demo sessions and the demo path's events never count (P8-212).
      Promise.all([
        db.sessions.filter((s) => !s.demo).toArray(),
        db.events.filter((e) => !isDemoSessionId(e.sessionId)).toArray(),
      ]),
    ).subscribe({
      next: ([sessions, events]) => {
        data = { sessions, events, ready: true }
        for (const l of listeners) l()
      },
      error: (err: unknown) => console.error('LAB-ot: could not read challenge data', err),
    })
  }
  return () => {
    listeners.delete(fn)
    if (!listeners.size) {
      subscription?.unsubscribe()
      subscription = null
    }
  }
}

/** Live Challenge Mode data for this device. */
export function useChallengeData(): ChallengeData {
  return useSyncExternalStore(
    subscribeData,
    () => data,
    () => data,
  )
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
  /** Stars earned on this phone this week (the personal lantern with no class). */
  weekStars: number
  /** Material id -> first time found (Lab Almanac). */
  almanac: Map<string, number>
  /** Lessons and tools found, for the Lab Book (P8-188). */
  labBook: LabBookView
}

/** The last computed view, shared by every component with the same inputs (perf). */
let lastView: { key: readonly unknown[]; view: ChallengeView } | null = null
const sameKey = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((x, i) => Object.is(x, b[i]))

export function useChallenge(): ChallengeView {
  const { sessions, events, ready } = useChallengeData()
  const group = useCurrentGroup()
  const choices = useQuestChoices(group)
  const finderSeen = useFinderStore((s) => s.seen)
  return useMemo(() => {
    // Same data, group, quest choices and day: reuse the view another component computed.
    const key = [
      sessions,
      events,
      ready,
      group?.name,
      group?.classId,
      choices.accepted,
      choices.acceptedAt,
      finderSeen,
      new Date().toDateString(),
    ]
    if (lastView && sameKey(lastView.key, key)) return lastView.view
    const view = buildView(sessions, events, ready, group, choices, finderSeen)
    lastView = { key, view }
    return view
  }, [sessions, events, ready, group, choices, finderSeen])
}

function buildView(
  sessions: SessionRecord[],
  events: LabEvent[],
  ready: boolean,
  group: ProgressOptions['group'],
  choices: QuestChoices,
  finderSeen: Parameters<typeof collectedMaterials>[2],
): ChallengeView {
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
  const almanac = collectedMaterials(mine.events, (id) => lessonOf.get(id), finderSeen)
  return {
    ...progress,
    ready,
    week,
    stars: deviceStars(sessions),
    weekStars: weekStars(sessions, now),
    quests: weekQuests(
      mine.sessions,
      mine.events,
      choices.accepted?.[week] ?? [],
      now,
      choices.acceptedAt?.[week],
    ),
    almanac,
    labBook: labBookFrom(mine.sessions, mine.events, { lessons, tools: labBook.tools }, almanac),
  }
}

/**
 * Stars finished this week (Monday to Sunday) on this phone: a student alone lights a
 * personal lantern with these (solo mode). A week that starts again begins a new
 * lantern; nothing is ever taken away from the stars and points already earned.
 */
export function weekStars(sessions: readonly SessionRecord[], now: number): number {
  const start = weekStartOf(now)
  return sessions
    .filter((s) => !s.demo && s.status === 'completed' && (s.completedAt ?? s.updatedAt) >= start)
    .reduce((n, s) => n + (s.score?.stars.length ?? 0), 0)
}

/** Stars on every completed (non-demo) session on this phone: the whole class's light. */
export function deviceStars(sessions: readonly SessionRecord[]): number {
  return sessions
    .filter((s) => !s.demo && s.status === 'completed')
    .reduce((n, s) => n + (s.score?.stars.length ?? 0), 0)
}
