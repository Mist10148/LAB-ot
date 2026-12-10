import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  CheckCircle2,
  ChevronRight,
  Database,
  Download,
  Hand,
  Radio,
  ShieldAlert,
  Star,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, PageHeader } from '@/components/ui/page'
import { Sheet } from '@/components/ui/sheet'
import {
  catalogById,
  flattenSteps,
  getLesson,
  hazardsFile,
  lessons,
  materialById,
  tr,
} from '@/content'
import type { LabEvent } from '@/features/assessment/events'
import {
  classAverages,
  groupStatus,
  mostFailedChecks,
  sandboxSummary,
  type GroupStatus,
} from '@/features/dashboard/aggregate'
import { downloadText, sessionsToCsv } from '@/features/dashboard/csv'
import { clearDemoData, loadDemoData } from '@/features/dashboard/demo'
import { GroupDetail } from '@/features/dashboard/GroupDetail'
import { teacherView } from '@/features/dashboard/teacherView'
import { CoverageCard, QuestionsCard } from '@/features/dashboard/InsightCards'
import { db, isDemoSessionId, type SessionRecord } from '@/lib/db'
import { isSupabaseConfigured } from '@/lib/backend'
import { useAuth } from '@/lib/auth'
import { TeacherClassroom } from '@/features/classroom/TeacherClassroom'
import { DASHBOARD_EVENT_TYPES, useClassDashboard } from '@/features/classroom/useClassDashboard'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

const STATUS_TONE: Record<GroupStatus, 'ok' | 'warn' | 'danger' | 'info'> = {
  done: 'info',
  on_track: 'ok',
  stuck: 'warn',
  safety: 'danger',
}
const STATUS_KEY: Record<GroupStatus, string> = {
  done: 'teacher.done',
  on_track: 'teacher.onTrack',
  stuck: 'teacher.stuck',
  safety: 'teacher.safety',
}

/** The student-facing failure text for a check id, searched across every lesson. */
export function checkLabel(checkId: string, locale: 'en' | 'fil'): string {
  for (const lesson of lessons) {
    for (const step of flattenSteps(lesson)) {
      const c = step.checks.find((x) => x.id === checkId)
      if (c) return tr(c.fail, locale)
    }
  }
  return checkId
}

const STAT_TONES = {
  brand: 'bg-brand-50 text-accent-ink dark:bg-brand-950/60',
  ok: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  warn: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  danger: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300',
}

export function Stat({
  icon: Icon,
  label,
  value,
  tone = 'brand',
}: {
  icon: LucideIcon
  label: string
  value: string | number
  tone?: keyof typeof STAT_TONES
}) {
  return (
    <div className="flex items-center gap-3">
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', STAT_TONES[tone])}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-ink-soft">{label}</p>
        <p className="text-xl font-extrabold">{value}</p>
      </div>
    </div>
  )
}

/** Clear the demo sessions, after an inline confirm (the AccountPanel pattern). */
export function ClearDemo({ disabled }: { disabled: boolean }) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  if (asking)
    return (
      <div role="alertdialog" aria-label={t('teacher.clearDemo')} className="w-full space-y-2">
        <p className="text-sm">{t('teacher.clearConfirm')}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="danger"
            onClick={() => void clearDemoData().then(() => setAsking(false))}
          >
            <Trash2 className="size-4" aria-hidden /> {t('teacher.clearDemo')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
            {t('common.cancel')}
          </Button>
        </div>
      </div>
    )
  return (
    <Button size="sm" variant="ghost" disabled={disabled} onClick={() => setAsking(true)}>
      <Trash2 className="size-4" aria-hidden /> {t('teacher.clearDemo')}
    </Button>
  )
}

export function ExportCsv({ sessions, label }: { sessions: SessionRecord[]; label: string }) {
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={!sessions.length}
      onClick={() =>
        downloadText(
          `lab-ot-scores-${new Date().toISOString().slice(0, 10)}.csv`,
          sessionsToCsv(sessions),
        )
      }
    >
      <Download className="size-4" aria-hidden /> {label}
    </Button>
  )
}

/** This phone's own sessions and the demo data tools (states A and B). */
export function PhoneActions({ sessions }: { sessions: SessionRecord[] }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" onClick={() => void loadDemoData()}>
        <Database className="size-4" aria-hidden /> {t('teacher.demo')}
      </Button>
      <ExportCsv sessions={sessions} label={t('teacher.exportPhone')} />
      <ClearDemo disabled={!sessions.some((s) => s.demo)} />
    </div>
  )
}

/**
 * Teacher dashboard (P6-10, P6-11), one state at a time (P8-223 to P8-226): this phone's
 * sessions without a server or before sign-in, the class tools for a signed-in teacher, and
 * the class's own sessions once one is chosen. Demo-path runs (P8-214) never show here.
 */
export function TeacherPage() {
  const { t } = useTranslation()
  const role = useAuth((a) => a.role)
  const [classId, setClassId] = useState<string | null>(null)
  const view = teacherView({ backend: isSupabaseConfigured, role, classId })
  const dash = useClassDashboard(view === 'E' ? classId : null)
  const localSessions = useLiveQuery(
    () =>
      db.sessions
        .orderBy('updatedAt')
        .reverse()
        .filter((s) => !isDemoSessionId(s.id))
        .toArray(),
    [],
    [] as SessionRecord[],
  )
  const localEvents = useLiveQuery(
    () => db.events.where('type').anyOf(DASHBOARD_EVENT_TYPES).toArray(),
    [],
    [] as LabEvent[],
  )
  // The extra tools (demo data, this phone's export and sessions) start folded away; their
  // contents mount only when opened, so a class view never mixes in this phone's groups.
  const [phoneOpen, setPhoneOpen] = useState(false)
  const phoneSection = (
    <details
      open={phoneOpen}
      onToggle={(e) => setPhoneOpen(e.currentTarget.open)}
      data-on-this-phone
      className="rounded-[18px] border-[2.5px] border-dashed border-line px-4"
    >
      <summary className="flex min-h-13 cursor-pointer list-none items-center gap-2 font-bold">
        <ChevronRight
          className={cn('size-4 transition-transform', phoneOpen && 'rotate-90')}
          aria-hidden
        />
        {t('teacher.onThisDevice')} <Badge>{localSessions.length}</Badge>
      </summary>
      {phoneOpen && (
        <div className="space-y-4 pb-4">
          <p className="text-sm text-ink-soft">{t('teacher.onThisDeviceHint')}</p>
          <PhoneActions sessions={localSessions} />
          <Dashboard sessions={localSessions} events={localEvents} live={false} />
        </div>
      )}
    </details>
  )

  return (
    <div className="space-y-6" data-teacher-page>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {t('teacher.title')}
            {dash.live && (
              <Badge tone="ok" className="animate-pulse">
                <Radio className="size-3.5" aria-hidden /> {t('teacherx.live')}
              </Badge>
            )}
          </span>
        }
        subtitle={view === 'A' ? t('teacher.phoneNote') : undefined}
        actions={
          view === 'E' ? (
            <ExportCsv sessions={dash.sessions} label={t('teacher.exportClass')} />
          ) : undefined
        }
      />

      {view !== 'A' && <TeacherClassroom classId={classId} onClassChange={setClassId} />}

      {view === 'A' && (
        <>
          <PhoneActions sessions={localSessions} />
          <Dashboard sessions={localSessions} events={localEvents} live={false} />
        </>
      )}

      {view === 'E' &&
        (dash.error ? (
          <p className="text-sm text-ink-muted">{t('teacherx.loadError')}</p>
        ) : dash.live ? (
          <Dashboard sessions={dash.sessions} events={dash.events} live />
        ) : (
          <p className="text-sm text-ink-muted" role="status">
            {t('teacher.loadingClass')}
          </p>
        ))}

      {(view === 'B' || view === 'E') && phoneSection}
    </div>
  )
}

/** Stats, groups and charts for one set of sessions. */
export function Dashboard({
  sessions,
  events,
  live,
}: {
  sessions: SessionRecord[]
  events: LabEvent[]
  live: boolean
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const [selected, setSelected] = useState<SessionRecord | null>(null)

  const averages = useMemo(
    () =>
      classAverages(sessions).map((a) => ({
        name: t(`summary.criteria_${a.criterion}`),
        pct: a.pct,
      })),
    [sessions, t],
  )
  const mistakes = useMemo(() => mostFailedChecks(events), [events])
  const statuses = useMemo(() => sessions.map(groupStatus), [sessions])
  const scored = sessions.filter((s) => s.score)
  const avgScore = scored.length
    ? Math.round(scored.reduce((n, s) => n + (s.score?.total ?? 0), 0) / scored.length)
    : null

  const alerts = sessions.filter((_, i) => statuses[i] === 'safety')

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card className="space-y-4">
        <h2 className="flex items-center gap-2 font-bold">
          {t('teacher.liveSessions')} <Badge>{sessions.length}</Badge>
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat icon={Users} label={t('teacher.groups')} value={sessions.length} />
          <Stat
            icon={CheckCircle2}
            label={t('teacher.done')}
            value={statuses.filter((x) => x === 'done').length}
            tone="ok"
          />
          <Stat
            icon={Hand}
            label={t('teacher.stuck')}
            value={statuses.filter((x) => x === 'stuck').length}
            tone="warn"
          />
          <Stat
            icon={ShieldAlert}
            label={t('teacher.safety')}
            value={statuses.filter((x) => x === 'safety').length}
            tone="danger"
          />
        </div>
        {sessions.length === 0 ? (
          <EmptyState icon={<Users className="size-10" />} title={t('teacher.noSessions')} />
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {sessions.map((s, i) => {
              const st = statuses[i]
              const lesson = getLesson(s.lessonId)
              const sandbox =
                s.lessonId === 'sandbox'
                  ? sandboxSummary(s.id, events, {
                      material: (id) =>
                        tr(
                          materialById.get(id)?.name ??
                            hazardsFile.hazards.find((h) => h.id === id)?.name,
                          locale,
                        ) || id,
                      experiment: (id) => tr(catalogById.get(id)?.title, locale) || id,
                    })
                  : null
              const step =
                lesson && s.currentStepId
                  ? flattenSteps(lesson).find((x) => x.id === s.currentStepId)
                  : undefined
              return (
                <li key={s.id}>
                  <button
                    onClick={() => setSelected(s)}
                    className={cn(
                      'h-full w-full rounded-2xl border border-line bg-surface p-3 text-left transition hover:border-brand-500 hover:shadow-soft',
                      st === 'safety' && 'border-red-300 dark:border-red-800',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold">{s.groupName}</span>
                      <Badge tone={STATUS_TONE[st]}>{t(STATUS_KEY[st])}</Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-ink-soft">
                      {lesson
                        ? tr(lesson.title, locale)
                        : sandbox
                          ? t('teacher.sandbox')
                          : s.lessonId}
                      {step && ` · ${tr(step.title, locale)}`}
                    </p>
                    {sandbox && (sandbox.explored.length > 0 || sandbox.found.length > 0) && (
                      <p className="mt-1 text-xs text-ink-muted">
                        {t('teacher.sandboxSummary', {
                          explored: sandbox.explored.join(', ') || '—',
                          found: sandbox.found.join(', ') || '—',
                        })}
                      </p>
                    )}
                    {s.score && (
                      <p className="mt-2 flex items-center gap-1 text-sm font-semibold text-accent-ink">
                        {s.score.total} / 100 ·
                        <Star className="size-4 fill-sun-400 text-sun-400" aria-hidden />{' '}
                        {s.score.stars.length}
                      </p>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <div className="space-y-4">
        {(scored.length > 0 || mistakes.length > 0) && (
          <Card className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="font-bold">{t('teacher.progress')}</h2>
              {avgScore != null && (
                <span className="text-2xl font-extrabold text-accent-ink">{avgScore}</span>
              )}
            </div>
            {scored.length > 0 && (
              <>
                <h3 className="text-sm font-semibold text-ink-soft">{t('teacher.average')}</h3>
                <div className="h-56" role="img" aria-label={t('teacher.average')}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={averages} layout="vertical" margin={{ left: 8, right: 16 }}>
                      <XAxis
                        type="number"
                        dataKey="pct"
                        domain={[0, 100]}
                        tickFormatter={(v) => `${v}%`}
                        tick={{ fontSize: 11, fill: 'var(--ink-soft)' }}
                        stroke="var(--line)"
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={140}
                        tick={{ fontSize: 12, fill: 'var(--ink-muted)' }}
                        stroke="var(--line)"
                      />
                      <Tooltip
                        formatter={(v) => `${v}%`}
                        cursor={{ fill: 'var(--surface-2)' }}
                        contentStyle={{
                          background: 'var(--surface)',
                          border: '1px solid var(--line)',
                          borderRadius: 12,
                        }}
                      />
                      <Bar
                        dataKey="pct"
                        fill="var(--color-brand-500)"
                        radius={[0, 8, 8, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
            {mistakes.length > 0 && (
              <>
                <h3 className="font-bold">{t('teacher.mistakes')}</h3>
                <ol className="space-y-2 text-sm">
                  {mistakes.map((m, i) => (
                    <li key={m.checkId} className="flex items-start gap-2">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-bold">
                        {i + 1}
                      </span>
                      <span className="flex-1">{checkLabel(m.checkId, locale)}</span>
                      <Badge tone="warn">×{m.count}</Badge>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </Card>
        )}

        {alerts.length > 0 && (
          <Card className="space-y-2 border-red-600 dark:border-red-400" data-safety-alerts>
            <h2 className="font-bold">{t('teacher.safetyAlerts')}</h2>
            <ul className="divide-y divide-line">
              {alerts.map((s) => (
                <li key={s.id} className="flex min-h-13 items-center justify-between gap-2 py-1">
                  <span className="truncate font-bold">{s.groupName}</span>
                  <Button size="sm" variant="outline" onClick={() => setSelected(s)}>
                    {t('teacher.open')}
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <QuestionsCard events={events} />
        <CoverageCard sessions={sessions} />
      </div>

      <Sheet open={!!selected} onClose={() => setSelected(null)} title={selected?.groupName ?? ''}>
        {selected && (
          <>
            {!selected.score && (
              <p className="mb-3 text-sm text-ink-soft">{t(STATUS_KEY[groupStatus(selected)])}</p>
            )}
            <GroupDetail session={selected} live={live} />
          </>
        )}
      </Sheet>
    </div>
  )
}
