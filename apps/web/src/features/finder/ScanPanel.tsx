import { useTranslation } from 'react-i18next'
import { ScanLine, Square, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { materialById, tr } from '@/content'
import type { Locale } from '@/content/types'
import { CameraView } from '@/features/camera/CameraView'
import { MaterialPicker } from './MaterialPicker'
import { useFinderStore } from './store'
import type { InventoryScan } from './useInventoryScan'

/** The camera with its scan button and detector status (Finder and sandbox, P8-69). */
export function ScanControls({ scan }: { scan: InventoryScan }) {
  const { t } = useTranslation()
  const { camera, detector } = scan
  return (
    <>
      <CameraView
        videoRef={camera.videoRef}
        status={camera.status}
        onStart={scan.startScan}
        detections={detector.detections}
        confirmedLabels={scan.confirmedLabels}
        frameSize={detector.frameSize}
      />
      <div className="flex items-center gap-2">
        {scan.scanning ? (
          <Button variant="outline" onClick={scan.stopScan} block>
            <Square className="size-4" /> {t('finder.stopScan')}
          </Button>
        ) : (
          <Button onClick={scan.startScan} block>
            <ScanLine className="size-5" /> {t('finder.scan')}
          </Button>
        )}
      </div>
      {scan.scanning && (
        <p className="text-xs text-ink-soft" aria-live="polite">
          {detector.status === 'loading' && t('finder.detectorLoading')}
          {detector.status === 'ready' && `${detector.backend?.toUpperCase()} · ${detector.ms} ms`}
          {detector.status === 'error' && t('finder.detectorError', { error: detector.error })}
        </p>
      )}
    </>
  )
}

/**
 * What is on the table: recognised (camera) or added by hand, each with a remove button
 * ("that's not right"), plus the hand checklist (P8-69).
 */
export function InventoryCard({
  scan,
  locale,
  title,
}: {
  scan: InventoryScan
  locale: Locale
  title?: string
}) {
  const { t } = useTranslation()
  const { remove, add, toggle } = useFinderStore()
  const { inventory, have } = scan
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">{title ?? t('finder.inventory')}</h2>
        {inventory.size > 0 && (
          <button className="text-xs font-semibold text-ink-soft underline" onClick={scan.clearAll}>
            {t('teacher.clear')}
          </button>
        )}
      </div>
      {inventory.size === 0 ? (
        <p className="text-sm text-ink-soft">{t('finder.inventoryEmpty')}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {[...inventory.values()].map((item) => {
            const m = materialById.get(item.materialId)
            return (
              <Badge
                key={item.materialId}
                tone={item.source === 'detected' ? 'info' : 'brand'}
                className="py-1 text-sm"
              >
                {m?.icon} {tr(m?.name, locale)}
                {item.count > 1 && ` ×${item.count}`}
                <span className="text-[10px] font-normal opacity-70">
                  {t(item.source === 'detected' ? 'finder.detected' : 'finder.manual')}
                </span>
                <button
                  aria-label={t('finder.remove')}
                  onClick={() => remove(item.materialId)}
                  // A 44 px touch target that doesn't make the chip taller.
                  className="-my-3 -mr-2 ml-0 rounded-full p-[15px]"
                >
                  <X className="size-3.5" />
                </button>
              </Badge>
            )
          })}
        </div>
      )}
      <details>
        <summary className="cursor-pointer py-2 text-sm font-bold text-accent-ink">
          {t('finder.addItems')}
        </summary>
        <div className="pt-2">
          <MaterialPicker have={have} onToggle={(id, on) => (on ? add(id) : toggle(id, false))} />
        </div>
      </details>
    </Card>
  )
}
