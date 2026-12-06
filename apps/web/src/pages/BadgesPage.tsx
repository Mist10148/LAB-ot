import { useTranslation } from 'react-i18next'
import { CalendarDays, Palette } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { lessons, tr } from '@/content'
import type { ColorBand } from '@/content/types'
import { LevelCard } from '@/features/challenge/LevelCard'
import { skillsShown } from '@/features/challenge/progress'
import { flags } from '@/lib/flags'
import { useChallenge } from '@/features/challenge/useChallenge'
import { ClassGoal, SkillCard } from '@/features/challenge/ui'
import { ExtrasLinks } from '@/features/challenge/ExtrasLinks'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

const BANDS: ColorBand[] = lessons.flatMap((l) => l.colorTable ?? [])
const DAYS = 7

/** Badges (P7-11): skill medals with tiers, the colour journal and science days. */
export function BadgesPage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const p = useChallenge()
  const seen = new Set(p.colors)
  const journal = BANDS.filter((b, i) => BANDS.findIndex((x) => x.label === b.label) === i)

  return (
    <div className="space-y-6">
      <PageHeader title={t('challenge.badgesTitle')} subtitle={t('challenge.badgesSubtitle')} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <ul className="grid gap-3 sm:grid-cols-2">
            {skillsShown(flags.sandbox).map((s) => (
              <li key={s}>
                <SkillCard skill={s} p={p.skills[s]} />
              </li>
            ))}
          </ul>

          <Card className="space-y-3">
            <h2 className="flex items-center gap-2 font-bold">
              <Palette className="size-5 text-accent-ink" aria-hidden /> {t('challenge.colors')}
            </h2>
            <p className="text-sm text-ink-muted">
              {seen.size ? t('challenge.colorsHint') : t('challenge.colorsEmpty')}
            </p>
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {journal.map((b) => {
                const got = seen.has(b.label)
                return (
                  <li key={b.label} className="flex flex-col items-center gap-1.5 text-center">
                    <span
                      className={cn(
                        'size-12 rounded-full ring-4 ring-surface',
                        got ? 'shadow-soft' : 'border-2 border-dashed border-line',
                      )}
                      style={got ? { background: `rgb(${b.rgb.join(' ')})` } : undefined}
                      aria-hidden
                    />
                    <span
                      className={cn(
                        'text-[11px] font-semibold leading-tight',
                        !got && 'text-ink-soft',
                      )}
                    >
                      {got ? tr(b.name, locale) : '?'}
                    </span>
                  </li>
                )
              })}
            </ul>
          </Card>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <LevelCard p={p} />
          <Card className="space-y-3">
            <h2 className="flex items-center gap-2 font-bold">
              <CalendarDays className="size-5 text-accent-ink" aria-hidden /> {t('challenge.days')}
            </h2>
            <div className="flex gap-1.5" role="img" aria-label={`${p.days.thisWeek} / ${DAYS}`}>
              {Array.from({ length: DAYS }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    'h-3 flex-1 rounded-full',
                    i < p.days.thisWeek ? 'bg-sun-400' : 'bg-surface-2',
                  )}
                />
              ))}
            </div>
            <p className="text-xs text-ink-soft">
              {t('challenge.daysTotal', { count: p.days.total })}
            </p>
          </Card>
          <ClassGoal stars={p.stars} weekStars={p.weekStars} />
          <ExtrasLinks />
        </aside>
      </div>
    </div>
  )
}
