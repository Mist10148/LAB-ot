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
    cls: 'bg-green-50 dark:bg-green-950/40 border-green-300',
    Icon: CheckCircle2,
    color: 'text-ok',
    key: 'player.correct',
  },
  not_yet: {
    cls: 'bg-amber-50 dark:bg-amber-950/40 border-amber-300',
    Icon: XCircle,
    color: 'text-warn',
    key: 'player.notYet',
  },
  unsafe: {
    cls: 'bg-red-50 dark:bg-red-950/40 border-red-400',
    Icon: AlertOctagon,
    color: 'text-danger',
    key: 'player.unsafe',
  },
  uncertain: {
    cls: 'bg-sky-50 dark:bg-sky-950/40 border-sky-300',
    Icon: CircleHelp,
    color: 'text-sky-700',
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
      className={cn('animate-rise space-y-2 rounded-2xl border-2 p-4', s.cls)}
    >
      <p className={cn('flex items-center gap-2 text-lg font-extrabold', s.color)}>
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
        <p key={i} className="flex gap-2 rounded-xl bg-surface/70 p-2 text-sm">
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
