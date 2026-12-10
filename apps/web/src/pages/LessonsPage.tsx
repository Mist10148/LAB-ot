import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Clock, FlaskConical, GraduationCap, PencilRuler } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Badge } from '@/components/ui/badge'
import { ButtonLink } from '@/components/ui/button'
import { flags } from '@/lib/flags'
import { PageHeader } from '@/components/ui/page'
import { lessons, materialById, tr, useLessonsVersion } from '@/content'
import { db } from '@/lib/db'
import { useClassroom, assignmentFor } from '@/features/classroom/store'
import { useSettings } from '@/lib/settings'
import { MaterialIcon } from '@/components/MaterialIcon'
import { SubjectArt } from '@/components/illustrations/LabArt'
import type { Subject } from '@/content/types'
import { cn } from '@/lib/utils'

/** Each science keeps one tint across the library, so a lesson's kind reads before its title. */
const SUBJECT_TINT: Record<Subject, string> = {
  chemistry: 'bg-tint-pink',
  physics: 'bg-tint-lilac',
  biology: 'bg-tint-mint',
}

export function LessonsPage() {
  // Custom lessons may finish loading after the first render (B-99).
  useLessonsVersion()
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const assignments = useClassroom((s) => s.assignments)
  // Lessons the teacher assigned come first.
  const ordered = [...lessons].sort(
    (a, b) =>
      Number(!!assignmentFor(assignments, b.id)) - Number(!!assignmentFor(assignments, a.id)),
  )
  const done = useLiveQuery(
    async () =>
      new Set(
        (await db.sessions.where('status').equals('completed').toArray())
          .filter((s) => !s.demo)
          .map((s) => s.lessonId),
      ),
    [],
  )
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('lessons.title')}
        subtitle={t('lessons.subtitle')}
        actions={
          <>
            {flags.sandbox && (
              <ButtonLink to="/sandbox" size="sm" variant="outline">
                <FlaskConical className="size-4" aria-hidden /> {t('sandbox.open')}
              </ButtonLink>
            )}
            {flags.lessonBuilder && (
              <ButtonLink to="/builder" size="sm" variant="ghost">
                <PencilRuler className="size-4" aria-hidden /> {t('builder.open')}
              </ButtonLink>
            )}
          </>
        }
      />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {ordered.map((l, n) => {
          const icons = l.materials
            .slice(0, 5)
            .map((m) => materialById.get(m.materialIds[0]))
            .filter((m) => m !== undefined)
          return (
            <li key={l.id}>
              <Link
                to={`/lessons/${l.id}`}
                className="group relative flex h-full flex-col overflow-hidden rounded-[24px_24px_24px_8px] border border-line bg-surface transition-[translate,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-lift"
              >
                {/* the specimen plate: subject tint, its mark and the journal number */}
                <div
                  className={cn(
                    'relative flex items-end justify-between gap-3 px-5 pt-4 pb-3',
                    SUBJECT_TINT[l.subject],
                  )}
                >
                  <div className="min-w-0">
                    <p className="num text-xs font-semibold tracking-[0.1em] text-ink-muted uppercase">
                      {t('lessons.no')} {String(n + 1).padStart(2, '0')} ·{' '}
                      {t(`lessons.subject_${l.subject}`)}
                    </p>
                    {assignmentFor(assignments, l.id) && (
                      <Badge tone="brand" className="mt-2 bg-surface">
                        {t('lessons.assigned')}
                      </Badge>
                    )}
                  </div>
                  <SubjectArt
                    subject={l.subject}
                    className="art-settle -mb-1 w-16 shrink-0 transition-transform duration-200 group-hover:-rotate-3"
                  />
                </div>
                {done?.has(l.id) && (
                  // A "done" stamp, words and a tick, never colour alone.
                  <span className="absolute top-3 right-20 -rotate-6 rounded-[6px] border-2 border-sage-ink px-1.5 py-0.5 text-xs font-bold tracking-wide text-sage-ink uppercase dark:border-lagoon-100 dark:text-lagoon-100">
                    {t('lessons.done')}
                  </span>
                )}
                <div className="flex flex-1 flex-col gap-3 p-5 pt-4">
                  <h2 className="text-lg leading-tight font-bold">{tr(l.title, locale)}</h2>
                  <p className="text-sm text-ink-muted">{tr(l.summary, locale)}</p>
                  <span className="flex gap-1" aria-hidden>
                    {icons.map((m, i) => (
                      <MaterialIcon
                        key={`${m.id}-${i}`}
                        id={m.id}
                        fallback={m.icon}
                        className="size-8"
                      />
                    ))}
                  </span>
                  <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-dashed border-ink/15 pt-3 text-sm text-ink-muted">
                    <span className="flex items-center gap-1">
                      <GraduationCap className="size-4" aria-hidden />
                      {t('finder.grade', { grades: l.gradeLevels.join(', ') })}
                    </span>
                    <span className="num flex items-center gap-1">
                      <Clock className="size-4" aria-hidden />
                      {t('lessons.minutes', { n: l.durationMinutes })}
                    </span>
                    {l.modes.map((m) => (
                      <Badge key={m} tone={m === 'virtual' ? 'info' : 'neutral'}>
                        {t(`lessons.mode_${m}`)}
                      </Badge>
                    ))}
                  </div>
                  <span className="flex items-center gap-1 text-sm font-bold text-accent-ink">
                    {t('lessons.open')}{' '}
                    <ArrowRight
                      className="size-4 transition group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
