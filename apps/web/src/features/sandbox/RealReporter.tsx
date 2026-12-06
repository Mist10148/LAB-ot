import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { tr } from '@/content'
import type { Locale } from '@/content/types'
import { addSource, pourSandbox, type SandboxAction, type SandboxState } from './bench'
import { checkSandboxPour } from './hazardGate'
import { StopCard } from './StopCard'
import type { SandboxTable } from './table'

type Outcome = { kind: 'expect'; state: string } | { kind: 'unknown' } | { kind: 'first' }

/**
 * "What did you do?" for real materials (P8-69, docs/plans/sandbox-mode.md §3). The group
 * says what it poured into which cup with buttons; the same hazard check runs first (a
 * stop warning, since the app can't stop real hands), then the same rules engine on a
 * shadow bench. The app then says what the lesson data expects and asks what the group
 * saw. It never claims to have seen anything itself.
 */
export function RealReporter({
  state,
  table,
  liquids,
  locale,
  commit,
}: {
  state: SandboxState
  table: SandboxTable
  /** Liquids the group can report (from what is on its table). */
  liquids: readonly string[]
  locale: Locale
  commit: (next: SandboxState) => void
}) {
  const { t } = useTranslation()
  const ids = useId()
  const vesselIds = Object.keys(state.vessels)
  const [liquid, setLiquid] = useState('')
  const [vessel, setVessel] = useState(vesselIds[0] ?? '')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [dismissed, setDismissed] = useState('')
  const nameOf = (l: string) => tr(table.liquids.get(l)?.name, locale)
  const chosen = liquids.includes(liquid) ? liquid : ''
  const target = state.vessels[vessel] ? vessel : (vesselIds[0] ?? '')
  // Planning a pour already shows the stop warning, before anything is recorded.
  const check =
    chosen && target ? checkSandboxPour(state.contents[target]?.contents ?? {}, chosen) : null
  const stop = check && !check.ok ? check : null
  const warning = stop?.reason === 'never_mix' ? stop.warning : null
  const warningKey = stop ? `${chosen}>${target}` : ''

  function record() {
    if (!chosen || !target || stop) return
    const withSource = state.sources.includes(chosen) ? state : (addSource(state, chosen) ?? state)
    const r = pourSandbox(withSource, table, chosen, target)
    if (!r.ok) return
    const last = r.state.log.at(-1)!
    const report: SandboxAction = { ...last, kind: 'report' }
    commit({ ...r.state, log: [...r.state.log.slice(0, -1), report] })
    setOutcome(
      r.event.reaction && !r.nothing
        ? { kind: 'expect', state: r.event.state ?? '' }
        : r.nothing
          ? { kind: 'unknown' }
          : { kind: 'first' },
    )
  }

  function saw(answer: 'same' | 'different' | 'nothing') {
    const log = [...state.log]
    const i = log.length - 1
    if (i >= 0 && log[i].kind === 'report') log[i] = { ...log[i], saw: answer }
    commit({ ...state, log })
    setOutcome(null)
  }

  return (
    <section aria-labelledby={`${ids}-h`} className="space-y-3">
      <h2 id={`${ids}-h`} className="text-lg font-bold">
        {t('sandbox.realDid')}
      </h2>
      {!liquids.length ? (
        <p className="text-sm text-ink-muted">{t('sandbox.realNeedItems')}</p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-sm font-semibold">
            {t('sandbox.realPoured')}
            <select
              value={chosen}
              onChange={(e) => {
                setLiquid(e.target.value)
                setOutcome(null)
              }}
              className="min-h-11 rounded-xl border border-line bg-surface px-3"
            >
              <option value="">{t('sandbox.realPick')}</option>
              {liquids.map((l) => (
                <option key={l} value={l}>
                  {nameOf(l)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            {t('sandbox.realInto')}
            <select
              value={target}
              onChange={(e) => {
                setVessel(e.target.value)
                setOutcome(null)
              }}
              className="min-h-11 rounded-xl border border-line bg-surface px-3"
            >
              {vesselIds.map((v) => (
                <option key={v} value={v}>
                  {tr(state.vessels[v].label, locale)}
                </option>
              ))}
            </select>
          </label>
          <Button onClick={record} disabled={!chosen || !target || !!stop}>
            {t('sandbox.realRecord')}
          </Button>
        </div>
      )}
      {stop && dismissed !== warningKey && (
        <StopCard
          warning={warning}
          keepAlone={stop.reason === 'keep_alone'}
          blocked={false}
          locale={locale}
          onDismiss={() => setDismissed(warningKey)}
        />
      )}
      <div aria-live="polite" className="space-y-2">
        {outcome && (
          <>
            <p className="text-sm font-semibold">
              {outcome.kind === 'expect'
                ? t('sandbox.realExpect', { state: nameOf(outcome.state) })
                : outcome.kind === 'unknown'
                  ? t('sandbox.realUnknown')
                  : t('sandbox.realFirst')}
            </p>
            {outcome.kind !== 'first' && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => saw('same')}>
                  {t(outcome.kind === 'expect' ? 'sandbox.realSame' : 'sandbox.realChanged')}
                </Button>
                {outcome.kind === 'expect' && (
                  <Button size="sm" variant="outline" onClick={() => saw('different')}>
                    {t('sandbox.realDifferent')}
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => saw('nothing')}>
                  {t('sandbox.realNothing')}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
      <p className="text-xs text-ink-muted">{t('sandbox.realHonest')}</p>
    </section>
  )
}
