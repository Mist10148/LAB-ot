import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BookMarked, Lock, ScanSearch } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { Progress } from '@/components/ui/progress'
import { Segmented } from '@/components/ui/segmented'
import { almanac, materialsFile, tr } from '@/content'
import type { Locale } from '@/content/types'
import type { Material } from '@/content/types'
import { useChallenge } from '@/features/challenge/useChallenge'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

type Filter = 'all' | 'found' | 'missing'

/**
 * Lab Almanac (ASSESSMENT §7.8): a collection of the materials the group has found,
 * each with its name in English and Filipino, its lab role and a fact.
 */
export function AlmanacPage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const { almanac: found, ready } = useChallenge()
  const [filter, setFilter] = useState<Filter>('all')
  const all = materialsFile.materials
  const list = all.filter((m) =>
    filter === 'all' ? true : filter === 'found' ? found.has(m.id) : !found.has(m.id),
  )
  return (
    <div className="space-y-6">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <BookMarked className="size-7 text-sun-600" aria-hidden /> {t('almanac.title')}
          </span>
        }
        subtitle={t('almanac.subtitle')}
        actions={
          <ButtonLink to="/finder" size="sm" variant="outline">
            <ScanSearch className="size-4" aria-hidden /> {t('almanac.scan')}
          </ButtonLink>
        }
      />
      <Card className="space-y-2">
        <p className="flex items-baseline justify-between font-bold">
          {t('almanac.count', { n: found.size, total: all.length })}
          <span className="text-sm font-semibold text-ink-soft tabular-nums">
            {Math.round((found.size / all.length) * 100)}%
          </span>
        </p>
        <Progress value={(found.size / all.length) * 100} tone="sun" label={t('almanac.title')} />
      </Card>
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={(['all', 'found', 'missing'] as const).map((v) => ({
          value: v,
          label: t(`almanac.filter_${v}`),
        }))}
      />
      {ready && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((m) => (
            <AlmanacCard key={m.id} m={m} found={found.has(m.id)} locale={locale} />
          ))}
        </ul>
      )}
    </div>
  )
}

function AlmanacCard({ m, found, locale }: { m: Material; found: boolean; locale: Locale }) {
  const { t } = useTranslation()
  const fact = almanac.facts[m.id]
  if (!found)
    return (
      <li className="flex items-center gap-3 rounded-3xl border border-dashed border-line p-4 text-ink-soft">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-surface-2">
          <Lock className="size-5" aria-hidden />
        </span>
        <div>
          <p className="font-semibold">{tr(m.name, locale)}</p>
          <p className="text-xs">{t('almanac.notYet')}</p>
        </div>
      </li>
    )
  return (
    <li className="space-y-2 rounded-3xl border border-line bg-surface p-4 shadow-soft">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-12 shrink-0 place-items-center rounded-2xl bg-sun-50 text-3xl dark:bg-sun-950/40"
        >
          {m.icon}
        </span>
        <div className="min-w-0">
          <p className="font-bold leading-tight">{tr(m.name, locale)}</p>
          {/* The same word in the other language: vocabulary as you collect. */}
          <p className="text-xs text-ink-muted">
            {(['en', 'fil'] as const)
              .filter((l) => l !== locale)
              .map((l) => `${l.toUpperCase()}: ${tr(m.name, l)}`)
              .join(' · ')}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge>{t(`almanac.cat_${m.category}`, { defaultValue: m.category })}</Badge>
        {m.roleLabel && (
          <Badge tone="info">{t('almanac.role', { role: tr(m.roleLabel, locale) })}</Badge>
        )}
      </div>
      {fact && <p className={cn('text-sm text-ink-muted')}>{tr(fact, locale)}</p>}
    </li>
  )
}
