import { useEffect, useState } from 'react'
import type { LabEvent } from '@/features/assessment/events'
import type { SessionRecord } from '@/lib/db'
import {
  fetchClassEvents,
  fetchClassSessions,
  recomputeScores,
  subscribeClassSessions,
} from './api'

export interface ClassDashboard {
  sessions: SessionRecord[]
  events: LabEvent[]
  loading: boolean
  error: string | null
  live: boolean
}

const EMPTY: ClassDashboard = { sessions: [], events: [], loading: false, error: null, live: false }

/** Event types the dashboard summarises (common mistakes, most-asked questions). */
export const DASHBOARD_EVENT_TYPES = [
  'check_attempt',
  'hint_used',
  'safety_violation',
  // Sandbox mode (P8-76): what a group explored and found in free play.
  'sandbox_explored',
  'sandbox_found',
] as const

/** Upsert a session into a list kept newest-first. */
export function mergeSession(list: readonly SessionRecord[], s: SessionRecord): SessionRecord[] {
  return [s, ...list.filter((x) => x.id !== s.id)].sort((a, b) => b.updatedAt - a.updatedAt)
}

/** Merge a fetched list with live updates that arrived meanwhile (newest `updatedAt` wins). */
export function mergeFetched(
  fetched: readonly SessionRecord[],
  live: readonly SessionRecord[],
): SessionRecord[] {
  let out = [...fetched].sort((a, b) => b.updatedAt - a.updatedAt)
  for (const s of live) {
    const old = out.find((x) => x.id === s.id)
    if (!old || s.updatedAt >= old.updatedAt) out = mergeSession(out, s)
  }
  return out
}

/** Readable message from an Error or a PostgREST error object. */
export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message
  if (e && typeof e === 'object' && 'message' in e)
    return String((e as { message: unknown }).message)
  return 'error'
}

/** Server sessions for one class, kept live with Realtime (P6-10). */
export function useClassDashboard(classId: string | null): ClassDashboard {
  const [state, setState] = useState<ClassDashboard & { classId: string | null }>({
    ...EMPTY,
    classId: null,
  })

  useEffect(() => {
    if (!classId) return
    let cancelled = false
    // Live rows received before the first fetch finishes.
    const early: SessionRecord[] = []
    let fetched = false
    // A different class: never show (or export) the previous class's rows meanwhile.
    setState({ ...EMPTY, loading: true, classId })
    const unsubscribe = subscribeClassSessions(classId, (row) => {
      if (cancelled) return
      if (!fetched) early.push(row)
      else setState((s) => ({ ...s, sessions: mergeSession(s.sessions, row) }))
    })
    fetchClassSessions(classId)
      .then(async (sessions) => {
        const events = await fetchClassEvents(
          sessions.map((s) => s.id),
          DASHBOARD_EVENT_TYPES,
        )
        if (cancelled) return
        fetched = true
        setState({
          sessions: mergeFetched(sessions, early),
          events,
          loading: false,
          error: null,
          live: true,
          classId,
        })
        // Completed sessions the server has not scored yet (P6-08): updates arrive live.
        const pending = sessions
          .filter((s) => s.status === 'completed' && !s.scoreSource?.match(/server|teacher/))
          .map((s) => s.id)
        if (pending.length) void recomputeScores(pending)
      })
      .catch((e: unknown) => {
        if (!cancelled) setState((s) => ({ ...s, loading: false, error: errorMessage(e) }))
      })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [classId])

  if (!classId || state.classId !== classId) return EMPTY
  const { classId: _ignored, ...dash } = state
  return dash
}
