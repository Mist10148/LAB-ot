import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Play, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { ButtonLink } from '@/components/ui/button'
import { Card, CardText, CardTitle, Eyebrow } from '@/components/ui/card'
import { Baso } from '@/components/mascot/Baso'
import {
  NotebookArt,
  ScannerArt,
  ShelfBackdrop,
  VirtualArt,
} from '@/components/illustrations/LabArt'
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
import { cn } from '@/lib/utils'

/**
 * One entrance to a mode, drawn like a game's mode-select banner: a roman numeral tag, an
 * illustration that breaks out of the top edge, and the whole banner is the link.
 */
function ModeBanner({
  to,
  numeral,
  art,
  title,
  body,
  cta,
  className,
}: {
  to: string
  numeral: string
  art: ReactNode
  title: string
  body?: string
  cta: string
  className?: string
}) {
  return (
    <Link
      to={to}
      className={cn(
        'clay clay-press group relative flex min-w-0 flex-col rounded-[28px_28px_28px_10px] p-4 pt-3 text-[#303342] sm:p-5',
        className,
      )}
    >
      <span
        aria-hidden
        className="num absolute top-3 left-4 rounded-[6px] bg-white/70 px-1.5 text-xs font-semibold tracking-[0.12em] text-[#303342]"
      >
        {numeral}
      </span>
      <span className="art-settle -mt-9 mb-1 flex justify-end">{art}</span>
      <span className="font-display text-xl leading-tight font-bold tracking-tight">{title}</span>
      {body && <span className="mt-1.5 max-w-prose text-sm text-pretty">{body}</span>}
      <span className="mt-auto flex items-center gap-1.5 pt-4 text-sm font-bold">
        {cta}
        <ArrowRight
          className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
          aria-hidden
        />
      </span>
    </Link>
  )
}

/**
 * Home: the entrance to the student's own lab. The question and Baso on his shelf open the
 * page; three numbered mode banners (scan, lessons, sandbox) replace a grid of equal cards;
 * continue, the next mission and badges follow; progress sits in the side column on wide
 * screens and below on phones.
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
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-8">
      <div className="min-w-0 space-y-8">
        <header className="relative pt-2">
          <div className="pointer-events-none absolute right-0 bottom-0 hidden w-72 sm:block lg:w-80">
            <ShelfBackdrop className="w-full" />
            <Baso pose="hello" className="art-settle absolute right-10 bottom-[9%] w-20 lg:w-24" />
          </div>
          <div className="relative max-w-xl sm:pr-60 lg:pr-64">
            <p className="font-hand text-lg text-peach-ink dark:text-clay-peach">
              {t('app.tagline')}
            </p>
            <h1 className="mt-1 font-display text-[32px] leading-[1.04] font-extrabold tracking-[-0.025em] text-balance sm:text-[40px]">
              {t('home.findTitle')}
            </h1>
          </div>
        </header>

        <div
          className={cn(
            'grid grid-cols-2 gap-x-3 gap-y-10 pt-6 sm:gap-x-4',
            flags.sandbox ? 'sm:grid-cols-[1.35fr_1fr_1fr]' : 'sm:grid-cols-[1.35fr_1fr]',
          )}
        >
          <ModeBanner
            to="/finder"
            numeral="I"
            art={<ScannerArt className="w-32 sm:w-36" />}
            title={t('home.findCta')}
            body={t('home.findBody')}
            cta={t('nav.finder')}
            className="col-span-2 bg-clay-blue sm:col-span-1 sm:min-h-72"
          />
          <ModeBanner
            to="/lessons"
            numeral="II"
            art={<NotebookArt className="w-28 sm:w-32" />}
            title={t('home.lessonsCta')}
            cta={t('nav.lessons')}
            className={cn(
              'notebook border-line pl-9 text-ink sm:mt-8 sm:min-h-56 sm:self-start sm:pl-10',
              !flags.sandbox && 'col-span-2 sm:col-span-1',
            )}
          />
          {flags.sandbox && (
            <ModeBanner
              to="/sandbox"
              numeral="III"
              art={<VirtualArt className="w-28 sm:w-32" />}
              title={t('sandbox.homeTitle')}
              cta={t('sandbox.start')}
              className="bg-clay-lavender sm:mt-3 sm:min-h-60 sm:self-start"
            />
          )}
        </div>

        {resume && resumeLesson && (
          <section className="relative flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-line bg-surface py-4 pr-4 pl-6">
            <span
              aria-hidden
              className="absolute top-0 left-3 h-8 w-3 bg-clay-peach [clip-path:polygon(0_0,100%_0,100%_100%,50%_75%,0_100%)]"
            />
            <div className="min-w-0 flex-1 pl-2">
              <Eyebrow>{t('home.continue')}</Eyebrow>
              <CardTitle as="h2" className="mt-1">
                {tr(resumeLesson.title, locale)}
              </CardTitle>
              <CardText>{resume.groupName}</CardText>
            </div>
            <ButtonLink to={`/play/${resume.id}`}>
              <Play className="size-4" aria-hidden /> {t('home.continue')}
            </ButtonLink>
          </section>
        )}

        {flags.challenge && (
          <Card className="space-y-3">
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

        {flags.challenge && (
          <Link
            to="/badges"
            className="clay clay-press flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-[10px_24px_24px_24px] bg-tint-pink p-4 text-ink sm:p-5"
          >
            <span className="flex items-center gap-2 font-display text-lg font-bold">
              {t('challenge.badgesTitle')}
              <ArrowRight className="size-5 shrink-0" aria-hidden />
            </span>
            <span className="flex flex-wrap gap-1.5">
              {skillsShown(flags.sandbox).map((s) => (
                <Medal key={s} skill={s} tier={progress.skills[s].tier} size="sm" />
              ))}
            </span>
          </Link>
        )}
      </div>

      <aside className="min-w-0 space-y-4 lg:sticky lg:top-24">
        {flags.challenge && <LevelCard p={progress} />}
        {flags.challenge && <QuestsCard compact />}
        {flags.challenge && <ClassGoal stars={progress.stars} weekStars={progress.weekStars} />}
        <div className="flex items-center gap-3 border-t border-dashed border-ink/20 pt-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-tint-peach text-ink">
            <Users className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="num text-xs font-semibold text-ink-soft uppercase">{t('home.group')}</p>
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
        </div>
      </aside>
    </div>
  )
}
