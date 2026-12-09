import { useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { BookMarked, CheckCircle2, Lock, ScanSearch, Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { ButtonLink } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { Progress } from '@/components/ui/progress'
import { Segmented } from '@/components/ui/segmented'
import { almanac, getLesson, labBook, materialsFile, tr } from '@/content'
import type { LabBookTool, Locale, LStr, Material } from '@/content/types'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { useChallenge } from '@/features/challenge/useChallenge'
import type { LessonEntry, ToolEntry } from '@/features/labbook/unlock'
import { radioKeyTarget } from '@/lib/radioKeys'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { MaterialIcon } from '@/components/MaterialIcon'
import { BackButton } from '@/components/BackButton'

type Filter = 'all' | 'found' | 'missing'
const TABS = ['materials', 'lessons', 'tools'] as const
type Tab = (typeof TABS)[number]

const toolById = new Map(labBook.tools.map((t) => [t.id, t]))
const toolName = (id: string): LStr => CATALOG[id as ItemId]?.name ?? { en: id }

/** Words to search a card by, in both languages. */
const words = (...xs: (LStr | undefined)[]) =>
  xs
    .flatMap((x) => [x?.en, x?.fil])
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

/**
 * The Lab Book (P8-189), which grew out of the Lab Almanac (ASSESSMENT §7.8): what the
 * group has found, in three tabs. Materials (the Almanac's cards), Lessons (done, started
 * or not yet, with what each teaches) and Tools (the bench items: what each is for, how
 * to use it, a safety tip). Everything comes from what is already on this phone; nothing
 * new is stored. `/almanac` still opens it.
 */
export function LabBookPage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const { almanac: found, labBook: book, ready } = useChallenge()
  const [params, setParams] = useSearchParams()
  const tab: Tab = (TABS as readonly string[]).includes(params.get('tab') ?? '')
    ? (params.get('tab') as Tab)
    : 'materials'
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const ids = useId()
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const choose = (next: Tab) =>
    setParams(next === 'materials' ? {} : { tab: next }, { replace: true })

  const q = query.trim().toLowerCase()
  const keep = (isFound: boolean, text: string) =>
    (filter === 'all' || (filter === 'found') === isFound) && (!q || text.includes(q))

  const materials = materialsFile.materials
  const counts = {
    materials: [found.size, materials.length],
    lessons: [book.lessons.filter((l) => l.progress === 'done').length, book.lessons.length],
    tools: [book.tools.filter((x) => x.found).length, book.tools.length],
  } as const
  const [n, total] = counts[tab]

  const list = useMemo(() => {
    if (tab === 'materials')
      return materials
        .filter((m) => keep(found.has(m.id), words(m.name, m.roleLabel)))
        .map((m) => <MaterialCard key={m.id} m={m} found={found.has(m.id)} locale={locale} />)
    if (tab === 'lessons')
      return book.lessons
        .filter((l) => {
          const lesson = getLesson(l.lessonId)
          return keep(l.progress === 'done', words(lesson?.title, lesson?.summary))
        })
        .map((l) => <LessonCard key={l.lessonId} entry={l} locale={locale} />)
    return book.tools
      .filter((x) => {
        const tool = toolById.get(x.id)
        return keep(x.found, words(toolName(x.id), tool?.about))
      })
      .map((x) => <ToolCard key={x.id} entry={x} tool={toolById.get(x.id)} locale={locale} />)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, filter, q, found, book, locale])

  return (
    <div className="space-y-6">
      <BackButton />
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <BookMarked className="size-7 text-sun-600" aria-hidden /> {t('labbook.title')}
          </span>
        }
        subtitle={t('labbook.subtitle')}
        actions={
          <ButtonLink to="/finder" size="sm" variant="outline">
            <ScanSearch className="size-4" aria-hidden /> {t('almanac.scan')}
          </ButtonLink>
        }
      />
      <div role="tablist" aria-label={t('labbook.title')} className="flex gap-2 overflow-x-auto">
        {TABS.map((id, i) => (
          <button
            key={id}
            ref={(el) => {
              tabRefs.current[i] = el
            }}
            type="button"
            role="tab"
            id={`${ids}-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`${ids}-panel`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => choose(id)}
            onKeyDown={(e) => {
              const j = radioKeyTarget(e.key, i, TABS.length)
              if (j < 0) return
              e.preventDefault()
              choose(TABS[j])
              tabRefs.current[j]?.focus()
            }}
            className={cn(
              'min-h-11 shrink-0 rounded-xl border-2 px-4 text-sm font-semibold',
              tab === id
                ? 'border-brand-700 bg-brand-50 dark:bg-brand-950/60'
                : 'border-line bg-surface',
            )}
          >
            {t(`labbook.tab_${id}`)}
            <span className="ml-2 text-xs text-ink-soft tabular-nums">
              {counts[id][0]}/{counts[id][1]}
            </span>
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${ids}-panel`}
        aria-labelledby={`${ids}-tab-${tab}`}
        className="space-y-4"
      >
        <Card className="space-y-2">
          <p className="flex items-baseline justify-between font-bold">
            {t(`labbook.count_${tab}`, { n, total })}
            <span className="text-sm font-semibold text-ink-soft tabular-nums">
              {total ? Math.round((n / total) * 100) : 0}%
            </span>
          </p>
          <Progress
            value={total ? (n / total) * 100 : 0}
            tone="sun"
            label={t(`labbook.tab_${tab}`)}
          />
        </Card>
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-0 flex-1 basis-56">
            <span className="sr-only">{t('labbook.search')}</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-soft"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('labbook.search')}
              className="min-h-11 w-full rounded-xl border border-line bg-surface py-2 pr-3 pl-9 text-sm"
            />
          </label>
          <Segmented<Filter>
            aria-label={t('labbook.filter')}
            value={filter}
            onChange={setFilter}
            options={(['all', 'found', 'missing'] as const).map((v) => ({
              value: v,
              label: t(`almanac.filter_${v}`),
            }))}
          />
        </div>
        {ready &&
          (list.length ? (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list}</ul>
          ) : (
            <p className="text-sm text-ink-soft">{t('labbook.none')}</p>
          ))}
      </div>
    </div>
  )
}

function Locked({ title, hint }: { title: string; hint: string }) {
  return (
    <li className="flex items-center gap-3 rounded-3xl border border-dashed border-line p-4 text-ink-soft">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-surface-2">
        <Lock className="size-5" aria-hidden />
      </span>
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-xs">{hint}</p>
      </div>
    </li>
  )
}

function MaterialCard({ m, found, locale }: { m: Material; found: boolean; locale: Locale }) {
  const { t } = useTranslation()
  const fact = almanac.facts[m.id]
  if (!found) return <Locked title={tr(m.name, locale)} hint={t('almanac.notYet')} />
  return (
    <li className="space-y-2 rounded-3xl border border-line bg-surface p-4 shadow-soft">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-12 shrink-0 place-items-center rounded-2xl bg-sun-50 text-3xl dark:bg-sun-950/40"
        >
          <MaterialIcon id={m.id} fallback={m.icon} className="size-9" />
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
      {fact && <p className="text-sm text-ink-muted">{tr(fact, locale)}</p>}
    </li>
  )
}

function LessonCard({ entry, locale }: { entry: LessonEntry; locale: Locale }) {
  const { t } = useTranslation()
  const lesson = getLesson(entry.lessonId)
  if (!lesson) return null
  const title = tr(lesson.title, locale)
  return (
    <li
      className={cn(
        'space-y-2 rounded-3xl border p-4',
        entry.progress === 'done'
          ? 'border-line bg-surface shadow-soft'
          : 'border-dashed border-line text-ink-soft',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-bold leading-tight text-ink">{title}</p>
        {entry.progress === 'done' ? (
          <Badge tone="ok">
            <CheckCircle2 className="size-3.5" aria-hidden /> {t('labbook.lessonDone')}
          </Badge>
        ) : entry.progress === 'started' ? (
          <Badge tone="info">{t('labbook.lessonStarted')}</Badge>
        ) : (
          <Badge>{t('labbook.lessonNew')}</Badge>
        )}
      </div>
      {entry.progress === 'done' && lesson.learned ? (
        <p className="text-sm">
          <span className="font-semibold">{t('labbook.learned')} </span>
          {tr(lesson.learned, locale)}
        </p>
      ) : (
        <p className="text-sm">{tr(lesson.summary, locale)}</p>
      )}
      {entry.modes.length > 0 && (
        <p className="text-xs text-ink-soft">
          {t('labbook.playedIn', {
            modes: entry.modes.map((m) => t(`lessons.mode_${m}`)).join(', '),
          })}
        </p>
      )}
      <ButtonLink to={`/lessons/${lesson.id}`} size="sm" variant="outline">
        {t(entry.progress === 'new' ? 'labbook.start' : 'labbook.replay', { title })}
      </ButtonLink>
    </li>
  )
}

function ToolCard({
  entry,
  tool,
  locale,
}: {
  entry: ToolEntry
  tool: LabBookTool | undefined
  locale: Locale
}) {
  const { t } = useTranslation()
  const name = tr(toolName(entry.id), locale)
  if (!entry.found || !tool) {
    const where = entry.usedIn
      .map((id) => tr(getLesson(id)?.title, locale))
      .filter(Boolean)
      .join(', ')
    const hint = where
      ? t('labbook.toolUsedIn', { lessons: where })
      : entry.scannable
        ? t('labbook.toolScan')
        : t('labbook.toolLater')
    return <Locked title={name} hint={hint} />
  }
  return (
    <li
      id={`tool-${entry.id}`}
      className="space-y-2 rounded-3xl border border-line bg-surface p-4 shadow-soft"
    >
      <div>
        <p className="font-bold leading-tight">{name}</p>
        <p className="text-xs text-ink-muted">
          {(['en', 'fil'] as const)
            .filter((l) => l !== locale)
            .map((l) => `${l.toUpperCase()}: ${tr(toolName(entry.id), l)}`)
            .join(' · ')}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {entry.how.map((h) => (
          <Badge key={h} tone="info">
            {t(`labbook.how_${h}`)}
          </Badge>
        ))}
      </div>
      <p className="text-sm">{tr(tool.about, locale)}</p>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">
          {t('labbook.howTo')}
        </summary>
        <ol className="list-decimal space-y-1 pl-5">
          {tool.howTo.map((step, i) => (
            <li key={i}>{tr(step, locale)}</li>
          ))}
        </ol>
      </details>
      <p className="rounded-xl bg-sun-50 px-3 py-2 text-sm dark:bg-sun-950/40">
        <span className="font-semibold">{t('labbook.safety')} </span>
        {tr(tool.safety, locale)}
      </p>
    </li>
  )
}
