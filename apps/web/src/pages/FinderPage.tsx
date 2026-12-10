import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PackageSearch } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { EmptyState, PageHeader } from '@/components/ui/page'
import { catalog, getLesson, lessons, materialById } from '@/content'
import { inventoryCounts } from '@/features/finder/inventory'
import { InventoryCard, ScanControls } from '@/features/finder/ScanPanel'
import { useInventoryScan } from '@/features/finder/useInventoryScan'
import { finderCatalog } from '@/features/finder/lessonEntries'
import { UnlockCard } from '@/features/finder/UnlockCard'
import { AskSinagPick } from '@/features/finder/AskSinagPick'
import type { Pick } from '@/features/ai/client'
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
  const scan = useInventoryScan()
  const { inventory } = scan
  const { add } = useFinderStore()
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

  return (
    <div className="space-y-6">
      <PageHeader title={t('finder.title')} subtitle={t('home.findBody')} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-4 lg:sticky lg:top-24 lg:has-[.camera-stage]:static">
          <ScanControls scan={scan} fullScreen results={suggestions.length} />
          <InventoryCard scan={scan} locale={locale} />
          <SafetyCheckCard inventoryIds={[...inventory.keys(), ...scan.hazards]} />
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
