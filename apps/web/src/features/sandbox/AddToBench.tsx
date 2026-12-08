/**
 * "Put these on the bench?" after a table scan (P8-185): the containers the scan confirmed,
 * each with a tick, and one button. They go on empty. What does not fit waits ("add the
 * rest later"), what the bench cannot hold is listed, and a forbidden item on the table
 * blocks it all (the safety card above says why). Nothing happens without the tap.
 */
import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { materialsFile, tr } from '@/content'
import type { Locale } from '@/content/types'
import {
  fitOnBench,
  scanToBench,
  type BenchContainer,
  type ScanOffer,
} from '@/features/bench/scanToBench'
import type { InventoryScan } from '@/features/finder/useInventoryScan'
import { shortName } from './bench'

const materialById = new Map(materialsFile.materials.map((m) => [m.id, m]))

export function AddToBench({
  scan,
  room,
  locale,
  onAdd,
}: {
  scan: Pick<InventoryScan, 'detector' | 'inventory'>
  /** How many containers the bench can take now. */
  room: number
  locale: Locale
  /** Puts them on the bench; returns how many went on. */
  onAdd: (items: ScanOffer[]) => number
}) {
  const { t } = useTranslation()
  const id = useId()
  const result = useMemo(
    () =>
      scanToBench(
        scan.detector.tally,
        scan.inventory,
        materialsFile.materials,
        materialsFile.forbidden,
      ),
    [scan.detector.tally, scan.inventory],
  )
  const [unticked, setUnticked] = useState<ReadonlySet<BenchContainer>>(new Set())
  // What this scan already put on the bench: a later, bigger scan offers only the rest.
  const [added, setAdded] = useState<ReadonlyMap<BenchContainer, number>>(new Map())
  const [last, setLast] = useState(0)
  const emptyScan = result.offer.length === 0
  useEffect(() => {
    // A cleared list (or a new scan that finds nothing yet) starts the count again.
    if (emptyScan) {
      setAdded(new Map())
      setLast(0)
    }
  }, [emptyScan])
  const left = result.offer
    .map((o) => ({ item: o.item, count: o.count - (added.get(o.item) ?? 0) }))
    .filter((o) => o.count > 0)

  if (result.hazards.length)
    return (
      <p role="status" className="text-sm font-semibold">
        {t('scanBench.blocked')}
      </p>
    )
  if (!result.offer.length && !result.notYet.length) return null

  const chosen = left.filter((o) => !unticked.has(o.item))
  const fit = fitOnBench(chosen, room)
  const total = fit.now.reduce((n, o) => n + o.count, 0)
  const later = fit.later.reduce((n, o) => n + o.count, 0)
  const name = (item: BenchContainer) => tr(shortName(item), locale)
  function put() {
    const n = onAdd(fit.now)
    const next = new Map(added)
    for (const o of fit.now) next.set(o.item, (next.get(o.item) ?? 0) + o.count)
    setAdded(next)
    setLast(n)
  }

  return (
    <section aria-labelledby={`${id}-h`} className="space-y-3 rounded-2xl border border-line p-3">
      <h3 id={`${id}-h`} className="font-bold">
        {t('scanBench.title')}
      </h3>
      {last > 0 && (
        <p role="status" className="text-sm font-semibold">
          {t('scanBench.added', { count: last })}
        </p>
      )}
      {left.length > 0 && (
        <>
          <ul className="space-y-1">
            {left.map((o) => (
              <li key={o.item}>
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={!unticked.has(o.item)}
                    onChange={(e) => {
                      const next = new Set(unticked)
                      if (e.target.checked) next.delete(o.item)
                      else next.add(o.item)
                      setUnticked(next)
                    }}
                  />
                  <span>{t('scanBench.line', { count: o.count, name: name(o.item) })}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="text-sm text-ink-soft">{t('scanBench.empty')}</p>
          {later > 0 && (
            <p className="text-sm text-ink-soft">{t('scanBench.later', { count: later })}</p>
          )}
          <Button disabled={total === 0} onClick={put}>
            {t('scanBench.add', { count: total })}
          </Button>
        </>
      )}
      {result.notYet.length > 0 && (
        <p className="text-sm text-ink-soft">
          {t('scanBench.notYet', {
            list: result.notYet
              .map((n) => tr(materialById.get(n.materialId)?.name, locale))
              .join(', '),
          })}
        </p>
      )}
    </section>
  )
}
