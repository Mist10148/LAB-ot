import { useMemo } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, BookOpen, FlaskConical, Play, ScanSearch, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { ButtonLink } from '@/components/ui/button'
import { Card, CardText, CardTitle, Eyebrow } from '@/components/ui/card'
import { Baso } from '@/components/mascot/Baso'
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

/** Info cards in Direction E are outlined, without the offset shadow kept for pressables. */
const INFO = 'shadow-none'

/**
 * Home (F6 phone and iPad, F7 laptop): the question card is the one hero and grows into spare
 * room; continue, the next mission and the tiles follow; the group's light, quests, the weekly
 * goal and the group name sit in the side column on wide screens and below on phones.
 */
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
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-6">
      <div className="min-w-0 space-y-4">
        <section className="relative overflow-hidden rounded-[22px] border-[2.5px] border-edge bg-tint-sky p-5 text-ink shadow-drop sm:p-7">
          <div className="flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink-muted">{t('app.tagline')}</p>
              <h1 className="mt-2 max-w-xl font-display text-3xl leading-tight font-extrabold tracking-tight text-balance sm:text-4xl">
                {t('home.findTitle')}
              </h1>
              <p className="mt-3 max-w-xl text-pretty">{t('home.findBody')}</p>
            </div>
            <Baso pose="hello" className="hidden w-24 sm:block lg:w-28" />
          </div>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <ButtonLink to="/finder" variant="secondary" size="lg">
              <ScanSearch className="size-5" aria-hidden /> {t('home.findCta')}
            </ButtonLink>
            <ButtonLink to="/lessons" variant="outline" size="lg">
              <BookOpen className="size-5" aria-hidden /> {t('home.lessonsCta')}
            </ButtonLink>
          </div>
        </section>

        {resume && resumeLesson && (
          <Card className={`${INFO} flex flex-wrap items-center justify-between gap-3`}>
            <div className="min-w-0 flex-1">
              <Eyebrow>{t('home.continue')}</Eyebrow>
              <CardTitle as="h2" className="mt-1">
                {tr(resumeLesson.title, locale)}
              </CardTitle>
              <CardText>{resume.groupName}</CardText>
            </div>
            <ButtonLink to={`/play/${resume.id}`}>
              <Play className="size-4" aria-hidden /> {t('home.continue')}
            </ButtonLink>
          </Card>
        )}

        {flags.challenge && (
          <Card className={`${INFO} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <Eyebrow className="text-accent-ink">{t('challenge.next')}</Eyebrow>
              <Link
                to="/missions"
                className="flex min-h-11 items-center gap-1 text-sm font-semibold text-accent-ink"
              >
                {t('nav.missions')} <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
            {next ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <Badge tone={next.kind === 'bughunt' ? 'sun' : 'brand'}>
                    {t(`challenge.kind_${next.kind}`)}
                  </Badge>
                  <p className="text-lg leading-tight font-bold">{nodeTitle(next, locale)}</p>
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

        {(flags.sandbox || flags.challenge) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {flags.sandbox && (
              <div className="flex min-w-0 flex-col gap-3 rounded-[18px] border-[2.5px] border-edge bg-tint-mint p-4 sm:p-5">
                <div className="min-w-0 flex-1">
                  <CardTitle as="h2">{t('sandbox.homeTitle')}</CardTitle>
                  <p className="mt-1 text-sm text-ink">{t('sandbox.homeBody')}</p>
                </div>
                <ButtonLink to="/sandbox" variant="outline" className="self-start">
                  <FlaskConical className="size-4" aria-hidden /> {t('sandbox.start')}
                </ButtonLink>
              </div>
            )}
            {flags.challenge && (
              <Link
                to="/badges"
                className="flex min-w-0 flex-col justify-between gap-3 rounded-[18px] border-[2.5px] border-edge bg-tint-lilac p-4 text-ink shadow-drop transition-[translate,box-shadow] active:translate-x-[3px] active:translate-y-[3px] active:shadow-drop-press sm:p-5"
              >
                <span className="flex items-center justify-between gap-2 font-display text-lg font-extrabold">
                  {t('challenge.badgesTitle')}
                  <ArrowRight className="size-5 shrink-0" aria-hidden />
                </span>
                <span className="grid grid-cols-4 justify-items-start gap-1.5">
                  {skillsShown(flags.sandbox).map((s) => (
                    <Medal key={s} skill={s} tier={progress.skills[s].tier} size="sm" />
                  ))}
                </span>
              </Link>
            )}
          </div>
        )}
      </div>

      <aside className="min-w-0 space-y-4 lg:sticky lg:top-24">
        {flags.challenge && <LevelCard p={progress} />}
        {flags.challenge && <QuestsCard compact />}
        {flags.challenge && <ClassGoal stars={progress.stars} weekStars={progress.weekStars} />}
        <Card className={`${INFO} flex items-center gap-3`}>
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint-pink text-ink">
            <Users className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink-soft uppercase">{t('home.group')}</p>
            <p className="font-bold [overflow-wrap:anywhere]">
              {groupName || (
                <Link
                  to="/settings"
                  className="inline-flex min-h-12 items-center text-accent-ink underline"
                >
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
