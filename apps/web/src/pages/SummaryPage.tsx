import { useEffect, useMemo } from 'react'
import { useParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { MotionConfig, motion } from 'framer-motion'
import { Palette, Star, TrendingUp } from 'lucide-react'
import { NotFoundCard } from '@/components/NotFoundCard'
import { Badge } from '@/components/ui/badge'
import { ButtonLink } from '@/components/ui/button'
import { AddedToLabBook } from '@/features/labbook/journal/AddedToLabBook'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { getLesson, tr } from '@/content'
import { CRITERIA } from '@/features/assessment/scoring'
import { computeProgress, diffProgress } from '@/features/challenge/progress'
import {
  useChallengeData,
  useQuestChoices,
  withQuestBonus,
} from '@/features/challenge/useChallenge'
import { SunBurst } from '@/features/challenge/SunBurst'
import { Medal } from '@/features/challenge/ui'
import { SaveProgressCard } from '@/features/account/SaveProgressCard'
import { db, isDemoSessionId } from '@/lib/db'
import { flags } from '@/lib/flags'
import { playSfx } from '@/lib/sfx'
import { useSettings } from '@/lib/settings'

/** Student summary: stars, Challenge Mode gains and process feedback per criterion (P6-09). */
export function SummaryPage() {
  const { sessionId = '' } = useParams()
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  // null = loaded but missing; undefined = still loading.
  const session = useLiveQuery(async () => (await db.sessions.get(sessionId)) ?? null, [sessionId])
  const { sessions, events, ready } = useChallengeData()
  // A chime for a lesson just finished, not for opening an old summary.
  const justDone = !!session?.completedAt && Date.now() - session.completedAt < 60_000
  useEffect(() => {
    if (justDone) playSfx('complete')
  }, [justDone])
  // Gains for the group that did this lesson (others may share the phone).
  const group = useMemo(
    () =>
      session?.groupName.trim() ? { name: session.groupName, classId: session.classId } : undefined,
    [session],
  )
  const choices = useQuestChoices(group)
  const gain = useMemo(() => {
    if (!ready || !session || session.demo) return null
    // Quest bonuses are included on both sides, so "level up" here matches the level card.
    const before = withQuestBonus(
      computeProgress(sessions, events, { getLesson, group, excludeSessionId: session.id }),
      sessions,
      events,
      group,
      choices,
      { excludeSessionId: session.id },
    )
    const after = withQuestBonus(
      computeProgress(sessions, events, { getLesson, group }),
      sessions,
      events,
      group,
      choices,
    )
    return diffProgress(before, after)
  }, [ready, session, sessions, events, group, choices])

  if (session === undefined)
    // A blank, busy space while the saved session loads (a few ms), not a flash of "…".
    return <div className="min-h-[60dvh]" aria-busy="true" />
  const lesson = session ? getLesson(session.lessonId) : undefined
  const score = session?.score
  if (!session || !lesson || !score) return <NotFoundCard message={t('errors.sessionNotFound')} />
  // A demo-path run (P8-212) is a short slice of the lesson: its score against the full
  // lesson would only mislead on stage, so it shows what to say and the way back instead.
  const demoPath = isDemoSessionId(session.id)

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto max-w-4xl space-y-6">
        <section className="relative overflow-hidden rounded-[22px] border-[1.5px] border-ink/15 bg-tint-mint text-center text-ink shadow-drop px-6 py-10">
          <SunBurst />
          <div className="relative space-y-2">
            <motion.h1
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl"
            >
              {t('summary.title')}
            </motion.h1>
            <p className="font-semibold text-ink-muted">{tr(lesson.title, locale)}</p>
            {!demoPath && (
              <ul
                className="flex flex-wrap justify-center gap-2 pt-3"
                aria-label={t('summary.stars')}
              >
                {score.stars.map((s, i) => (
                  <motion.li
                    key={s}
                    initial={{ y: 12, opacity: 0, scale: 0.8 }}
                    animate={{ y: 0, opacity: 1, scale: 1 }}
                    transition={{ delay: 0.3 + 0.15 * i }}
                    className="flex items-center gap-1.5 rounded-full border-2 border-edge bg-surface px-3 py-1.5 text-sm font-semibold text-ink"
                  >
                    <Star className="size-5 fill-sun-300 text-[#1b1b2f]" aria-hidden />{' '}
                    {t(`summary.star_${s}`)}
                  </motion.li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Two stacks that fill independently, so a short card never leaves a hole beside
            a tall one: the score and the Lab Book on one side, the group's light on the other. */}
        <div className="grid items-start gap-4 md:grid-cols-2">
          <div className="space-y-4">
            {demoPath ? (
              <Card className="space-y-3" data-demo-summary>
                <h2 className="font-bold">{t('demo.doneTitle')}</h2>
                <p className="text-sm text-ink-muted">{t('demo.doneBody')}</p>
                {lesson.demo?.say && (
                  <p className="rounded-2xl bg-surface-2 p-3">
                    <span className="font-semibold">{t('demo.say')} </span>
                    {tr(lesson.demo.say, locale)}
                  </p>
                )}
              </Card>
            ) : (
              <Card className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-bold">{t('summary.score')}</h2>
                  <p className="text-3xl font-extrabold text-accent-ink">
                    {formatTotal(score.total)}
                  </p>
                </div>
                <p className="font-semibold">{t(`summary.level_${score.level}`)}</p>
                {CRITERIA.map((c) => (
                  <div key={c.id} className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span>{t(`summary.criteria_${c.id}`)}</span>
                      <span className="font-semibold">
                        {score.criteria[c.id]} / {c.max}
                      </span>
                    </div>
                    <Progress
                      value={(score.criteria[c.id] / c.max) * 100}
                      label={t(`summary.criteria_${c.id}`)}
                    />
                  </div>
                ))}
              </Card>
            )}
            {/* An optional account to keep this progress (P8-110); never blocks anything. */}
            {!session.demo && <SaveProgressCard />}
            {flags.labJournal && !session.demo && <AddedToLabBook session={session} />}
          </div>
          {flags.challenge && gain && (
            <div className="space-y-4">
              <Card className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold">{t('challenge.yourProgress')}</h2>
                  <Badge tone="sun" className="text-sm">
                    {t('challenge.gained', { n: gain.points })}
                  </Badge>
                </div>
                {gain.levelUp && (
                  <p className="flex items-center gap-2 rounded-2xl bg-sun-50 p-3 font-semibold text-sun-700 dark:bg-sun-700/15 dark:text-sun-200">
                    <TrendingUp className="size-5" aria-hidden />
                    {t('challenge.levelUp', { level: t(`challenge.level_${gain.levelUp}`) })}
                  </p>
                )}
                {gain.tiers.length > 0 && (
                  <ul className="space-y-2">
                    {gain.tiers.map(({ skill, tier }) => (
                      <motion.li
                        key={skill}
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="flex items-center gap-3"
                      >
                        <Medal skill={skill} tier={tier} size="sm" />
                        <span className="text-sm font-semibold">
                          {t('challenge.newMedal', {
                            skill: t(`challenge.skill_${skill}`),
                            tier: t(`challenge.tier_${tier}`),
                          })}
                        </span>
                      </motion.li>
                    ))}
                  </ul>
                )}
                {gain.colors.length > 0 && (
                  <div className="space-y-2">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <Palette className="size-4 text-accent-ink" aria-hidden />{' '}
                      {t('challenge.newColors')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {gain.colors.map((label) => {
                        const band = lesson.colorTable?.find((b) => b.label === label)
                        return (
                          <span
                            key={label}
                            className="flex items-center gap-1.5 rounded-full bg-surface-2 py-1 pl-1 pr-3 text-xs font-semibold"
                          >
                            <span
                              className="size-5 rounded-full"
                              style={
                                band ? { background: `rgb(${band.rgb.join(' ')})` } : undefined
                              }
                              aria-hidden
                            />
                            {band ? tr(band.name, locale) : label}
                          </span>
                        )
                      })}
                    </div>
                  </div>
                )}
              </Card>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          {demoPath && (
            <ButtonLink to="/demo" size="lg" block className="sm:flex-1">
              {t('demo.back')}
            </ButtonLink>
          )}
          {flags.challenge && !demoPath && (
            <ButtonLink to="/missions" size="lg" block className="sm:flex-1">
              {t('challenge.next')}
            </ButtonLink>
          )}
          <ButtonLink to="/" size="lg" variant="outline" block className="sm:flex-1">
            {t('summary.home')}
          </ButtonLink>
        </div>
      </div>
    </MotionConfig>
  )
}

/**
 * The total with its one decimal, so it always agrees with the level: 89.6 shown as "90"
 * next to "Very Satisfactory" looked like a mistake.
 */
function formatTotal(total: number): string {
  return Number.isInteger(total) ? String(total) : total.toFixed(1)
}
