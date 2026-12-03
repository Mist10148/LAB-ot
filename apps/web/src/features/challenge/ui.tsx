import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import {
  Compass,
  Eye,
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

/** A burst of sun rays and sparks for celebrations. Static under reduced motion. */
export function SunBurst({ className }: { className?: string }) {
  const sparks = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2
        const dist = 90 + (i % 3) * 30
        return {
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist,
          delay: (i % 6) * 0.04,
          big: i % 4 === 0,
        }
      }),
    [],
  )
  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-0 grid place-items-center overflow-hidden',
        className,
      )}
      aria-hidden
    >
      <motion.div
        className="size-[28rem] rounded-full opacity-40"
        style={{
          background:
            'repeating-conic-gradient(from 0deg, var(--color-sun-300) 0deg 6deg, transparent 6deg 24deg)',
          maskImage: 'radial-gradient(circle, black 20%, transparent 65%)',
          WebkitMaskImage: 'radial-gradient(circle, black 20%, transparent 65%)',
        }}
        initial={{ scale: 0.4, rotate: 0, opacity: 0 }}
        animate={{ scale: 1, rotate: 30, opacity: 0.4 }}
        transition={{ duration: 1, ease: 'easeOut' }}
      />
      {sparks.map((s, i) => (
        <motion.span
          key={i}
          className={cn('absolute rounded-full bg-sun-300', s.big ? 'size-2.5' : 'size-1.5')}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.5 }}
          animate={{ x: s.x, y: s.y, opacity: 0, scale: 1 }}
          transition={{ duration: 0.9, delay: 0.1 + s.delay, ease: 'easeOut' }}
        />
      ))}
    </div>
  )
}

/** Stars this phone's groups light together before a class goal is set (offline lantern). */
export const CLASS_GOAL_DEFAULT = 30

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
  target = CLASS_GOAL_DEFAULT,
}: {
  stars: number
  target?: number
}) {
  const { t } = useTranslation()
  const goal = useClassroom((s) => s.goal)
  const value = goal ? goal.progress : stars
  const max = goal ? goal.target : target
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
            {t('challenge.classGoal')}
          </p>
          <p className="font-bold">{goal ? goal.title : t('challenge.classGoalTitle')}</p>
          <p className="text-sm text-ink-muted">
            {goal
              ? `${goal.progress} / ${goal.target} · ${t(`teacherx.metric_${goal.metric}`)}`
              : t('challenge.classGoalProgress', {
                  stars: stars.toLocaleString(),
                  target: target.toLocaleString(),
                })}
          </p>
          {pct > 0 && (
            <p className="mt-1 text-xs font-semibold text-sun-700 dark:text-sun-300">
              {t(`challenge.lantern_${lanternMilestone(pct)}`)}
            </p>
          )}
          {!goal && (
            <p className="mt-1 text-[11px] text-ink-soft">{t('challenge.classGoalLocal')}</p>
          )}
        </div>
      </div>
    </Card>
  )
}
