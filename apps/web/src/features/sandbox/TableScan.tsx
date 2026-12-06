import { useEffect } from 'react'
import type { Locale } from '@/content/types'
import { SafetyCheckCard } from '@/features/finder/SafetyCheckCard'
import { InventoryCard, ScanControls } from '@/features/finder/ScanPanel'
import { useInventoryScan } from '@/features/finder/useInventoryScan'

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
  const scan = useInventoryScan()
  useEffect(() => onHave(scan.have), [scan.have, onHave])
  return (
    <div className="space-y-4">
      <ScanControls scan={scan} />
      <InventoryCard scan={scan} locale={locale} title={title} />
      <SafetyCheckCard inventoryIds={[...scan.have]} />
    </div>
  )
}
