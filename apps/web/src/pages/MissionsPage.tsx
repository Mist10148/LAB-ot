import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { BookOpen, Bug, Check, Clock, Lock, type LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { catalogById, getChallenge, getLesson, missions, tr } from '@/content'
import type { Locale, MissionNode } from '@/content/types'
import { LevelCard } from '@/features/challenge/LevelCard'
import { missionStates, type NodeState } from '@/features/challenge/missions'
import { useChallenge } from '@/features/challenge/useChallenge'
import { ClassGoal } from '@/features/challenge/ui'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

const KIND_ICON: Record<MissionNode['kind'], LucideIcon> = {
  lesson: BookOpen,
  bughunt: Bug,
  soon: Clock,
}

export function nodeTitle(node: MissionNode, locale: Locale): string {
  if (node.kind === 'lesson') return tr(getLesson(node.lessonId)?.title, locale)
  if (node.kind === 'bughunt')
    return tr(getChallenge(node.lessonId, node.challengeId)?.title, locale)
  return tr(catalogById.get(node.catalogId)?.title, locale)
}

export function nodeHref(node: MissionNode): string | null {
  if (node.kind === 'lesson') return `/lessons/${node.lessonId}`
  if (node.kind === 'bughunt') return `/challenge/${node.lessonId}/${node.challengeId}`
  return null
}

function NodeDot({ node, state }: { node: MissionNode; state: NodeState }) {
  const Icon = state === 'done' ? Check : state === 'locked' ? Lock : KIND_ICON[node.kind]
  return (
    <span
      className={cn(
        'relative z-10 grid size-16 shrink-0 place-items-center rounded-full border-4 transition',
        state === 'done' &&
          'border-sun-300 bg-gradient-to-br from-sun-300 to-sun-500 text-sun-950 shadow-soft',
        state === 'open' &&
          'animate-glow border-brand-200 bg-brand-600 text-white shadow-lift dark:border-brand-800 dark:bg-brand-400 dark:text-brand-950',
        state === 'locked' && 'border-line bg-surface-2 text-ink-soft',
        state === 'soon' && 'border-dashed border-line bg-surface text-ink-soft',
      )}
    >
      <Icon className="size-7" aria-hidden />
    </span>
  )
}

/** Mission path (P7-13): a winding trail of lessons and bug hunts with branch choices. */
export function MissionsPage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const progress = useChallenge()
  const states = useMemo(() => missionStates(missions, progress), [progress])

  return (
    <div className="space-y-6">
      <PageHeader title={t('challenge.missionsTitle')} subtitle={t('challenge.missionsSubtitle')} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-8">
          {missions.units.map((unit, ui) => (
            <section key={unit.id} className="space-y-4" aria-labelledby={`unit-${unit.id}`}>
              <Card className="relative overflow-hidden">
                <p className="text-xs font-bold uppercase tracking-wider text-accent-ink">
                  {t('challenge.missionsTitle')} {ui + 1}
                </p>
                <h2 id={`unit-${unit.id}`} className="text-xl font-extrabold">
                  {tr(unit.title, locale)}
                </h2>
                <p className="mt-1 text-sm text-ink-muted">{tr(unit.story, locale)}</p>
              </Card>

              <ol className="relative">
                {unit.nodes.map((node, i) => {
                  const state = states.get(node.id) ?? 'locked'
                  const href = nodeHref(node)
                  const last = i === unit.nodes.length - 1
                  return (
                    <li key={node.id} className="relative pb-6 last:pb-0">
                      {!last && (
                        <span
                          aria-hidden
                          className={cn(
                            'absolute left-[1.875rem] top-16 h-[calc(100%-4rem)] w-1 rounded-full',
                            state === 'done' ? 'bg-sun-300' : 'bg-line',
                          )}
                        />
                      )}
                      <div className="flex items-start gap-4">
                        <NodeDot node={node} state={state} />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <Badge
                              tone={
                                node.kind === 'bughunt'
                                  ? 'sun'
                                  : node.kind === 'soon'
                                    ? 'neutral'
                                    : 'brand'
                              }
                            >
                              {t(`challenge.kind_${node.kind}`)}
                            </Badge>
                            {state === 'done' && (
                              <Badge tone="ok">{t('challenge.state_done')}</Badge>
                            )}
                          </div>
                          <p
                            className={cn(
                              'font-bold leading-tight',
                              state === 'locked' && 'text-ink-soft',
                            )}
                          >
                            {nodeTitle(node, locale)}
                          </p>
                          {node.story && state !== 'locked' && (
                            <p className="text-xs text-ink-muted">{tr(node.story, locale)}</p>
                          )}
                          {state === 'locked' && (
                            <p className="text-xs text-ink-soft">{t('challenge.state_locked')}</p>
                          )}
                          {href && (state === 'open' || state === 'done') && (
                            <ButtonLink
                              to={href}
                              size="sm"
                              variant={state === 'open' ? 'primary' : 'ghost'}
                              className="mt-1"
                            >
                              {state === 'open' ? t('challenge.play') : t('challenge.replay')}
                            </ButtonLink>
                          )}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </section>
          ))}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <LevelCard p={progress} />
          <ClassGoal points={progress.points} />
        </aside>
      </div>
    </div>
  )
}
