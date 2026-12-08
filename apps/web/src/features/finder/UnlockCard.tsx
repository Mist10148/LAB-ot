import { useTranslation } from 'react-i18next'
import { KeyRound, Plus } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { catalogById, materialById, tr } from '@/content'
import { useSettings } from '@/lib/settings'
import type { Unlock } from './score'
import { MaterialIcon } from '@/components/MaterialIcon'

/**
 * "Get one more thing": the single items that would unlock the most experiments, with
 * their rough price, so a teacher or group knows what to bring next time.
 */
export function UnlockCard({
  unlocks,
  onAdd,
}: {
  unlocks: readonly Unlock[]
  onAdd: (materialId: string) => void
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  if (!unlocks.length) return null
  return (
    <Card className="space-y-3">
      <h2 className="flex items-center gap-2 font-bold">
        <KeyRound className="size-5 text-accent-ink" aria-hidden /> {t('finder.unlockTitle')}
      </h2>
      <ul className="space-y-2">
        {unlocks.map((u) => {
          const m = materialById.get(u.materialId)
          const titles = u.ready.map((id) => tr(catalogById.get(id)?.title, locale))
          return (
            <li key={u.materialId} className="flex items-start gap-3 rounded-2xl bg-surface-2 p-3">
              <MaterialIcon
                id={m?.id}
                fallback={m?.icon}
                className="size-9 text-2xl leading-none"
              />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-bold">
                  {tr(m?.name, locale)}
                  {u.costPHP !== undefined && (
                    <span className="ml-1 font-normal text-ink-soft">≈ ₱{u.costPHP}</span>
                  )}
                </p>
                <p className="text-ink-muted">
                  {u.ready.length
                    ? t('finder.unlockReady', { count: u.ready.length, list: titles.join(', ') })
                    : t('finder.unlockCloser', { count: u.closer.length })}
                </p>
              </div>
              <button
                onClick={() => onAdd(u.materialId)}
                className="flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-bold hover:border-sun-400"
                aria-label={t('finder.unlockHave', { item: tr(m?.name, locale) })}
              >
                <Plus className="size-3.5" aria-hidden /> {t('finder.weHaveIt')}
              </button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
