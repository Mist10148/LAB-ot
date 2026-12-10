/**
 * The Teacher area's pages (P8-319 to P8-324). Each one is a few of today's Teacher page
 * pieces in a page of its own; the one new piece is Class settings (AI on or off and the
 * default hint level, P8-323).
 */
import { useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  MessagesSquare,
  CheckCircle2,
  ClipboardList,
  Database,
  Hammer,
  Hand,
  Printer,
  Radio,
  ShieldAlert,
  Smartphone,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import type { LabEvent } from '@/features/assessment/events'
import { setClassSettings } from '@/features/classroom/api'
import { errorKey } from '@/features/classroom/errors'
import { TeacherClassroom } from '@/features/classroom/TeacherClassroom'
import { DASHBOARD_EVENT_TYPES, useClassDashboard } from '@/features/classroom/useClassDashboard'
import { groupStatus, mostFailedChecks } from '@/features/dashboard/aggregate'
import { loadDemoData } from '@/features/dashboard/demo'
import { isSupabaseConfigured } from '@/lib/backend'
import { db, isDemoSessionId, type SessionRecord } from '@/lib/db'
import { useSettings, type HintLevel } from '@/lib/settings'
import {
  checkLabel,
  ClearDemo,
  Dashboard,
  ExportCsv,
  PhoneActions,
  Stat,
} from '@/pages/TeacherPage'
import { useTeacherArea } from './teacherAreaContext'

const USES: { key: string; icon: LucideIcon }[] = [
  { key: 'live', icon: Radio },
  { key: 'assign', icon: ClipboardList },
  { key: 'watch', icon: ShieldAlert },
  { key: 'print', icon: Printer },
  { key: 'build', icon: Hammer },
  { key: 'ai', icon: MessagesSquare },
]

/** Signed out (P8-319): what the area is for, sign in, the demo, this phone's sessions. */
export function TeacherLanding() {
  const { t } = useTranslation()
  return (
    <div className="space-y-6" data-testid="teacher-landing">
      <PageHeader title={t('teacherArea.title')} subtitle={t('teacherArea.landingBody')} />
      <div className="flex flex-wrap gap-2">
        {isSupabaseConfigured && (
          <ButtonLink to="/welcome?role=teacher&next=/teacher">
            {t('teacherArea.signIn')}
          </ButtonLink>
        )}
        <ButtonLink to="/teacher/demo" variant="outline">
          {t('teacherArea.tryDemo')}
        </ButtonLink>
      </div>
      {!isSupabaseConfigured && (
        <p className="text-sm text-ink-soft">{t('teacherArea.noBackend')}</p>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {USES.map(({ key, icon: Icon }) => (
          <li key={key}>
            <Card className="h-full space-y-1 p-4">
              <Icon className="size-6 text-accent-ink" aria-hidden />
              <h2 className="font-bold">{t(`teacherArea.use_${key}`)}</h2>
              <p className="text-sm text-ink-muted">{t(`teacherArea.use_${key}Body`)}</p>
            </Card>
          </li>
        ))}
      </ul>
      <details className="rounded-2xl border border-line bg-surface p-4">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold">
          <Smartphone className="size-4" aria-hidden />
          {t('teacher.onThisPhone')}
        </summary>
        <p className="mt-2 text-sm text-ink-soft">{t('teacherArea.thisPhoneBody')}</p>
        <Link
          to="/teacher/this-phone"
          className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-accent-ink underline"
        >
          {t('teacherArea.thisPhoneOpen')}
        </Link>
      </details>
    </div>
  )
}

/** A heading with the class picker, for the pages about one class. */
function ClassHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  const { t } = useTranslation()
  const { classes, classId, setClassId, current } = useTeacherArea()
  return (
    <div className="space-y-3">
      <PageHeader title={title} actions={actions} />
      {classes.length > 1 ? (
        <select
          className="min-h-11 w-full max-w-sm rounded-xl border border-line bg-surface px-3"
          value={classId ?? ''}
          onChange={(e) => setClassId(e.target.value || null)}
          aria-label={t('teacherx.class')}
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.gradeLevel ? ` · ${t('teacherx.grade', { n: c.gradeLevel })}` : ''}
            </option>
          ))}
        </select>
      ) : current ? (
        <p className="text-sm font-semibold text-ink-muted">{current.name}</p>
      ) : null}
    </div>
  )
}

function NoClass() {
  const { t } = useTranslation()
  return (
    <Card className="space-y-2">
      <p className="text-sm">{t('teacherx.firstClass')}</p>
      <Link to="/teacher/classes" className="text-sm font-semibold text-accent-ink underline">
        {t('teacherArea.nav_classes')}
      </Link>
    </Card>
  )
}

/** Today's class at a glance (P8-320): who is live, who needs help, safety flags, misses. */
export function OverviewPage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const { classId, current } = useTeacherArea()
  const dash = useClassDashboard(classId)
  const statuses = useMemo(() => dash.sessions.map(groupStatus), [dash.sessions])
  const flagged = dash.sessions.filter((s) => groupStatus(s) === 'safety')
  const missed = useMemo(() => mostFailedChecks(dash.events, 3), [dash.events])
  const count = (s: string) => statuses.filter((x) => x === s).length
  return (
    <div className="space-y-5" data-testid="teacher-overview">
      <ClassHeader
        title={t('teacherArea.nav_overview')}
        actions={
          dash.live ? (
            <Badge tone="ok">
              <Radio className="size-3.5" aria-hidden /> {t('teacherx.live')}
            </Badge>
          ) : undefined
        }
      />
      {!current ? (
        <NoClass />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat icon={Users} label={t('teacherArea.groups')} value={dash.sessions.length} />
            <Stat icon={Hand} label={t('teacher.stuck')} value={count('stuck')} tone="warn" />
            <Stat
              icon={ShieldAlert}
              label={t('teacher.safety')}
              value={count('safety')}
              tone="danger"
            />
            <Stat icon={CheckCircle2} label={t('teacher.done')} value={count('done')} tone="ok" />
          </div>
          {flagged.length > 0 && (
            <Card className="space-y-2 border-danger">
              <h2 className="flex items-center gap-2 font-bold">
                <ShieldAlert className="size-5 text-danger" aria-hidden />
                {t('teacher.safety')}
              </h2>
              <ul className="list-disc pl-5 text-sm">
                {flagged.map((s) => (
                  <li key={s.id}>{s.groupName}</li>
                ))}
              </ul>
            </Card>
          )}
          <Card className="space-y-2">
            <h2 className="font-bold">{t('teacherArea.mostMissed')}</h2>
            {missed.length ? (
              <ul className="space-y-1 text-sm">
                {missed.map((m) => (
                  <li key={m.checkId} className="flex justify-between gap-2">
                    <span>{checkLabel(m.checkId, locale)}</span>
                    <span className="tabular-nums text-ink-soft">×{m.count}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">{t('teacherArea.nothingYet')}</p>
            )}
          </Card>
          <ButtonLink to="/teacher/results">{t('teacherArea.openResults')}</ButtonLink>
        </>
      )}
    </div>
  )
}

/** Classes (P8-321): the class card from today's Teacher page, moved. */
export function ClassesPage() {
  const { t } = useTranslation()
  const { classId, setClassId, classes, reload } = useTeacherArea()
  return (
    <div className="space-y-5" data-testid="teacher-classes">
      <PageHeader title={t('teacherArea.nav_classes')} />
      <div className="max-w-xl">
        <TeacherClassroom
          part="classes"
          classId={classId}
          onClassChange={(id) => {
            setClassId(id)
            if (id && !classes.some((c) => c.id === id)) void reload()
          }}
        />
      </div>
    </div>
  )
}

/** Assignments and the class goal (P8-321), moved from today's Teacher page. */
export function AssignmentsPage() {
  const { t } = useTranslation()
  const { classId, setClassId } = useTeacherArea()
  return (
    <div className="space-y-5" data-testid="teacher-assignments">
      <ClassHeader title={t('teacherArea.nav_assignments')} />
      <TeacherClassroom part="assignments" classId={classId} onClassChange={setClassId} />
    </div>
  )
}

/** Results (P8-322): today's dashboard for the chosen class, and its export. */
export function ResultsPage() {
  const { t } = useTranslation()
  const { classId, current } = useTeacherArea()
  const dash = useClassDashboard(classId)
  return (
    <div className="space-y-5" data-testid="teacher-results">
      <ClassHeader
        title={t('teacherArea.nav_results')}
        actions={<ExportCsv sessions={dash.sessions} label={t('teacher.exportClass')} />}
      />
      {!current ? (
        <NoClass />
      ) : dash.error ? (
        <p className="text-sm text-ink-muted">{t('teacherx.loadError')}</p>
      ) : dash.live ? (
        <Dashboard sessions={dash.sessions} events={dash.events} live />
      ) : (
        <p className="text-sm text-ink-muted" role="status">
          {t('teacher.loadingClass')}
        </p>
      )}
    </div>
  )
}

/** Class settings (P8-323): AI for the class, and the hint level new assignments start at. */
export function ClassSettingsPage() {
  const { t } = useTranslation()
  const { current, reload } = useTeacherArea()
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const save = async (patch: Parameters<typeof setClassSettings>[1]) => {
    if (!current) return
    setBusy(true)
    setNote(null)
    try {
      await setClassSettings(current.id, patch)
      await reload()
      setNote(t('teacherArea.saved'))
    } catch (e) {
      setNote(t(errorKey(e)))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-5" data-testid="teacher-settings">
      <ClassHeader title={t('teacherArea.nav_settings')} />
      {!current ? (
        <NoClass />
      ) : (
        <Card className="max-w-xl space-y-5">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 size-5 accent-brand-700"
              checked={current.aiEnabled}
              disabled={busy}
              onChange={(e) => void save({ aiEnabled: e.target.checked })}
            />
            <span className="space-y-1">
              <span className="block font-bold">{t('teacherArea.settingsAi')}</span>
              <span className="block text-sm text-ink-muted">
                {t('teacherArea.settingsAiBody')}
              </span>
            </span>
          </label>
          <label className="block space-y-1.5">
            <span className="block font-bold">{t('teacherArea.settingsHint')}</span>
            <select
              className="min-h-11 w-full rounded-xl border border-line bg-surface px-3"
              value={current.defaultHintLevel}
              disabled={busy}
              onChange={(e) => void save({ defaultHintLevel: e.target.value as HintLevel })}
            >
              {(['strict', 'balanced', 'supportive'] as const).map((h) => (
                <option key={h} value={h}>
                  {t(`settings.hint_${h}`)}
                </option>
              ))}
            </select>
          </label>
          {note && (
            <p role="status" className="text-sm text-ink-muted">
              {note}
            </p>
          )}
        </Card>
      )}
    </div>
  )
}

/** The builder and print pages stay where they are; the area links to them (P8-323). */
export function LinkPage({ kind }: { kind: 'builder' | 'print' }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-5" data-testid={`teacher-${kind}`}>
      <PageHeader title={t(`teacherArea.nav_${kind}`)} />
      <Card className="max-w-xl space-y-3">
        <p className="text-sm">{t(`teacherArea.${kind}Body`)}</p>
        <ButtonLink to={kind === 'builder' ? '/builder' : '/print'}>
          {t(`teacherArea.${kind}Open`)}
        </ButtonLink>
      </Card>
    </div>
  )
}

function usePhoneData() {
  const sessions = useLiveQuery(
    () =>
      db.sessions
        .orderBy('updatedAt')
        .reverse()
        .filter((s) => !isDemoSessionId(s.id))
        .toArray(),
    [],
    [] as SessionRecord[],
  )
  const events = useLiveQuery(
    () => db.events.where('type').anyOf(DASHBOARD_EVENT_TYPES).toArray(),
    [],
    [] as LabEvent[],
  )
  return { sessions, events }
}

/** This phone's own sessions (P8-324): today's states A and B, on a page of their own. */
export function ThisPhonePage() {
  const { t } = useTranslation()
  const { sessions, events } = usePhoneData()
  return (
    <div className="space-y-5" data-testid="teacher-this-phone">
      <PageHeader title={t('teacher.onThisPhone')} subtitle={t('teacherArea.thisPhoneBody')} />
      <PhoneActions sessions={sessions} />
      <Dashboard sessions={sessions} events={events} live={false} />
    </div>
  )
}

/** The demo dashboard (P8-319): made-up groups on this phone only, never synced. */
export function DemoPage() {
  const { t } = useTranslation()
  const { sessions, events } = usePhoneData()
  const demo = sessions.filter((s) => s.demo)
  const ids = new Set(demo.map((s) => s.id))
  const demoEvents = events.filter((e) => ids.has(e.sessionId))
  return (
    <div className="space-y-5" data-testid="teacher-demo">
      <PageHeader title={t('teacherArea.demoTitle')} subtitle={t('teacherArea.demoBody')} />
      <div className="flex flex-wrap gap-2">
        {demo.length === 0 && (
          <Button onClick={() => void loadDemoData()}>
            <Database className="size-4" aria-hidden /> {t('teacherArea.demoLoad')}
          </Button>
        )}
        <ClearDemo disabled={!demo.length} />
        <ButtonLink to="/teacher" variant="ghost">
          {t('teacherArea.back')}
        </ButtonLink>
      </div>
      {demo.length > 0 && <Dashboard sessions={demo} events={demoEvents} live={false} />}
    </div>
  )
}
