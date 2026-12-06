import { useTranslation } from 'react-i18next'
import {
  Compass,
  Eye,
  FlaskConical,
  Lightbulb,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { useClassroom } from '@/features/classroom/store'
import { useAuth } from '@/lib/auth'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import type { SkillId, SkillProgress, Tier } from './progress'

export const SKILL_ICON: Record<SkillId, LucideIcon> = {
  safety: ShieldCheck,
  predictor: Lightbulb,
  observer: Eye,
  fixer: Wrench,
  independent: Compass,
  explainer: MessageCircle,
  steward: ShieldAlert,
  curious: FlaskConical,
}

const TIER_RING: Record<Tier, string> = {
  bronze: 'from-orange-300 to-orange-600 text-white',
  silver: 'from-slate-200 to-slate-400 text-slate-800',
  gold: 'from-sun-200 to-sun-500 text-sun-950',
}

/** A round skill medal. Unearned medals are outlined, never hidden. */
export function Medal({
  skill,
  tier,
  size = 'md',
}: {
  skill: SkillId
  tier: Tier | null
  size?: 'sm' | 'md' | 'lg'
}) {
  const Icon = SKILL_ICON[skill]
  const dim = { sm: 'size-10', md: 'size-14', lg: 'size-20' }[size]
  const icon = { sm: 'size-5', md: 'size-7', lg: 'size-10' }[size]
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-full',
        dim,
        tier
          ? cn('bg-gradient-to-br shadow-soft ring-4 ring-surface', TIER_RING[tier])
          : 'border-2 border-dashed border-line text-ink-soft',
      )}
    >
      <Icon className={icon} aria-hidden />
    </span>
  )
}

export function SkillCard({ skill, p }: { skill: SkillId; p: SkillProgress }) {
  const { t } = useTranslation()
  const pct = p.next ? Math.round((p.count / p.next) * 100) : 100
  return (
    <Card className="flex items-center gap-4 p-4">
      <Medal skill={skill} tier={p.tier} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-bold">{t(`challenge.skill_${skill}`)}</p>
          <p className="text-xs font-semibold text-ink-soft">
            {p.tier ? t(`challenge.tier_${p.tier}`) : t('challenge.notYet')}
          </p>
        </div>
        <p className="text-xs text-ink-muted">{t(`challenge.skill_${skill}_desc`)}</p>
        <Progress value={pct} tone="sun" label={t(`challenge.skill_${skill}`)} />
        <p className="text-[11px] text-ink-soft">
          {p.next ? t('challenge.toNext', { n: p.count, next: p.next }) : t('challenge.maxed')}
        </p>
      </div>
    </Card>
  )
}

/** Stars this phone's groups light together before a class goal is set (offline lantern). */
export const CLASS_GOAL_DEFAULT = 30
/** A student alone lights a personal lantern each week (solo mode). */
export const SOLO_WEEKLY_GOAL = 10

/** Shared milestones for the class lantern: everyone's light adds up. */
export function lanternMilestone(pct: number): 'start' | 'quarter' | 'half' | 'almost' | 'lit' {
  if (pct >= 100) return 'lit'
  if (pct >= 75) return 'almost'
  if (pct >= 50) return 'half'
  if (pct >= 25) return 'quarter'
  return 'start'
}

/**
 * Cooperative class goal: everyone's progress lights one shared lantern (no ranking).
 * Uses the teacher's goal once the group has joined a class. Offline it counts the
 * process stars earned on this phone, the same unit as the default teacher goal, so the
 * lantern doesn't switch between points and stars when the group joins a class.
 */
export function ClassGoal({
  stars,
  weekStars,
  target = CLASS_GOAL_DEFAULT,
}: {
  stars: number
  /** This week's stars: with no class, the lantern is the student's own (solo mode). */
  weekStars?: number
  target?: number
}) {
  const { t } = useTranslation()
  const goal = useClassroom((s) => s.goal)
  const inClass = !!useAuth((a) => a.classId)
  // No class and no teacher: a personal weekly lantern, with no class or teacher words.
  const solo = !inClass && !goal && weekStars !== undefined
  const value = goal ? goal.progress : solo ? weekStars : stars
  const max = goal ? goal.target : solo ? SOLO_WEEKLY_GOAL : target
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100))
  return (
    <Card className="relative overflow-hidden">
      <div className="flex items-center gap-4">
        <div className="relative grid size-16 shrink-0 place-items-center">
          <svg viewBox="0 0 64 64" className="absolute inset-0" aria-hidden>
            <circle cx="32" cy="32" r="28" fill="none" stroke="var(--line)" strokeWidth="6" />
            <circle
              cx="32"
              cy="32"
              r="28"
              fill="none"
              stroke="var(--color-sun-400)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${(pct / 100) * 175.9} 175.9`}
              transform="rotate(-90 32 32)"
            />
          </svg>
          <Sparkles
            className={cn('size-7', pct > 0 ? 'text-sun-500' : 'text-ink-soft')}
            aria-hidden
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wider text-accent-ink">
            {t(solo ? 'challenge.soloGoal' : 'challenge.classGoal')}
          </p>
          <p className="font-bold">
            {goal
              ? goal.title
              : solo
                ? t('challenge.soloGoalTitle', { target: SOLO_WEEKLY_GOAL })
                : t('challenge.classGoalTitle')}
          </p>
          <p className="text-sm text-ink-muted">
            {goal
              ? `${goal.progress} / ${goal.target} · ${t(`teacherx.metric_${goal.metric}`)}`
              : t(solo ? 'challenge.soloGoalProgress' : 'challenge.classGoalProgress', {
                  stars: value.toLocaleString(),
                  target: max.toLocaleString(),
                })}
          </p>
          {pct > 0 && (
            <p className="mt-1 text-xs font-semibold text-sun-700 dark:text-sun-300">
              {t(`challenge.${solo ? 'lanternSolo' : 'lantern'}_${lanternMilestone(pct)}`)}
            </p>
          )}
          {!goal && (
            <p className="mt-1 text-[11px] text-ink-soft">
              {t(solo ? 'challenge.soloGoalNote' : 'challenge.classGoalLocal')}
            </p>
          )}
        </div>
      </div>
    </Card>
  )
}
