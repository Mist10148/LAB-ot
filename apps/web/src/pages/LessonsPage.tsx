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
        {ordered.map((l) => {
          const icons = l.materials
            .slice(0, 5)
            .map((m) => materialById.get(m.materialIds[0]))
            .filter((m) => m !== undefined)
          return (
            <li key={l.id}>
              <Link
                to={`/lessons/${l.id}`}
                className="group flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift"
              >
                <div className="bg-sinag flex items-center justify-between px-5 py-4 text-white">
                  <span className="flex gap-1.5" aria-hidden>
                    {icons.map((m, i) => (
                      <span
                        key={`${m.id}-${i}`}
                        className="grid size-9 place-items-center rounded-[10px] bg-white"
                      >
                        <MaterialIcon
                          id={m.id}
                          fallback={m.icon}
                          className="size-7 dark:bg-transparent"
                        />
                      </span>
                    ))}
                  </span>
                  <span className="flex gap-1.5">
                    {assignmentFor(assignments, l.id) && (
                      <Badge tone="brand">{t('lessons.assigned')}</Badge>
                    )}
                    {done?.has(l.id) && <Badge tone="sun">{t('lessons.done')}</Badge>}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-3 p-5">
                  <h2 className="text-lg font-bold leading-tight">{tr(l.title, locale)}</h2>
                  <p className="text-sm text-ink-muted">{tr(l.summary, locale)}</p>
                  <div className="mt-auto flex flex-wrap gap-1.5">
                    <Badge tone="brand">
                      <GraduationCap className="size-3.5" aria-hidden />
                      {t('finder.grade', { grades: l.gradeLevels.join(', ') })}
                    </Badge>
                    <Badge>
                      <Clock className="size-3.5" aria-hidden />
                      {t('lessons.minutes', { n: l.durationMinutes })}
                    </Badge>
                    {l.modes.map((m) => (
                      <Badge key={m} tone="info">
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
