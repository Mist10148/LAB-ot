/**
 * The group's class: assignments and the shared goal, cached on the device so
 * lessons still follow the teacher's settings offline (P6-05, P7-11).
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useAuth } from '@/lib/auth'
import { isSupabaseConfigured } from '@/lib/backend'
import {
  goalProgress,
  isOpen,
  listAssignments,
  listGoals,
  type Assignment,
  type GoalMetric,
} from './api'

export interface ClassGoalSnapshot {
  title: string
  metric: GoalMetric
  target: number
  progress: number
}

interface ClassroomState {
  classId: string | null
  assignments: Assignment[]
  goal: ClassGoalSnapshot | null
  fetchedAt: number | null
  refresh: () => Promise<void>
  clear: () => void
}

export const useClassroom = create<ClassroomState>()(
  persist(
    (set) => ({
      classId: null,
      assignments: [],
      goal: null,
      fetchedAt: null,
      refresh: async () => {
        const { role, classId } = useAuth.getState()
        if (!isSupabaseConfigured || role !== 'group' || !classId) return
        try {
          const [assignments, goals] = await Promise.all([listAssignments(), listGoals()])
          const g = goals[0]
          const goal = g
            ? {
                title: g.title,
                metric: g.metric,
                target: g.target,
                progress: await goalProgress(g.id),
              }
            : null
          set({ classId, assignments, goal, fetchedAt: Date.now() })
        } catch {
          // Offline or not allowed: keep the cached copy.
        }
      },
      clear: () => set({ classId: null, assignments: [], goal: null, fetchedAt: null }),
    }),
    {
      name: 'sinag-classroom',
      partialize: ({ classId, assignments, goal, fetchedAt }) => ({
        classId,
        assignments,
        goal,
        fetchedAt,
      }),
    },
  ),
)

/** The open assignment for a lesson, if the teacher assigned it. */
export function assignmentFor(
  assignments: readonly Assignment[],
  lessonId: string,
  now = Date.now(),
) {
  return assignments.find((a) => a.lessonId === lessonId && isOpen(a, now))
}

/**
 * The cached class data is only valid for the class in the current token. Before auth
 * has loaded (e.g. offline start-up) the cache is trusted, so lessons keep the
 * teacher's settings offline.
 */
export function cacheMatches(
  cachedClassId: string | null,
  auth: { ready: boolean; classId: string | null },
): boolean {
  return !auth.ready || cachedClassId === auth.classId
}

export function useAssignment(lessonId: string | undefined): Assignment | undefined {
  const assignments = useClassroom((s) => s.assignments)
  const cached = useClassroom((s) => s.classId)
  const ready = useAuth((s) => s.ready)
  const classId = useAuth((s) => s.classId)
  if (!lessonId || !cacheMatches(cached, { ready, classId })) return undefined
  return assignmentFor(assignments, lessonId)
}

/**
 * The teacher's allowed modes per lesson (P6-05), for pages that list many lessons at
 * once (the Finder, P5-13). Undefined when the lesson is not assigned.
 */
export function useAllowedModes(): (lessonId: string) => Assignment['allowedModes'] | undefined {
  const assignments = useClassroom((s) => s.assignments)
  const cached = useClassroom((s) => s.classId)
  const ready = useAuth((s) => s.ready)
  const classId = useAuth((s) => s.classId)
  const valid = cacheMatches(cached, { ready, classId })
  return (lessonId) => (valid ? assignmentFor(assignments, lessonId)?.allowedModes : undefined)
}
