import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Info, Plus, Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { buttonClasses } from '@/components/ui/button'
import { tr } from '@/content'
import type { Locale } from '@/content/types'
import { cn } from '@/lib/utils'
import { searchShelf, type ShelfEntry, type ShelfGroup } from './shelf'
import { MaterialIcon } from '@/components/MaterialIcon'

const GROUPS: ShelfGroup[] = ['containers', 'liquids', 'materials', 'household']

/** The id a card is built for (materials and household chemicals; containers have none). */
export const cardIdOf = (e: ShelfEntry): string | undefined =>
  e.kind === 'look' ? e.materialId : e.kind === 'liquid' ? (e.hazardId ?? e.materialId) : undefined

/**
 * The searchable shelf (P8-66): every entry is a 44 px button to put it on the bench and,
 * for materials, a "What is this?" button for its card. Fully keyboard and screen-reader
 * usable; nothing needs a drag.
 */
export function SandboxShelf({
  entries,
  locale,
  onPut,
  onWhat,
  blockedReason,
  onBench,
  have,
}: {
  entries: readonly ShelfEntry[]
  locale: Locale
  onPut: (e: ShelfEntry) => void
  onWhat: (id: string) => void
  /** Why an entry can't go on the bench now (needs an adult), or null. */
  blockedReason: (e: ShelfEntry) => string | null
  onBench: (e: ShelfEntry) => boolean
  /** Mixed sandbox: material ids the group has for real. */
  have?: ReadonlySet<string>
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const searchId = useId()
  const shown = useMemo(() => searchShelf(entries, query), [entries, query])

  return (
    <section aria-labelledby={`${searchId}-h`} className="space-y-3">
      <h2 id={`${searchId}-h`} className="text-lg font-bold">
        {t('sandbox.shelf')}
      </h2>
      <label htmlFor={searchId} className="sr-only">
        {t('sandbox.search')}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
          aria-hidden
        />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('sandbox.searchHint')}
          className="min-h-11 w-full rounded-xl border border-line bg-surface py-2 pr-3 pl-9 text-sm"
        />
      </div>
      {!shown.length && (
        <p className="text-sm text-ink-muted" role="status">
          {t('sandbox.noMatch', { q: query })}
        </p>
      )}
      {GROUPS.map((g) => {
        const list = shown.filter((e) => e.group === g)
        if (!list.length) return null
        return (
          // Look-only materials are folded until opened or searched: the bench stays near
          // the top on a phone.
          <details
            key={`${g}-${query ? 'q' : ''}`}
            open={g !== 'materials' || !!query.trim()}
            className="space-y-1"
          >
            <summary
              className={cn(
                'flex min-h-11 cursor-pointer items-center text-xs font-bold tracking-wider uppercase',
                g === 'household' ? 'text-danger' : 'text-ink-muted',
              )}
            >
              <h3>{t(`sandbox.group_${g}`)}</h3>
            </summary>
            <ul className="space-y-1">
              {list.map((e) => {
                const name = tr(e.name, locale)
                const blocked = blockedReason(e)
                const placed = onBench(e)
                const cardId = cardIdOf(e)
                const mine = !!cardId && !!have?.has(cardId)
                return (
                  <li
                    key={e.key}
                    className="flex items-center gap-2 rounded-xl border border-line bg-surface px-2 py-1"
                  >
                    <MaterialIcon
                      id={'materialId' in e ? e.materialId : undefined}
                      fallback={e.icon}
                      hazard={'hazardId' in e && !!e.hazardId}
                      className="size-7"
                    />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-semibold">{name}</span>{' '}
                      {blocked && <Badge tone="warn">{t('sandbox.needsAdult')}</Badge>}
                      {mine && <Badge tone="ok">{t('sandbox.youHaveThis')}</Badge>}
                      {placed && <Badge tone="brand">{t('sandbox.onBench')}</Badge>}
                    </span>
                    {e.kind !== 'look' && (
                      <button
                        type="button"
                        onClick={() => onPut(e)}
                        disabled={!!blocked || (e.kind === 'liquid' && placed)}
                        title={blocked ?? undefined}
                        aria-label={t('sandbox.put', { name })}
                        className={buttonClasses(
                          { variant: 'primary', size: 'sm' },
                          'size-11 shrink-0 rounded-full px-0',
                        )}
                      >
                        <Plus className="size-5" aria-hidden />
                      </button>
                    )}
                    {cardId && (
                      <button
                        type="button"
                        onClick={() => onWhat(cardId)}
                        aria-label={t('sandbox.what', { name })}
                        className={buttonClasses(
                          { variant: 'outline', size: 'sm' },
                          'size-11 shrink-0 rounded-full px-0',
                        )}
                      >
                        <Info className="size-5" aria-hidden />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </details>
        )
      })}
    </section>
  )
}
