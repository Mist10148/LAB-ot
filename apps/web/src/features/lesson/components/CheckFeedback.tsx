import { AlertOctagon, CheckCircle2, CircleHelp, Lightbulb, XCircle } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { tr } from '@/content'
import type { Step } from '@/content/types'
import type { StepResult } from '@/features/rules/engine'
import { useSettings } from '@/lib/settings'
import { playSfx } from '@/lib/sfx'
import { cn } from '@/lib/utils'

const STYLE = {
  correct: {
    cls: 'bg-tint-mint text-ink',
    Icon: CheckCircle2,
    color: 'text-ok',
    key: 'player.correct',
  },
  not_yet: {
    cls: 'bg-sun-100 text-ink dark:bg-sun-950/50',
    Icon: XCircle,
    color: 'text-warn',
    key: 'player.notYet',
  },
  unsafe: {
    cls: 'border-[#1b1b2f] bg-[#1b1b2f] text-white dark:border-sun-300',
    Icon: AlertOctagon,
    color: 'text-sun-300',
    key: 'player.unsafe',
  },
  uncertain: {
    cls: 'bg-tint-sky text-ink',
    Icon: CircleHelp,
    color: 'text-accent-ink',
    key: 'player.uncertain',
  },
} as const

/** Result of "Check my step" with the offline hint ladder (FR-21, FR-53, FR-55). */
export function CheckFeedback({
  step,
  result,
  hintIndex,
  onHint,
}: {
  step: Step
  result: StepResult
  /** Number of hints already shown for the current issue. */
  hintIndex: number
  onHint: () => void
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const s = STYLE[result.status]
  // A chime for a step done; a soft buzz for "not yet" or a safety stop.
  const sounded = useRef<StepResult | null>(null)
  useEffect(() => {
    if (sounded.current === result) return
    sounded.current = result
    if (result.status === 'correct') playSfx('success')
    else if (result.status !== 'uncertain') playSfx('error')
  }, [result])
  const issue = result.firstIssue
  const hints = issue ? step.offlineHints?.[issue.id] : undefined
  const list = hints ? (hints[locale] ?? hints.en) : []
  const shown = list.slice(0, hintIndex)

  return (
    <div
      role="status"
      aria-live="assertive"
      className={cn(
        'animate-rise space-y-2 overflow-hidden rounded-2xl border-[1.5px] border-ink/15 p-4',
        s.cls,
      )}
    >
      {result.status === 'unsafe' && (
        <div aria-hidden className="hazard-stripes -mx-4 -mt-4 mb-3 h-3" />
      )}
      <p className={cn('flex items-center gap-2 font-display text-lg font-extrabold', s.color)}>
        <s.Icon className="size-7" aria-hidden /> {t(s.key)}
      </p>
      {result.status === 'uncertain' && (
        <p>
          {issue?.type === 'absent' ? t('player.confirmAbsentBody') : t('player.uncertainBody')}
        </p>
      )}
      {issue && result.status !== 'correct' && result.status !== 'uncertain' && (
        <p className="text-base font-semibold">{tr(issue.fail, locale)}</p>
      )}
      {shown.map((h, i) => (
        <p key={i} className="flex gap-2 rounded-xl bg-surface p-2 text-sm text-ink">
          <Lightbulb className="size-4 shrink-0 text-sun-400" aria-hidden /> {h}
        </p>
      ))}
      {result.status === 'not_yet' && hintIndex < list.length && (
        <Button size="sm" variant="secondary" onClick={onHint}>
          <Lightbulb className="size-4" /> {t('player.hint')}
        </Button>
      )}
    </div>
  )
}
