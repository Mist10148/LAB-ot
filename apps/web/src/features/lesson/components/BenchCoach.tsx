import { useEffect, useRef } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { BenchProblem } from '../benchCoach'
import { needsRestart } from '../benchCoach'

/** One plain sentence per thing that is wrong, keyed so a new one can be told from a kept one. */
export function coachMessages(
  t: TFunction,
  problems: readonly BenchProblem[],
  spilled: boolean,
  cupName: (vesselId: string) => string,
  liquidName: (liquidId: string) => string,
): { key: string; text: string }[] {
  const list = problems.map((p) =>
    p.kind === 'tipped'
      ? { key: `tip-${p.vessel}`, text: t('player.coachTipped', { cup: cupName(p.vessel) }) }
      : {
          key: `much-${p.vessel}-${p.liquid}`,
          text: t('player.coachTooMuch', {
            cup: cupName(p.vessel),
            liquid: liquidName(p.liquid),
            ml: Math.round(p.ml),
            max: Math.round(p.max),
          }),
        },
  )
  if (spilled) list.unshift({ key: 'spill', text: t('player.coachSpilled') })
  return list
}

/**
 * Says, in one plain sentence each, what went wrong on the bench and gives the way to fix
 * it (P8-245, P8-247): stand a tipped cup up, wipe a spill, or start the step again when
 * something cannot be undone. A polite live region, present even when empty so a screen
 * reader announces what appears. It never gives away an answer.
 */
export function BenchCoach({
  problems,
  spilled,
  cupName,
  liquidName,
  onStandUp,
  onWipe,
  onRestart,
  onWrong,
}: {
  problems: readonly BenchProblem[]
  spilled: boolean
  cupName: (vesselId: string) => string
  liquidName: (liquidId: string) => string
  onStandUp: (vesselId: string) => void
  onWipe: () => void
  onRestart: () => void
  /** A new problem just appeared (for the shake and the error sound). */
  onWrong?: () => void
}) {
  const { t } = useTranslation()
  const restart = needsRestart(problems)
  // Something new went wrong (never on first show, never when a problem clears).
  const count = problems.length + (spilled ? 1 : 0)
  const seen = useRef(count)
  useEffect(() => {
    if (count > seen.current) onWrong?.()
    seen.current = count
  }, [count, onWrong])
  return (
    <div role="status" aria-live="polite" data-testid="bench-coach" className="space-y-2">
      {spilled && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-amber-600 bg-amber-50 p-2 text-sm text-slate-900">
          <p className="flex-1">{t('player.coachSpilled')}</p>
          <Button size="sm" variant="secondary" onClick={onWipe} data-testid="coach-wipe">
            {t('player.coachWipe')}
          </Button>
        </div>
      )}
      {problems.map((p) =>
        p.kind === 'tipped' ? (
          <div
            key={`tip-${p.vessel}`}
            className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-amber-600 bg-amber-50 p-2 text-sm text-slate-900"
          >
            <p className="flex-1">{t('player.coachTipped', { cup: cupName(p.vessel) })}</p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onStandUp(p.vessel)}
              data-testid={`coach-standup-${p.vessel}`}
            >
              {t('player.coachStandUp')}
            </Button>
          </div>
        ) : (
          <p
            key={`much-${p.vessel}-${p.liquid}`}
            className="rounded-xl border-2 border-amber-600 bg-amber-50 p-2 text-sm text-slate-900"
          >
            {t('player.coachTooMuch', {
              cup: cupName(p.vessel),
              liquid: liquidName(p.liquid),
              ml: Math.round(p.ml),
              max: Math.round(p.max),
            })}
          </p>
        ),
      )}
      {restart && (
        <Button size="sm" variant="secondary" onClick={onRestart} data-testid="coach-restart">
          {t('player.coachRestart')}
        </Button>
      )}
    </div>
  )
}
