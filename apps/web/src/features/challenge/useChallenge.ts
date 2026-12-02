import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getLesson } from '@/content'
import type { LabEvent } from '@/features/assessment/events'
import { db, type SessionRecord } from '@/lib/db'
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

export function useChallenge(): ChallengeProgress & { ready: boolean } {
  const { sessions, events, ready } = useChallengeData()
  return useMemo(
    () => ({ ...computeProgress(sessions, events, { getLesson }), ready }),
    [sessions, events, ready],
  )
}
