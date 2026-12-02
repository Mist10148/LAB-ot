import { useEffect, useState } from 'react'
import type { LabEvent } from '@/features/assessment/events'
import type { SessionRecord } from '@/lib/db'
import { fetchCheckEvents, fetchClassSessions, subscribeClassSessions } from './api'

export interface ClassDashboard {
  sessions: SessionRecord[]
  events: LabEvent[]
  loading: boolean
  error: string | null
  live: boolean
}

/** Upsert a session into a list kept newest-first. */
export function mergeSession(list: readonly SessionRecord[], s: SessionRecord): SessionRecord[] {
  return [s, ...list.filter((x) => x.id !== s.id)].sort((a, b) => b.updatedAt - a.updatedAt)
}

/** Server sessions for one class, kept live with Realtime (P6-10). */
export function useClassDashboard(classId: string | null): ClassDashboard {
  const [state, setState] = useState<ClassDashboard>({
    sessions: [],
    events: [],
    loading: false,
    error: null,
    live: false,
  })

  useEffect(() => {
    if (!classId) return
    let cancelled = false
    setState((s) => ({ ...s, loading: true, error: null }))
    fetchClassSessions(classId)
      .then(async (sessions) => {
        const events = await fetchCheckEvents(sessions.map((s) => s.id))
        if (!cancelled) setState({ sessions, events, loading: false, error: null, live: true })
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setState((s) => ({
            ...s,
            loading: false,
            error: e instanceof Error ? e.message : 'error',
          }))
      })
    const unsubscribe = subscribeClassSessions(classId, (row) => {
      if (!cancelled) setState((s) => ({ ...s, sessions: mergeSession(s.sessions, row) }))
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [classId])

  return classId ? state : { sessions: [], events: [], loading: false, error: null, live: false }
}
