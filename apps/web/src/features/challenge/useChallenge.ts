import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getLesson } from '@/content'
import type { LabEvent } from '@/features/assessment/events'
import { useAuth } from '@/lib/auth'
import { db, type SessionRecord } from '@/lib/db'
import { useSettings } from '@/lib/settings'
import { computeProgress, type ChallengeProgress } from './progress'

const EMPTY_S: SessionRecord[] = []
const EMPTY_E: LabEvent[] = []

/** Live Challenge Mode progress for this device's group(s). */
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
export function useCurrentGroup(): { name: string; classId?: string | null } | undefined {
  const name = useSettings((s) => s.groupName).trim()
  const classId = useAuth((a) => a.classId)
  return useMemo(() => (name ? { name, classId } : undefined), [name, classId])
}

export function useChallenge(): ChallengeProgress & { ready: boolean } {
  const { sessions, events, ready } = useChallengeData()
  const group = useCurrentGroup()
  return useMemo(
    () => ({ ...computeProgress(sessions, events, { getLesson, group }), ready }),
    [sessions, events, ready, group],
  )
}
