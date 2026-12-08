import type { Role } from '@/lib/auth'

/**
 * Which Teacher page to show (P8-223). One state at a time, so the page never says two
 * contradicting things:
 * - `A` no class server: this phone's sessions only.
 * - `B` server, nobody signed in: sign-in first, this phone's sessions below it.
 * - `C` a learner's account on this phone: a pointer to Settings, nothing else.
 * - `D` a teacher with no class chosen yet: the class tools only.
 * - `E` a teacher with a class: that class's sessions (live, or loading), never this phone's.
 */
export type TeacherView = 'A' | 'B' | 'C' | 'D' | 'E'

export function teacherView({
  backend,
  role,
  classId,
}: {
  backend: boolean
  role: Role | null | undefined
  classId: string | null
}): TeacherView {
  if (!backend) return 'A'
  if (role === 'learner') return 'C'
  if (role !== 'teacher') return 'B'
  return classId ? 'E' : 'D'
}
