import { useEffect } from 'react'
import type { Locale } from '@/content/types'
import { SafetyCheckCard } from '@/features/finder/SafetyCheckCard'
import { InventoryCard, ScanControls } from '@/features/finder/ScanPanel'
import type { ScanContext } from '@/features/detection/scanContext'
import { useInventoryScan } from '@/features/finder/useInventoryScan'

const SANDBOX: ScanContext = { mode: 'sandbox' }

/**
 * Scanning the table in the Real-lab and Mixed sandboxes (P8-69, P8-70): the Finder's own
 * scan flow, list corrections and safety card. `onHave` gets the material ids on the
 * table whenever the list changes. Frames stay on the device.
 */
export function TableScan({
  locale,
  title,
  onHave,
}: {
  locale: Locale
  title: string
  onHave: (ids: ReadonlySet<string>) => void
}) {
  const scan = useInventoryScan(SANDBOX)
  useEffect(() => onHave(scan.have), [scan.have, onHave])
  return (
    <div className="space-y-4">
      <ScanControls scan={scan} source="sandbox" />
      <InventoryCard scan={scan} locale={locale} title={title} source="sandbox" />
      <SafetyCheckCard inventoryIds={[...scan.have, ...scan.hazards]} />
    </div>
  )
}
