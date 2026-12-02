import { useTranslation } from 'react-i18next'
import { MessageCircleQuestion, Target } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { getLesson, tr } from '@/content'
import type { LabEvent } from '@/features/assessment/events'
import type { SessionRecord } from '@/lib/db'
import { useSettings } from '@/lib/settings'
import { competencyCoverage, mostAskedQuestions } from './aggregate'

/** Most-asked AI questions (P7-14). */
export function QuestionsCard({ events }: { events: readonly LabEvent[] }) {
  const { t } = useTranslation()
  const questions = mostAskedQuestions(events)
  if (!questions.length) return null
  return (
    <Card>
      <h2 className="mb-3 flex items-center gap-2 font-bold">
        <MessageCircleQuestion className="size-5 text-accent-ink" aria-hidden />
        {t('teacher.questions')}
      </h2>
      <ol className="space-y-2 text-sm">
        {questions.map((q) => (
          <li key={q.question} className="flex items-start gap-2">
            <span className="flex-1">“{q.question}”</span>
            <span className="rounded-full bg-surface-2 px-2 text-xs font-bold tabular-nums">
              ×{q.count}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  )
}

/** Competency coverage (P7-15). */
export function CoverageCard({ sessions }: { sessions: readonly SessionRecord[] }) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const rows = competencyCoverage(sessions, getLesson)
  if (!rows.length) return null
  return (
    <Card>
      <h2 className="flex items-center gap-2 font-bold">
        <Target className="size-5 text-accent-ink" aria-hidden />
        {t('teacher.coverage')}
      </h2>
      <p className="mb-3 text-xs text-ink-soft">{t('teacher.coverageCols')}</p>
      <ul className="space-y-3 text-sm">
        {rows.map((r, i) => {
          const pct = r.started ? Math.round((r.meeting / r.started) * 100) : 0
          return (
            <li key={`${r.lessonId}-${i}`} className="space-y-1">
              <p className="font-semibold leading-snug">{tr(r.competency.text, locale)}</p>
              <p className="text-xs text-ink-soft">
                {tr(getLesson(r.lessonId)?.title, locale)} ·{' '}
                {t('teacherx.grade', { n: r.competency.grade })}
                {r.competency.code ? ` · ${r.competency.code}` : ''}
              </p>
              <div className="flex items-center gap-2">
                <div
                  className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"
                  role="img"
                  aria-label={`${r.meeting} / ${r.started}`}
                >
                  <div className="h-full rounded-full bg-ok" style={{ width: `${pct}%` }} />
                </div>
                <span className="text-xs font-bold tabular-nums">
                  {r.started} · {r.completed} · {r.meeting}
                </span>
              </div>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
