import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { flattenSteps, getLesson, tr } from '@/content'
import type { LabEvent } from '@/features/assessment/events'
import { fetchSessionEvents } from '@/features/classroom/api'
import { db, type SessionRecord } from '@/lib/db'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { timeline, timelineLabelKey } from './aggregate'

const TONE: Partial<Record<LabEvent['type'], string>> = {
  safety_violation: 'bg-danger',
  ai_reported: 'bg-danger',
  self_correction: 'bg-ok',
  session_completed: 'bg-ok',
  hint_used: 'bg-sun-500',
  check_attempt: 'bg-brand-500',
}

/**
 * One group's scores and process timeline (P6-11). Events come from the server when
 * the dashboard is live, otherwise from this device.
 */
export function GroupDetail({ session, live }: { session: SessionRecord; live: boolean }) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const [loaded, setLoaded] = useState<{ id: string; events: LabEvent[] } | null>(null)

  useEffect(() => {
    let off = false
    const load = live
      ? fetchSessionEvents(session.id)
      : db.events.where('sessionId').equals(session.id).toArray()
    load
      .then((e) => {
        if (!off) setLoaded({ id: session.id, events: timeline(e) })
      })
      .catch(() => {
        if (!off) setLoaded({ id: session.id, events: [] })
      })
    return () => {
      off = true
    }
  }, [session.id, live])

  const events = loaded?.id === session.id ? loaded.events : null
  const lesson = getLesson(session.lessonId)
  const steps = lesson ? flattenSteps(lesson) : []
  const stepTitle = (id?: string) => {
    const s = id ? steps.find((x) => x.id === id) : undefined
    return s ? tr(s.title, locale) : ''
  }
  const fmt = new Intl.DateTimeFormat(locale === 'en' ? 'en-PH' : 'fil-PH', {
    hour: 'numeric',
    minute: '2-digit',
  })

  return (
    <div className="space-y-5">
      {session.score && (
        <section className="space-y-2">
          <h3 className="flex items-center justify-between gap-2 text-sm font-bold text-ink-soft">
            {t('teacher.scores')}
            {session.scoreSource === 'server' && (
              <Badge tone="ok">
                <ShieldCheck className="size-3.5" aria-hidden /> {t('teacher.serverScore')}
              </Badge>
            )}
          </h3>
          <ul className="space-y-1 text-sm">
            {Object.entries(session.score.criteria).map(([k, v]) => (
              <li key={k} className="flex justify-between rounded-xl bg-surface-2 px-3 py-2">
                <span>{t(`summary.criteria_${k}`)}</span>
                <span className="font-semibold tabular-nums">{v}</span>
              </li>
            ))}
            <li className="flex justify-between px-3 pt-2 font-bold">
              <span>{t(`summary.level_${session.score.level}`)}</span>
              <span className="tabular-nums">{session.score.total}</span>
            </li>
          </ul>
        </section>
      )}
      <section className="space-y-2">
        <h3 className="text-sm font-bold text-ink-soft">{t('teacher.timeline')}</h3>
        {events === null ? (
          <div className="h-24 animate-pulse rounded-2xl bg-surface-2" aria-busy="true" />
        ) : events.length === 0 ? (
          <p className="text-sm text-ink-soft">{t('teacher.timelineEmpty')}</p>
        ) : (
          <ol className="relative max-h-[50vh] space-y-3 overflow-y-auto border-l-2 border-line pl-4">
            {events.map((e) => (
              <li key={e.id} className="relative text-sm">
                <span
                  aria-hidden
                  className={cn(
                    'absolute -left-[1.4rem] top-1.5 size-2.5 rounded-full ring-4 ring-surface',
                    TONE[e.type] ?? 'bg-ink-soft',
                  )}
                />
                <p className="font-semibold">
                  {t(timelineLabelKey(e))}
                  {e.type === 'check_attempt' && typeof e.payload.result === 'string' && (
                    <span className="ml-1 font-normal text-ink-muted">
                      · {t(`teacher.result_${e.payload.result}`)}
                    </span>
                  )}
                </p>
                <p className="text-xs text-ink-soft">
                  {fmt.format(e.clientTs)}
                  {stepTitle(e.stepId) && ` · ${stepTitle(e.stepId)}`}
                </p>
                {e.type === 'hint_used' && typeof e.payload.question === 'string' && (
                  <p className="mt-1 rounded-lg bg-surface-2 px-2 py-1 text-xs italic">
                    “{e.payload.question}”
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
