import { useMemo } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, BookOpen, FlaskConical, Play, ScanSearch, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { ButtonLink } from '@/components/ui/button'
import { Card, CardText, CardTitle } from '@/components/ui/card'
import { getLesson, missions, tr } from '@/content'
import { LevelCard } from '@/features/challenge/LevelCard'
import { missionStates, nextMission } from '@/features/challenge/missions'
import { nodeHref, nodeTitle } from '@/features/challenge/nodes'
import { skillsShown } from '@/features/challenge/progress'
import { useChallenge } from '@/features/challenge/useChallenge'
import { ClassGoal, Medal } from '@/features/challenge/ui'
import { QuestsCard } from '@/features/challenge/QuestsCard'
import { db } from '@/lib/db'
import { flags } from '@/lib/flags'
import { useSettings } from '@/lib/settings'

export function HomePage() {
  const { t } = useTranslation()
  const { groupName, locale } = useSettings()
  const active = useLiveQuery(
    () => db.sessions.where('status').equals('in_progress').reverse().sortBy('updatedAt'),
    [],
  )
  // A sandbox session has no lesson to continue: offer the latest lesson instead.
  const resume = active?.find((s) => !s.demo && !!getLesson(s.lessonId))
  const resumeLesson = resume ? getLesson(resume.lessonId) : undefined
  const progress = useChallenge()
  const next = useMemo(() => nextMission(missions, missionStates(missions, progress)), [progress])
  const nextHref = next ? nodeHref(next) : null

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <section className="bg-sinag relative overflow-hidden rounded-3xl p-6 text-white shadow-lift sm:p-8">
          <div
            aria-hidden
            className="absolute -right-16 -top-16 size-64 rounded-full bg-sun-300/25 blur-3xl"
          />
          <p className="relative text-sm font-semibold text-sun-200">{t('app.tagline')}</p>
          <h1 className="relative mt-2 max-w-lg text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            {t('home.findTitle')}
          </h1>
          <p className="relative mt-3 max-w-lg text-white/85">{t('home.findBody')}</p>
          <div className="relative mt-6 flex flex-col gap-2 sm:flex-row">
            <ButtonLink to="/finder" variant="secondary" size="lg">
              <ScanSearch className="size-5" aria-hidden /> {t('home.findCta')}
            </ButtonLink>
            <ButtonLink
              to="/lessons"
              size="lg"
              className="bg-white/15 text-white shadow-none hover:bg-white/25 dark:bg-white/15 dark:text-white dark:hover:bg-white/25"
            >
              <BookOpen className="size-5" aria-hidden /> {t('home.lessonsCta')}
            </ButtonLink>
          </div>
        </section>

        {flags.sandbox && (
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <CardTitle as="h2">{t('sandbox.homeTitle')}</CardTitle>
              <CardText>{t('sandbox.homeBody')}</CardText>
            </div>
            <ButtonLink to="/sandbox" variant="outline">
              <FlaskConical className="size-4" aria-hidden /> {t('sandbox.start')}
            </ButtonLink>
          </Card>
        )}

        {resume && resumeLesson && (
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <CardTitle as="h2">{tr(resumeLesson.title, locale)}</CardTitle>
              <CardText>{resume.groupName}</CardText>
            </div>
            <ButtonLink to={`/play/${resume.id}`}>
              <Play className="size-4" aria-hidden /> {t('home.continue')}
            </ButtonLink>
          </Card>
        )}

        {flags.challenge && (
          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-accent-ink">
                {t('challenge.next')}
              </p>
              <Link
                to="/missions"
                className="flex items-center gap-1 text-sm font-semibold text-accent-ink"
              >
                {t('nav.missions')} <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
            {next ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <Badge tone={next.kind === 'bughunt' ? 'sun' : 'brand'}>
                    {t(`challenge.kind_${next.kind}`)}
                  </Badge>
                  <p className="text-lg font-bold leading-tight">{nodeTitle(next, locale)}</p>
                  {next.story && <p className="text-sm text-ink-muted">{tr(next.story, locale)}</p>}
                </div>
                {nextHref && (
                  // The visible "Start" gets the mission's name for screen readers and
                  // search engines ("Start" alone does not say where it goes).
                  <ButtonLink
                    to={nextHref}
                    aria-label={`${t('challenge.play')}: ${nodeTitle(next, locale)}`}
                  >
                    {t('challenge.play')}
                  </ButtonLink>
                )}
              </div>
            ) : (
              <p className="text-sm text-ink-muted">{t('challenge.allDone')}</p>
            )}
          </Card>
        )}

        {flags.challenge && (
          <Link
            to="/badges"
            className="flex items-center justify-between gap-3 rounded-3xl border border-line bg-surface p-4 shadow-soft transition hover:shadow-lift"
          >
            <span className="font-bold">{t('challenge.badgesTitle')}</span>
            <span className="flex -space-x-2">
              {skillsShown(flags.sandbox).map((s) => (
                <Medal key={s} skill={s} tier={progress.skills[s].tier} size="sm" />
              ))}
            </span>
          </Link>
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24">
        {flags.challenge && <LevelCard p={progress} />}
        {flags.challenge && <QuestsCard compact />}
        {flags.challenge && <ClassGoal stars={progress.stars} weekStars={progress.weekStars} />}
        <Card className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-accent-ink dark:bg-brand-950/60">
            <Users className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase text-ink-soft">{t('home.group')}</p>
            <p className="truncate font-bold">
              {groupName || (
                <Link to="/settings" className="text-accent-ink underline">
                  {t('home.noGroup')}
                </Link>
              )}
            </p>
          </div>
        </Card>
      </aside>
    </div>
  )
}
