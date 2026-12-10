import { useTranslation } from 'react-i18next'
import {
  Check,
  Compass,
  Dices,
  Eye,
  FlaskConical,
  Hand,
  MessageCircle,
  ScanSearch,
  ShieldCheck,
  Sparkle,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { MAX_ACCEPTED, QUEST_BONUS } from './quests'
import { groupKey, toggleQuest } from './questStore'
import { useChallenge, useCurrentGroup } from './useChallenge'

/** One drawn mark per quest (the emoji in quests.ts stays as data only). */
const QUEST_ICON: Record<string, LucideIcon> = {
  predict: Sparkle,
  'self-fix': Wrench,
  safety: ShieldCheck,
  observe: Eye,
  explain: MessageCircle,
  'bug-hunt': ScanSearch,
  'new-lesson': FlaskConical,
  'mini-game': Dices,
  'own-hands': Hand,
}

/**
 * This week's quests. The group chooses up to two (autonomy); each tracks a science
 * habit, never speed, and a finished quest adds a small bonus.
 */
export function QuestsCard({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  const { quests, week } = useChallenge()
  const group = useCurrentGroup()
  const accepted = quests.filter((q) => q.accepted).length
  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-bold">
            <Compass className="size-5 text-sun-600" aria-hidden /> {t('quests.title')}
          </h2>
          {!compact && (
            <p className="text-xs text-ink-soft">
              {t('quests.subtitle', { n: MAX_ACCEPTED, bonus: QUEST_BONUS })}
            </p>
          )}
        </div>
        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-bold tabular-nums">
          {accepted}/{MAX_ACCEPTED}
        </span>
      </div>
      <ul className="space-y-2">
        {quests.map((q) => {
          const full = !q.accepted && accepted >= MAX_ACCEPTED
          return (
            <li
              key={q.id}
              className={cn(
                'rounded-2xl border p-3 transition',
                q.accepted
                  ? 'border-sun-300 bg-sun-50/70 dark:border-sun-700 dark:bg-sun-950/30'
                  : 'border-line',
              )}
            >
              <div className="flex items-start gap-3">
                {(() => {
                  const Icon = QUEST_ICON[q.id] ?? Sparkle
                  return (
                    <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-tint-sky text-blue-ink dark:text-brand-100">
                      <Icon className="size-5" strokeWidth={2.2} aria-hidden />
                    </span>
                  )
                })()}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">
                    {t(`quests.${q.id}`, { n: q.target })}
                  </p>
                  {!compact && <p className="text-xs text-ink-muted">{t(`quests.${q.id}_desc`)}</p>}
                </div>
                {q.done && q.accepted ? (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-ok/15 px-2 py-1 text-xs font-bold text-ok">
                    <Check className="size-3.5" aria-hidden /> +{QUEST_BONUS}
                  </span>
                ) : (
                  <button
                    onClick={() => toggleQuest(groupKey(group?.name), week, q.id)}
                    disabled={full}
                    aria-pressed={q.accepted}
                    className={cn(
                      'min-h-12 shrink-0 rounded-full border-2 px-4 text-sm font-bold transition disabled:opacity-40',
                      q.accepted
                        ? 'border-sun-500 bg-sun-500 text-sun-950'
                        : 'border-line bg-surface hover:border-sun-400',
                    )}
                  >
                    {q.accepted ? t('quests.accepted') : t('quests.accept')}
                  </button>
                )}
              </div>
              {(q.accepted || q.progress > 0) && (
                <div className="mt-2 flex items-center gap-2">
                  <Progress
                    value={(q.progress / q.target) * 100}
                    tone="sun"
                    label={t(`quests.${q.id}`, { n: q.target })}
                  />
                  <span className="text-xs font-bold tabular-nums text-ink-soft">
                    {q.progress}/{q.target}
                  </span>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
