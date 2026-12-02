import { useTranslation } from 'react-i18next'
import { CalendarDays, Sun } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { LEVELS, type ChallengeProgress } from './progress'

/** The group's private level, points and science days. Never compared with other groups. */
export function LevelCard({ p, className }: { p: ChallengeProgress; className?: string }) {
  const { t } = useTranslation()
  const nextLevel = LEVELS.find((l) => l.min === p.level.next)
  return (
    <section
      className={cn(
        'bg-sinag relative overflow-hidden rounded-3xl p-5 text-white shadow-lift',
        className,
      )}
    >
      <Sun className="absolute -right-6 -top-6 size-32 text-white/10" aria-hidden />
      <p className="text-xs font-bold uppercase tracking-wider text-sun-200">
        {t('challenge.yourProgress')}
      </p>
      <div className="mt-1 flex items-end justify-between gap-3">
        <div>
          <p className="text-3xl font-extrabold tracking-tight">
            {t(`challenge.level_${p.level.id}`)}
          </p>
          <p className="text-sm text-white/80">
            {t('challenge.pointsShort', { n: p.points.toLocaleString() })}
          </p>
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
          <CalendarDays className="size-4" aria-hidden />
          <span aria-label={t('challenge.days')}>{p.days.thisWeek}/7</span>
        </div>
      </div>
      <div className="mt-4 space-y-1">
        <Progress
          value={p.level.pct}
          tone="sun"
          label={t('challenge.level')}
          className="bg-white/20"
        />
        <p className="text-xs text-white/80">
          {nextLevel
            ? t('challenge.toLevel', {
                n: nextLevel.min - p.points,
                level: t(`challenge.level_${nextLevel.id}`),
              })
            : t('challenge.maxed')}
        </p>
      </div>
    </section>
  )
}
