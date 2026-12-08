import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Bug, Check, ClipboardList, Lightbulb, Sparkles } from 'lucide-react'
import { NotFoundCard } from '@/components/NotFoundCard'
import { Badge } from '@/components/ui/badge'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { Progress } from '@/components/ui/progress'
import { getChallenge, tr } from '@/content'
import { makeEvent } from '@/features/assessment/events'
import { bugHuntReducer, currentClue, initialBugHunt, isSolved } from '@/features/challenge/bughunt'
import { POINTS } from '@/features/challenge/progress'
import { useChallenge } from '@/features/challenge/useChallenge'
import { SunBurst } from '@/features/challenge/SunBurst'
import { recordEvent } from '@/lib/db'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

/**
 * Bug-hunt events stay on this device: they belong to no lesson session, so they
 * are written to the local event log only (never queued for upload).
 */
function logLocal(
  lessonId: string,
  challengeId: string,
  type: 'challenge_started' | 'challenge_fixed',
  group: string,
  extra = {},
) {
  // The group name keeps progress separate when several groups share one phone.
  void recordEvent(
    makeEvent(`challenge:${lessonId}:${challengeId}`, type, {
      lessonId,
      challengeId,
      group,
      ...extra,
    }),
  ).catch((err: unknown) => console.error('Sinag: could not save bug hunt', err))
}

/** Fix-the-broken-setup challenge (P7-12). A new hunt always starts from a fresh state. */
export function BugHuntPage() {
  const { lessonId = '', challengeId = '' } = useParams()
  return (
    <BugHunt key={`${lessonId}/${challengeId}`} lessonId={lessonId} challengeId={challengeId} />
  )
}

function BugHunt({ lessonId, challengeId }: { lessonId: string; challengeId: string }) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const group = useSettings((s) => s.groupName)
  const progress = useChallenge()
  // Solved before this visit? Then a replay is practice: no new points (B-27).
  const [solvedBefore, setSolvedBefore] = useState<boolean | null>(null)
  if (solvedBefore === null && progress.ready)
    setSolvedBefore(progress.fixedChallenges.has(`${lessonId}:${challengeId}`))
  const challenge = getChallenge(lessonId, challengeId)
  const reducer = useMemo(
    () => (challenge ? bugHuntReducer(challenge) : (s: typeof initialBugHunt) => s),
    [challenge],
  )
  const [state, dispatch] = useReducer(reducer, initialBugHunt)
  const panelRef = useRef<HTMLDivElement>(null)
  const solved = !!challenge && isSolved(challenge, state)
  const logged = useRef({ started: false, fixed: false })

  useEffect(() => {
    if (!challenge || logged.current.started) return
    logged.current.started = true
    logLocal(lessonId, challengeId, 'challenge_started', group)
  }, [challenge, lessonId, challengeId, group])

  useEffect(() => {
    if (!solved || logged.current.fixed) return
    logged.current.fixed = true
    logLocal(lessonId, challengeId, 'challenge_fixed', group, { bugs: challenge?.bugs.length })
  }, [solved, lessonId, challengeId, challenge, group])

  // On phones the fix options sit below the table: bring them into view.
  useEffect(() => {
    if (state.active && window.matchMedia('(max-width: 1023px)').matches)
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [state.active])

  if (!challenge) return <NotFoundCard />
  const active = challenge.bugs.find((b) => b.id === state.active)
  const explained = challenge.bugs.find((b) => b.id === state.explained)
  const clue = currentClue(challenge, state)
  const fixedItems = new Set(
    challenge.bugs.filter((b) => state.fixed.includes(b.id)).map((b) => b.item),
  )

  if (solved)
    return (
      <div className="mx-auto max-w-xl space-y-6">
        <section className="relative overflow-hidden rounded-[22px] border-[2.5px] border-edge bg-tint-mint text-center text-ink shadow-drop px-6 py-12">
          <SunBurst />
          <div className="relative space-y-3">
            <span className="mx-auto grid size-20 animate-pop place-items-center rounded-[22px] border-[3px] border-edge bg-sun-300 text-[#1b1b2f] shadow-drop">
              <Sparkles className="size-10" aria-hidden />
            </span>
            <h1 className="font-display text-3xl font-extrabold tracking-tight">
              {t('challenge.solvedTitle')}
            </h1>
            <p className="text-ink-muted">{t('challenge.solvedBody')}</p>
            <Badge tone="sun" className="text-sm">
              {solvedBefore
                ? t('challenge.practiceAgain')
                : t('challenge.gained', { n: POINTS.challenge_fixed })}
            </Badge>
          </div>
        </section>
        {/* What each fix teaches, including the last one (it used to be skipped). */}
        <Card className="space-y-3">
          <h2 className="font-bold">{t('challenge.whatYouFixed')}</h2>
          <ul className="space-y-3 text-sm">
            {challenge.bugs.map((b) => {
              const item = challenge.scene.find((x) => x.id === b.item)
              return (
                <li key={b.id} className="flex gap-3">
                  <span aria-hidden className="text-2xl leading-none">
                    {item?.icon}
                  </span>
                  <span>
                    <span className="font-semibold">{tr(item?.label, locale)}: </span>
                    {tr(b.why, locale)}
                  </span>
                </li>
              )
            })}
          </ul>
        </Card>
        <ButtonLink to="/missions" size="lg" block>
          {t('challenge.backToMissions')}
        </ButtonLink>
      </div>
    )

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <span className="inline-flex items-center gap-1">
            <Bug className="size-4" aria-hidden /> {t('challenge.kind_bughunt')}
          </span>
        }
        title={tr(challenge.title, locale)}
        subtitle={tr(challenge.story, locale)}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Card className="space-y-4">
          {challenge.plan && (
            <div className="flex gap-3 rounded-2xl bg-brand-50 p-3 text-sm dark:bg-brand-950/50">
              <ClipboardList className="mt-0.5 size-5 shrink-0 text-accent-ink" aria-hidden />
              <p>
                <span className="font-bold">{t('challenge.plan')}: </span>
                {tr(challenge.plan, locale).replace(/^[^:]+:\s*/, '')}
              </p>
            </div>
          )}
          <p className="text-sm font-semibold text-ink-muted">{t('challenge.tapHint')}</p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {challenge.scene.map((item) => {
              const fixed = fixedItems.has(item.id)
              const isActive = active?.item === item.id
              const ok = state.lastOk === item.id
              return (
                <li key={item.id}>
                  <button
                    onClick={() => dispatch({ type: 'tap', item: item.id })}
                    aria-pressed={isActive}
                    className={cn(
                      'relative flex h-full w-full flex-col items-center gap-1 rounded-2xl border-2 p-3 text-center transition active:scale-[0.98]',
                      fixed &&
                        'border-emerald-400 bg-emerald-50 dark:border-emerald-600 dark:bg-emerald-950/40',
                      isActive &&
                        'border-sun-400 bg-sun-50 ring-4 ring-sun-300/40 dark:bg-sun-700/20',
                      ok && 'border-line bg-surface-2',
                      !fixed && !isActive && !ok && 'border-line bg-surface hover:border-brand-400',
                    )}
                  >
                    {fixed && (
                      <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-emerald-500 text-white">
                        <Check className="size-4" aria-hidden />
                      </span>
                    )}
                    <span className="text-4xl" aria-hidden>
                      {item.icon}
                    </span>
                    <span className="text-sm font-bold">{tr(item.label, locale)}</span>
                    {item.detail && (
                      <span className="text-xs text-ink-muted">{tr(item.detail, locale)}</span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>

        <div ref={panelRef} className="scroll-mt-20 space-y-4 lg:sticky lg:top-24">
          <Card className="space-y-2">
            <div className="flex items-center justify-between text-sm font-semibold">
              <span>
                {t('challenge.bugsFound', { n: state.fixed.length, total: challenge.bugs.length })}
              </span>
              <Bug className="size-4 text-ink-soft" aria-hidden />
            </div>
            <Progress
              value={(state.fixed.length / challenge.bugs.length) * 100}
              tone="sun"
              label={t('challenge.kind_bughunt')}
            />
          </Card>

          <Card className="space-y-3" aria-live="polite">
            {active ? (
              <>
                <p className="font-bold">{t('challenge.foundBug')}</p>
                <div className="space-y-2">
                  {active.options.map((o) => (
                    <button
                      key={o.id}
                      onClick={() => dispatch({ type: 'choose', option: o.id })}
                      className={cn(
                        'w-full rounded-2xl border-2 p-3 text-left text-sm font-semibold transition',
                        state.wrongOption === o.id
                          ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200'
                          : 'border-line bg-surface hover:border-brand-400',
                      )}
                    >
                      {tr(o.text, locale)}
                    </button>
                  ))}
                </div>
                {state.wrongOption && (
                  <p className="text-sm text-ink-muted">{t('challenge.tryOther')}</p>
                )}
              </>
            ) : explained ? (
              <>
                <p className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300">
                  <Check className="size-5" aria-hidden /> {t('challenge.fixed')}
                </p>
                <p className="text-sm">{tr(explained.why, locale)}</p>
                <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'dismiss' })}>
                  {t('common.close')}
                </Button>
              </>
            ) : state.lastOk ? (
              <p className="text-sm">{t('challenge.looksFine')}</p>
            ) : (
              <p className="text-sm text-ink-muted">{t('challenge.tapHint')}</p>
            )}
          </Card>

          {clue && !active && (
            <Card className="flex gap-3 border-sun-300 bg-sun-50 dark:border-sun-700 dark:bg-sun-700/15">
              <Lightbulb className="mt-0.5 size-5 shrink-0 text-sun-600" aria-hidden />
              <p className="text-sm">
                <span className="font-bold">{t('challenge.clue')}: </span>
                {tr(clue, locale)}
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
