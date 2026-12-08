import { useEffect } from 'react'
import type { Locale } from '@/content/types'
import { SafetyCheckCard } from '@/features/finder/SafetyCheckCard'
import { InventoryCard, ScanControls } from '@/features/finder/ScanPanel'
import type { ScanContext } from '@/features/detection/scanContext'
import { useInventoryScan } from '@/features/finder/useInventoryScan'
import type { ScanOffer } from '@/features/bench/scanToBench'
import { AddToBench } from './AddToBench'

const SANDBOX: ScanContext = { mode: 'sandbox' }

/**
 * Scanning the table in the Real-lab and Mixed sandboxes (P8-69, P8-70): the Finder's own
 * scan flow, list corrections and safety card. `onHave` gets the material ids on the
 * table whenever the list changes. With `bench`, the scanned containers can be put on the
 * bench (P8-185). Frames stay on the device.
 */
export function TableScan({
  locale,
  title,
  onHave,
  bench,
}: {
  locale: Locale
  title: string
  onHave: (ids: ReadonlySet<string>) => void
  bench?: { room: number; onAdd: (items: ScanOffer[]) => number }
}) {
  const scan = useInventoryScan(SANDBOX)
  useEffect(() => onHave(scan.have), [scan.have, onHave])
  return (
    <div className="space-y-4">
      <ScanControls scan={scan} source="sandbox" />
      <InventoryCard scan={scan} locale={locale} title={title} source="sandbox" />
      <SafetyCheckCard inventoryIds={[...scan.have, ...scan.hazards]} />
      {bench && <AddToBench scan={scan} room={bench.room} locale={locale} onAdd={bench.onAdd} />}
    </div>
  )
}
