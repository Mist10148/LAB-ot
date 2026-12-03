import { useTranslation } from 'react-i18next'
import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { hazardsFile, tr } from '@/content'
import { checkCombos, comboItemName } from '@/features/rules/hazards'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { useFinderStore } from './store'

/**
 * Safety-First Improvisation in the Finder: the group marks cleaning products that are
 * near the table, and the card says what to move away and which pairs (with the
 * materials they have) must never be mixed. Data: lessons/hazards.json.
 */
export function SafetyCheckCard({ inventoryIds }: { inventoryIds: readonly string[] }) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const nearby = useFinderStore((s) => s.nearby)
  const toggleNearby = useFinderStore((s) => s.toggleNearby)
  const result = checkCombos([...inventoryIds, ...nearby])
  const name = (id: string) => tr(comboItemName(id), locale)

  return (
    <Card className="space-y-3">
      <h2 className="flex items-center gap-2 font-bold">
        <ShieldAlert className="size-5 text-danger" aria-hidden /> {t('finder.safetyTitle')}
      </h2>
      <p className="text-sm text-ink-muted">{t('finder.safetyBody')}</p>
      <div className="flex flex-wrap gap-2">
        {hazardsFile.hazards.map((h) => {
          const on = nearby.includes(h.id)
          return (
            <button
              key={h.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggleNearby(h.id)}
              className={cn(
                'min-h-11 rounded-xl border-2 px-3 text-left text-sm font-semibold transition',
                on
                  ? 'border-red-600 bg-red-50 text-red-900 dark:bg-red-950/50 dark:text-red-100'
                  : 'border-line bg-surface hover:border-red-300',
              )}
            >
              <span aria-hidden>{h.icon}</span> {tr(h.name, locale)}
            </button>
          )
        })}
      </div>

      {result.hazards.length > 0 ? (
        <div
          role="alert"
          className="space-y-2 rounded-2xl border-2 border-red-600 bg-red-50 p-3 text-sm text-red-950 dark:bg-red-950/40 dark:text-red-50"
        >
          <p className="font-extrabold">{t('finder.safetyAlertTitle')}</p>
          <ul className="list-disc space-y-1 pl-5">
            {result.hazards.map((h) => (
              <li key={h.id}>
                <strong>{tr(h.name, locale)}</strong>: {tr(h.why, locale)}{' '}
                {t('finder.safetyMoveAway')}
              </li>
            ))}
          </ul>
          {result.pairs.length > 0 && (
            <ul className="space-y-1 border-t border-red-300 pt-2 dark:border-red-800">
              {result.pairs.map(({ pair, a, b }) => (
                <li key={pair.id}>
                  <strong>
                    {t('finder.safetyNeverMix', {
                      a: name(a),
                      b: name(b),
                      gas: tr(pair.produces, locale),
                    })}
                  </strong>{' '}
                  {tr(pair.why, locale)}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="flex items-center gap-2 text-sm font-semibold text-green-800 dark:text-green-300">
          <ShieldCheck className="size-4" aria-hidden /> {t('finder.safetyClear')}
        </p>
      )}

      <details className="text-sm">
        <summary className="cursor-pointer py-1 font-bold text-accent-ink">
          {t('finder.safetyNeverList')}
        </summary>
        <ul className="list-disc space-y-1 pl-5 pt-1 text-ink-muted">
          {hazardsFile.neverInLibrary.map((x) => (
            <li key={x.en}>{tr(x, locale)}</li>
          ))}
        </ul>
      </details>
    </Card>
  )
}
