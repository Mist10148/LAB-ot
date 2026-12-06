import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PackageSearch, ScanLine, Square, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, PageHeader } from '@/components/ui/page'
import { catalog, getLesson, lessons, materialById, materialsFile, tr } from '@/content'
import { CameraView } from '@/features/camera/CameraView'
import { useCamera } from '@/features/camera/useCamera'
import { useDetector } from '@/features/detection/useDetector'
import { buildInventory, inventoryCounts } from '@/features/finder/inventory'
import { finderCatalog } from '@/features/finder/lessonEntries'
import { UnlockCard } from '@/features/finder/UnlockCard'
import { AskSinagPick } from '@/features/finder/AskSinagPick'
import type { Pick } from '@/features/ai/client'
import { MaterialPicker } from '@/features/finder/MaterialPicker'
import { findExperiments, unlockSuggestions, type Tier } from '@/features/finder/score'
import { useFinderStore } from '@/features/finder/store'
import { SafetyCheckCard } from '@/features/finder/SafetyCheckCard'
import { SuggestionCard } from '@/features/finder/SuggestionCard'
import { canStartVirtual, routeVirtualTier } from '@/features/finder/virtualRoute'
import { useAllowedModes } from '@/features/classroom/store'
import { useAuth } from '@/lib/auth'
import { maxSafetyFor, useSettings } from '@/lib/settings'

const TIERS: { tier: Tier; key: string }[] = [
  { tier: 'ready', key: 'finder.tierReady' },
  { tier: 'almost', key: 'finder.tierAlmost' },
  { tier: 'virtual', key: 'finder.tierVirtual' },
]

/** Experiment Finder: "What can we do with what we have?" (FR-130–FR-135) */
export function FinderPage() {
  const { t } = useTranslation()
  const { locale, grade, teacherSupervision } = useSettings()
  const camera = useCamera()
  const detector = useDetector(camera.videoRef)
  const confirmedLabels = useMemo(() => new Set(detector.confirmed.keys()), [detector.confirmed])
  const { added, removed, toggle, remove, add, clear, clearRemoved } = useFinderStore()
  const [scanning, setScanning] = useState(false)
  // Keep detections that were confirmed at any time during this scan.
  const [seen, setSeen] = useState<Map<string, number>>(new Map())

  useEffect(() => {
    if (!detector.confirmed.size) return
    setSeen((prev) => {
      const next = new Map(prev)
      for (const [k, v] of detector.confirmed) next.set(k, Math.max(v, prev.get(k) ?? 0))
      return next
    })
  }, [detector.confirmed])

  const inventory = useMemo(
    () => buildInventory(seen, materialsFile.materials, { added, removed }),
    [seen, added, removed],
  )
  const have = useMemo(() => new Set(inventory.keys()), [inventory])
  // Everything the group has had on the table goes into its Lab Almanac.
  const markSeen = useFinderStore((s) => s.markSeen)
  useEffect(() => markSeen([...inventory.keys()]), [inventory, markSeen])
  const counts = useMemo(() => inventoryCounts(inventory), [inventory])
  // In a class, experiments far outside the grade band are hidden (spec §4).
  const inClass = !!useAuth((a) => a.classId)
  const opts = useMemo(
    () => ({
      grade: grade ?? undefined,
      strictGrade: inClass,
      maxSafety: maxSafetyFor(teacherSupervision),
    }),
    [grade, inClass, teacherSupervision],
  )
  // Built-in catalog plus this device's custom lessons.
  const allEntries = useMemo(() => finderCatalog(catalog, lessons), [])
  // A virtual-tier card starts the lesson in Virtual mode, so it is only shown when the
  // lesson has Virtual and the teacher's assignment allows it (P5-13).
  const allowedModes = useAllowedModes()
  const canVirtual = (id: string) => canStartVirtual(getLesson(id), allowedModes(id))
  const found = useMemo(
    () => findExperiments(allEntries, counts, materialById, opts),
    [allEntries, counts, opts],
  )
  const suggestions = routeVirtualTier(found, canVirtual)
  // Optional AI order and reasons (cleared when the inventory changes).
  const [picks, setPicks] = useState<{ key: string; list: Pick[] }>({ key: '', list: [] })
  const inventoryKey = [...counts.entries()].map(([k, v]) => `${k}:${v}`).join(',')
  const activePicks = picks.key === inventoryKey ? picks.list : []
  const pickRank = (id: string) => {
    const i = activePicks.findIndex((p) => p.id === id)
    return i === -1 ? Infinity : i
  }
  const unlocks = useMemo(
    () => (inventory.size ? unlockSuggestions(allEntries, counts, materialById, opts) : []),
    [allEntries, counts, opts, inventory.size],
  )

  // Each scan gets a token; Stop (or a newer scan) invalidates the older one.
  const scanToken = useRef(0)
  async function startScan() {
    const token = ++scanToken.current
    setScanning(true)
    clearRemoved()
    // A new scan starts from what the camera sees now, not from earlier scans
    // (otherwise items the group removed come back from stale detections).
    setSeen(new Map())
    detector.reset()
    const on = camera.status === 'on' || (await camera.start())
    if (!on || token !== scanToken.current) {
      if (token === scanToken.current) setScanning(false)
      return
    }
    await detector.load()
    if (token !== scanToken.current) return
    detector.start()
  }
  function stopScan() {
    scanToken.current++
    setScanning(false)
    detector.stop()
    camera.stop()
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('finder.title')} subtitle={t('home.findBody')} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-4 lg:sticky lg:top-24">
          <CameraView
            videoRef={camera.videoRef}
            status={camera.status}
            onStart={startScan}
            detections={detector.detections}
            confirmedLabels={confirmedLabels}
            frameSize={detector.frameSize}
          />
          <div className="flex items-center gap-2">
            {scanning ? (
              <Button variant="outline" onClick={stopScan} block>
                <Square className="size-4" /> {t('finder.stopScan')}
              </Button>
            ) : (
              <Button onClick={startScan} block>
                <ScanLine className="size-5" /> {t('finder.scan')}
              </Button>
            )}
          </div>
          {scanning && (
            <p className="text-xs text-ink-soft" aria-live="polite">
              {detector.status === 'loading' && t('finder.detectorLoading')}
              {detector.status === 'ready' &&
                `${detector.backend?.toUpperCase()} · ${detector.ms} ms`}
              {detector.status === 'error' && t('finder.detectorError', { error: detector.error })}
            </p>
          )}

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">{t('finder.inventory')}</h2>
              {inventory.size > 0 && (
                <button
                  className="text-xs font-semibold text-ink-soft underline"
                  onClick={() => {
                    clear()
                    setSeen(new Map())
                    detector.reset()
                  }}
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
                      {m?.icon} {tr(m?.name, locale)}
                      {item.count > 1 && ` ×${item.count}`}
                      <span className="text-[10px] font-normal opacity-70">
                        {t(item.source === 'detected' ? 'finder.detected' : 'finder.manual')}
                      </span>
                      <button
                        aria-label={t('finder.remove')}
                        onClick={() => remove(item.materialId)}
                        className="ml-0.5"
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
                <MaterialPicker
                  have={have}
                  onToggle={(id, on) => (on ? add(id) : toggle(id, false))}
                />
              </div>
            </details>
          </Card>
          <SafetyCheckCard inventoryIds={[...inventory.keys()]} />
        </div>

        <div className="space-y-8">
          <AskSinagPick
            suggestions={suggestions}
            inventoryIds={[...inventory.keys()]}
            onPicks={(list) => setPicks({ key: inventoryKey, list })}
          />
          <UnlockCard unlocks={unlocks} onAdd={add} />
          {suggestions.length === 0 ? (
            <EmptyState
              icon={<PackageSearch className="size-10" />}
              title={t('finder.noResults')}
            />
          ) : (
            TIERS.map(({ tier, key }) => {
              // Sinag's picks (if asked) lead their tier; the rest keep the Finder's order.
              const list = suggestions
                .filter((s) => s.tier === tier)
                .map((s, i) => ({ s, i }))
                .sort((a, b) => pickRank(a.s.entry.id) - pickRank(b.s.entry.id) || a.i - b.i)
                .map(({ s }) => s)
              if (!list.length) return null
              return (
                <section key={tier} className="space-y-3">
                  <h2 className="flex items-center gap-2 text-lg font-extrabold">
                    {t(key)} <Badge>{list.length}</Badge>
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
                    {list.map((s) => (
                      <SuggestionCard
                        key={s.entry.id}
                        s={s}
                        canVirtual={canVirtual(s.entry.id)}
                        reason={activePicks.find((p) => p.id === s.entry.id)?.reason}
                      />
                    ))}
                  </div>
                </section>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
