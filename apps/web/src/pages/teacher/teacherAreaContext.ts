import { createContext, useContext } from 'react'
import type { ClassRow } from '@/features/classroom/api'

/** The Teacher area's classes and the chosen one, shared by its pages (P8-318). */
export interface TeacherAreaState {
  classes: ClassRow[]
  classId: string | null
  current: ClassRow | null
  setClassId: (id: string | null) => void
  reload: () => Promise<void>
}

export const TeacherAreaContext = createContext<TeacherAreaState | null>(null)

export function useTeacherArea(): TeacherAreaState {
  const v = useContext(TeacherAreaContext)
  if (!v) throw new Error('useTeacherArea outside TeacherArea')
  return v
}
