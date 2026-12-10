import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Minus, Plus, ScanLine, Square, Timer, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { materialById, tr } from '@/content'
import type { Locale } from '@/content/types'
import { CameraView } from '@/features/camera/CameraView'
import { AskChips } from '@/features/detection/AskChips'
import { recordCorrection } from '@/features/detection/corrections'
import { matchSize, measure, settleBySize } from '@/features/detection/size'
import { useTableScale } from '@/features/detection/useTableScale'
import { useSettings } from '@/lib/settings'
import { MaterialPicker } from './MaterialPicker'
import { useFinderStore } from './store'
import type { InventoryScan } from './useInventoryScan'
import { MaterialIcon } from '@/components/MaterialIcon'
import { CameraStage, StageBox, StageSheet } from '@/components/camera/CameraStage'
import { flags } from '@/lib/flags'
import { cn } from '@/lib/utils'

/**
 * The camera with its scan buttons and detector status (Finder and sandbox, P8-69): Scan,
 * Scan once (a two-second look for slow phones, B-162), "beaker or cup?" questions and,
 * with the printed mat or size card in view, each item's size (P8-93).
 */
export function ScanControls({
  scan,
  source = 'finder',
  fullScreen = false,
  results = 0,
}: {
  scan: InventoryScan
  /** Where the corrections are counted (P8-136). */
  source?: 'finder' | 'sandbox'
  /**
   * The Finder: Turn on camera, Scan and Scan once open the camera full screen, with the
   * scan buttons, the questions and what was found floating over the picture (like the
   * lessons' camera). Only where the camera can open (an https link), never a black screen.
   */
  fullScreen?: boolean
  /** How many experiments the list suggests now ("See experiments (5)" leaves the stage). */
  results?: number
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const { camera, detector } = scan
  const [staged, setStaged] = useState(false)
  const canStage =
    fullScreen &&
    flags.fullscreenCamera &&
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    !!navigator.mediaDevices?.getUserMedia
  // Open the stage, then start: the picture comes up full screen as the camera starts.
  const stageThen = (go: () => unknown) => () => {
    if (canStage) setStaged(true)
    void go()
  }
  // A camera that fails to start (denied, none) leaves the stage: its card shows on the page.
  const active =
    staged && (camera.status === 'on' || camera.status === 'starting' || camera.status === 'idle')
  const tableScale = useTableScale(camera.videoRef, scan.scanning && camera.status === 'on')
  const sizes = useMemo(() => {
    const out = new Map<number, string>()
    if (!tableScale) return out
    for (const d of detector.detections) {
      const s = measure(d, tableScale)
      if (!s) continue
      const known = matchSize(s)
      out.set(
        d.id,
        t('scan.size', { w: Math.round(s.w), h: Math.round(s.h) }) +
          (known ? ` · ${t(`scan.known_${known.id}`)}` : ''),
      )
    }
    return out
  }, [tableScale, detector.detections, t])
  // With the mat or size card in view, a look-alike question the size settles is answered
  // by the size (a 9 oz cup is not a 250 mL beaker), before the group is asked (P8-134).
  // Runs when the boxes change, not on every render of the panel (P8-157).
  const settled = useRef(new Set<number>())
  const { detections, answer } = detector
  useEffect(() => {
    if (!tableScale) return
    for (const d of detections) {
      if (!d.ask || settled.current.has(d.id)) continue
      const s = measure(d, tableScale)
      const label = s ? settleBySize(d.ask, matchSize(s)?.id ?? null) : null
      if (!label) continue
      settled.current.add(d.id)
      answer(d.id, label)
    }
  }, [tableScale, detections, answer])
  const buttons = (
    <div
      className={cn(
        'flex items-center gap-2',
        // On the page the controls dock overlaps the camera's bottom edge, like a game HUD;
        // full screen they sit in the sheet over the picture.
        !active &&
          'relative z-10 mx-3 -mt-10 rounded-[20px] border border-line bg-surface p-2 shadow-clay',
      )}
    >
      {scan.scanning ? (
        <Button variant="outline" onClick={scan.stopScan} block>
          <Square className="size-4" /> {t('finder.stopScan')}
        </Button>
      ) : (
        <>
          <Button onClick={stageThen(scan.startScan)} block>
            <ScanLine className="size-5" /> {t('finder.scan')}
          </Button>
          <Button
            variant="outline"
            className="shrink-0 whitespace-nowrap"
            onClick={stageThen(scan.scanOnce)}
          >
            <Timer className="size-4" /> {t('finder.scanOnce')}
          </Button>
        </>
      )}
    </div>
  )
  const status = scan.scanning && (
    <>
      <p className="text-sm text-ink-muted">{t('finder.panSlowly')}</p>
      <p className="text-xs text-ink-soft" aria-live="polite">
        {detector.status === 'loading' && t('finder.detectorLoading')}
        {detector.status === 'ready' && (
          <span className="num">{`${detector.backend?.toUpperCase()} · ${detector.ms} ms`}</span>
        )}
        {detector.status === 'error' && t('finder.detectorError', { error: detector.error })}
      </p>
    </>
  )
  const asks = (
    <AskChips
      detections={detector.detections}
      locale={locale}
      onAnswer={(id, label, ask) => {
        detector.answer(id, label)
        const from = ask.find((l) => l !== label) ?? ask[0]
        void recordCorrection(
          label ? { source, kind: 'ask', from, to: label } : { source, kind: 'neither', from },
        )
      }}
    />
  )
  return (
    <CameraStage active={active} onExit={() => setStaged(false)} plain>
      <StageBox active={active}>
        <CameraView
          cover={active}
          className={active ? 'h-full rounded-none' : undefined}
          videoRef={camera.videoRef}
          status={camera.status}
          onStart={stageThen(scan.startScan)}
          detections={detector.detections}
          confirmedLabels={scan.confirmedLabels}
          frameSize={detector.frameSize}
          sizes={sizes}
          hint={detector.hint}
        />
        <StageSheet active={active} spacing="space-y-3">
          {buttons}
          {asks}
          {status}
          {active && (
            // What the camera has found so far, and the way back to the experiments.
            <div className="space-y-2" data-testid="stage-found">
              <p className="text-sm font-bold">{t('finder.found')}</p>
              {scan.inventory.size === 0 ? (
                <p className="text-sm text-ink-soft">{t('finder.foundNone')}</p>
              ) : (
                <ul className="flex flex-wrap gap-1.5">
                  {[...scan.inventory.values()].map((item) => {
                    const m = materialById.get(item.materialId)
                    return (
                      <li key={item.materialId}>
                        <Badge
                          tone={item.source === 'detected' ? 'info' : 'brand'}
                          className="py-1 text-sm"
                        >
                          <MaterialIcon id={m?.id} fallback={m?.icon} /> {tr(m?.name, locale)}
                          {item.source !== 'manual' && ` ×${item.count}`}
                        </Badge>
                      </li>
                    )
                  })}
                </ul>
              )}
              <Button variant="outline" block onClick={() => setStaged(false)}>
                {t('finder.seeExperiments', { n: results })}
                <ArrowRight className="size-4" aria-hidden />
              </Button>
            </div>
          )}
        </StageSheet>
      </StageBox>
    </CameraStage>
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
  source = 'finder',
}: {
  scan: InventoryScan
  locale: Locale
  title?: string
  /** Where the corrections are counted (P8-136). */
  source?: 'finder' | 'sandbox'
}) {
  const { t } = useTranslation()
  const { remove, add, toggle, setCount } = useFinderStore()
  const { inventory, have } = scan
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">{title ?? t('finder.inventory')}</h2>
        {inventory.size > 0 && (
          <button
            type="button"
            className="min-h-11 rounded-xl px-2 text-sm font-semibold text-ink-soft underline"
            onClick={scan.clearAll}
          >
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
                <MaterialIcon id={m?.id} fallback={m?.icon} /> {tr(m?.name, locale)}
                {item.source !== 'manual' && (
                  // "Cups × 3", with − and + to fix a count the camera got wrong (P8-94).
                  <span className="inline-flex items-center">
                    <button
                      aria-label={t('finder.countFewer', { name: tr(m?.name, locale) })}
                      onClick={() => {
                        setCount(item.materialId, item.count - 1)
                        void recordCorrection({ source, kind: 'minus', from: item.materialId })
                      }}
                      className="-my-3 rounded-full p-[13px]"
                    >
                      <Minus className="size-3.5" />
                    </button>
                    <span data-testid={`count-${item.materialId}`}>×{item.count}</span>
                    <button
                      aria-label={t('finder.countMore', { name: tr(m?.name, locale) })}
                      onClick={() => {
                        setCount(item.materialId, item.count + 1)
                        void recordCorrection({ source, kind: 'plus', from: item.materialId })
                      }}
                      className="-my-3 rounded-full p-[13px]"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </span>
                )}
                <span className="text-[10px] font-normal opacity-70">
                  {t(
                    item.source === 'detected'
                      ? 'finder.detected'
                      : item.source === 'counted'
                        ? 'finder.counted'
                        : 'finder.manual',
                  )}
                </span>
                <button
                  aria-label={t('finder.remove')}
                  onClick={() => {
                    remove(item.materialId)
                    if (item.source !== 'manual')
                      void recordCorrection({ source, kind: 'remove', from: item.materialId })
                  }}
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
        <summary className="cursor-pointer py-3.5 text-sm font-bold text-accent-ink">
          {t('finder.addItems')}
        </summary>
        <div className="pt-2">
          <MaterialPicker have={have} onToggle={(id, on) => (on ? add(id) : toggle(id, false))} />
        </div>
      </details>
    </Card>
  )
}
