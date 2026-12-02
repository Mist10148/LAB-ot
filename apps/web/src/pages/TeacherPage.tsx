import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Download, Database, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardText } from '@/components/ui/card'
import { getLesson, flattenSteps, tr } from '@/content'
import type { LabEvent } from '@/features/assessment/events'
import { classAverages, groupStatus, mostFailedChecks, type GroupStatus } from '@/features/dashboard/aggregate'
import { downloadText, sessionsToCsv } from '@/features/dashboard/csv'
import { clearDemoData, loadDemoData } from '@/features/dashboard/demo'
import { db, type SessionRecord } from '@/lib/db'
import { isSupabaseConfigured } from '@/lib/supabase'
import { useSettings } from '@/lib/settings'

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

function checkLabel(checkId: string, locale: 'en' | 'fil' | 'hil'): string {
  for (const id of ['red-cabbage-ph', 'baking-soda-balloon']) {
    const lesson = getLesson(id)!
    for (const step of flattenSteps(lesson)) {
      const c = step.checks.find((x) => x.id === checkId)
      if (c) return tr(c.fail, locale)
    }
  }
  return checkId
}

/** Teacher dashboard (P6-10, P6-11). Local sessions + optional demo data. */
export function TeacherPage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const sessions = useLiveQuery(() => db.sessions.orderBy('updatedAt').reverse().toArray(), [], [] as SessionRecord[])
  const events = useLiveQuery(() => db.events.where('type').equals('check_attempt').toArray(), [], [] as LabEvent[])
  const [selected, setSelected] = useState<SessionRecord | null>(null)

  const averages = useMemo(
    () => classAverages(sessions).map((a) => ({ name: t(`summary.criteria_${a.criterion}`), pct: a.pct })),
    [sessions, t],
  )
  const mistakes = useMemo(() => mostFailedChecks(events), [events])

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">{t('teacher.title')}</h1>
      {!isSupabaseConfigured && <CardText>{t('teacher.localNote')}</CardText>}

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => void loadDemoData()}>
          <Database className="size-4" /> {t('teacher.demo')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!sessions.length}
          onClick={() => downloadText(`sinag-scores-${new Date().toISOString().slice(0, 10)}.csv`, sessionsToCsv(sessions))}
        >
          <Download className="size-4" /> {t('teacher.export')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void clearDemoData()}>
          <Trash2 className="size-4" /> {t('teacher.clear')}
        </Button>
      </div>

      <Card>
        <h2 className="mb-2 font-bold">
          {t('teacher.groups')} ({sessions.length})
        </h2>
        {sessions.length === 0 ? (
          <p className="text-sm text-slate-500">{t('teacher.noSessions')}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {sessions.map((s) => {
              const st = groupStatus(s)
              const lesson = getLesson(s.lessonId)
              const step = lesson && s.currentStepId ? flattenSteps(lesson).find((x) => x.id === s.currentStepId) : undefined
              return (
                <li key={s.id}>
                  <button
                    onClick={() => setSelected(s)}
                    className="w-full rounded-xl border border-slate-200 p-3 text-left hover:border-brand-500"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{s.groupName}</span>
                      <Badge tone={STATUS_TONE[st]}>{t(STATUS_KEY[st])}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {lesson ? tr(lesson.title, locale) : s.lessonId}
                      {step && ` · ${tr(step.title, locale)}`}
                    </p>
                    {s.score && <p className="mt-1 text-sm font-semibold text-brand-700">{Math.round(s.score.total)} / 100 · ⭐ {s.score.stars.length}</p>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {sessions.some((s) => s.score) && (
        <Card>
          <h2 className="mb-2 font-bold">{t('teacher.average')}</h2>
          <div className="h-56" role="img" aria-label={t('teacher.average')}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={averages} layout="vertical" margin={{ left: 24, right: 16 }}>
                <XAxis type="number" dataKey="pct" domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => `${v}%`} />
                <Bar dataKey="pct" fill="#0f766e" radius={[0, 6, 6, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {mistakes.length > 0 && (
        <Card>
          <h2 className="mb-2 font-bold">{t('teacher.mistakes')}</h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {mistakes.map((m) => (
              <li key={m.checkId}>
                {checkLabel(m.checkId, locale)} <span className="text-slate-500">×{m.count}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {selected && (
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">{selected.groupName}</h2>
            <button className="text-sm text-slate-500 underline" onClick={() => setSelected(null)}>
              ✕
            </button>
          </div>
          {selected.score ? (
            <ul className="text-sm">
              {Object.entries(selected.score.criteria).map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span>{t(`summary.criteria_${k}`)}</span>
                  <span className="font-semibold">{v}</span>
                </li>
              ))}
              <li className="mt-1 flex justify-between border-t pt-1 font-bold">
                <span>{t(`summary.level_${selected.score.level}`)}</span>
                <span>{selected.score.total}</span>
              </li>
            </ul>
          ) : (
            <p className="text-sm text-slate-500">{t(STATUS_KEY[groupStatus(selected)])}</p>
          )}
        </Card>
      )}
    </div>
  )
}
