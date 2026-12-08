import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { materialsFile, tr } from '@/content'
import type { Material } from '@/content/types'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { MaterialIcon } from '@/components/MaterialIcon'

/** Illustrated checklist for materials the camera can't recognize (FR-131). */
export function MaterialPicker({
  have,
  onToggle,
}: {
  have: ReadonlySet<string>
  onToggle: (id: string, have: boolean) => void
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const [q, setQ] = useState('')

  const groups = useMemo(() => {
    const query = q.trim().toLowerCase()
    const list = materialsFile.materials.filter(
      (m) => !query || Object.values(m.name).some((n) => n?.toLowerCase().includes(query)),
    )
    const byCat = new Map<string, Material[]>()
    for (const m of list) byCat.set(m.category, [...(byCat.get(m.category) ?? []), m])
    return [...byCat.entries()]
  }, [q])

  return (
    <div className="space-y-3">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('finder.search')}
        className="min-h-12 w-full rounded-xl border border-line px-3"
      />
      {groups.map(([cat, items]) => (
        <div key={cat}>
          <h4 className="mb-1.5 text-xs font-bold uppercase text-ink-soft">
            {t(`materials.category_${cat}`)}
          </h4>
          <div className="flex flex-wrap gap-2">
            {items.map((m) => {
              const on = have.has(m.id)
              return (
                <button
                  key={m.id}
                  onClick={() => onToggle(m.id, !on)}
                  aria-pressed={on}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 px-3 text-sm font-semibold',
                    on
                      ? 'border-brand-700 bg-brand-50 dark:bg-brand-950/60 text-accent-ink'
                      : 'border-line bg-surface',
                  )}
                >
                  <MaterialIcon id={m.id} fallback={m.icon} className="size-6" />
                  {tr(m.name, locale)}
                  {on && <Check className="size-4" aria-hidden />}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
