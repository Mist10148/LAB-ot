/**
 * The Teacher area (P8-318 to P8-325, VITE_FEATURE_TEACHER_AREA, on by default since P8-331;
 * docs/plans/sign-in-and-teacher-area.md). Signed out, /teacher is a landing page with one
 * card per use; signed in, it has its own pages (Overview, Classes, Assignments, Results,
 * Builder, Print, Class settings) with a side nav on a laptop or tablet and scrolling tabs
 * on a phone. This phone's sessions and the demo dashboard work without signing in. A
 * learner or a class group sees the note that this is for teachers. The pieces are today's
 * Teacher page's, moved: TeacherClassroom, Dashboard, PhoneActions, ExportCsv.
 */
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, NavLink, Route, Routes } from 'react-router'
import {
  BarChart3,
  ClipboardList,
  Hammer,
  LayoutDashboard,
  Printer,
  Settings2,
  Smartphone,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { listClasses, type ClassRow } from '@/features/classroom/api'
import { useAuth } from '@/lib/auth'
import { flags } from '@/lib/flags'
import { cn } from '@/lib/utils'
import {
  AssignmentsPage,
  ClassesPage,
  ClassSettingsPage,
  DemoPage,
  LinkPage,
  OverviewPage,
  ResultsPage,
  TeacherLanding,
  ThisPhonePage,
} from './teacherPages'
import { TeacherAreaContext as Ctx, type TeacherAreaState } from './teacherAreaContext'

type Section = {
  path: string
  key: string
  icon: LucideIcon
}

/** The signed-in pages, in nav order. The builder only where the builder is on. */
export function sections(builder = flags.lessonBuilder): Section[] {
  return [
    { path: 'overview', key: 'overview', icon: LayoutDashboard },
    { path: 'classes', key: 'classes', icon: Users },
    { path: 'assignments', key: 'assignments', icon: ClipboardList },
    { path: 'results', key: 'results', icon: BarChart3 },
    ...(builder ? [{ path: 'builder', key: 'builder', icon: Hammer }] : []),
    { path: 'print', key: 'print', icon: Printer },
    { path: 'settings', key: 'settings', icon: Settings2 },
    { path: 'this-phone', key: 'thisPhone', icon: Smartphone },
  ]
}

/** Who sees what: a teacher the area, a learner or class group the note, others the landing. */
export function areaView(a: {
  role: string | null
  classId: string | null
}): 'teacher' | 'learner' | 'group' | 'guest' {
  if (a.role === 'teacher') return 'teacher'
  if (a.role === 'learner') return 'learner'
  if (a.classId) return 'group'
  return 'guest'
}

export function TeacherArea() {
  const { t } = useTranslation()
  const role = useAuth((a) => a.role)
  const joined = useAuth((a) => a.classId)
  const view = areaView({ role, classId: joined })
  const [classes, setClasses] = useState<ClassRow[]>([])
  const [classId, setClassId] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const cs = await listClasses().catch(() => [] as ClassRow[])
    setClasses(cs)
    setClassId((id) => (id && cs.some((c) => c.id === id) ? id : (cs[0]?.id ?? null)))
  }, [])
  useEffect(() => {
    if (view === 'teacher') void reload()
  }, [view, reload])

  if (view === 'learner' || view === 'group')
    return (
      <Card className="mx-auto max-w-md space-y-2" data-testid="teacher-area-note">
        <p className="text-sm">
          {view === 'learner' ? t('teacherx.learnerSignedIn') : t('teacherArea.groupNote')}
        </p>
        <Link to="/" className="text-sm font-semibold text-accent-ink underline">
          {t('teacherArea.back')}
        </Link>
      </Card>
    )

  const state: TeacherAreaState = {
    classes,
    classId,
    current: classes.find((c) => c.id === classId) ?? null,
    setClassId,
    reload,
  }
  const signedIn = view === 'teacher'
  const teacherOnly = (el: React.ReactNode) => (signedIn ? el : <Navigate to="/teacher" replace />)

  return (
    <Ctx.Provider value={state}>
      <div
        className={cn(signedIn && 'md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:gap-6')}
        data-testid="teacher-area"
      >
        {signedIn && <AreaNav />}
        <div className="min-w-0 space-y-6">
          <Routes>
            <Route
              index
              element={signedIn ? <Navigate to="overview" replace /> : <TeacherLanding />}
            />
            <Route path="demo" element={<DemoPage />} />
            <Route path="this-phone" element={<ThisPhonePage />} />
            <Route path="overview" element={teacherOnly(<OverviewPage />)} />
            <Route path="classes" element={teacherOnly(<ClassesPage />)} />
            <Route path="assignments" element={teacherOnly(<AssignmentsPage />)} />
            <Route path="results" element={teacherOnly(<ResultsPage />)} />
            {flags.lessonBuilder && (
              <Route path="builder" element={teacherOnly(<LinkPage kind="builder" />)} />
            )}
            <Route path="print" element={teacherOnly(<LinkPage kind="print" />)} />
            <Route path="settings" element={teacherOnly(<ClassSettingsPage />)} />
            <Route path="*" element={<Navigate to="/teacher" replace />} />
          </Routes>
        </div>
      </div>
    </Ctx.Provider>
  )
}

/** Side nav from a tablet up, scrolling tabs on a phone. */
function AreaNav() {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('teacherArea.navLabel')} className="mb-4 md:mb-0">
      <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-col md:overflow-visible md:px-0">
        {sections().map(({ path, key, icon: Icon }) => (
          <li key={path} className="shrink-0">
            <NavLink
              to={`/teacher/${path}`}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold whitespace-nowrap',
                  isActive ? 'bg-brand-50 text-accent-ink' : 'text-ink-muted hover:bg-surface-2',
                )
              }
            >
              <Icon className="size-4" aria-hidden />
              {t(`teacherArea.nav_${key}`)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
