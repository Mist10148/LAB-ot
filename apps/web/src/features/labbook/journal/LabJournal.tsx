/**
 * The Lab Book as a paper journal (P8-301 to P8-305, docs/plans/lab-book-journal.md), in
 * builds with VITE_FEATURE_LAB_JOURNAL on; today's Lab Book page shows otherwise. A cover,
 * a contents page with search and progress, index ribbons for the three sections, and one
 * page per material, lesson and tool. Pages turn with a swipe, the arrow keys, Page Up and
 * Page Down, or the buttons; with reduced motion they cross-fade. Two pages side by side
 * from 1024 px. Everything is worked out from what this device already keeps.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Bot, ChevronLeft, ChevronRight, Search, ShieldAlert, Sparkles, X } from 'lucide-react'
import { BackButton } from '@/components/BackButton'
import { MaterialIcon } from '@/components/MaterialIcon'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  useChallenge,
  useChallengeData,
  groupData,
  useCurrentGroup,
} from '@/features/challenge/useChallenge'
import { useAuth } from '@/lib/auth'
import { radioKeyTarget } from '@/lib/radioKeys'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import {
  journalPages,
  lessonObservations,
  searchPages,
  SECTIONS,
  spreadStart,
  type JournalPage,
  type Section,
} from './journal'
import { LabAssistant } from './LabAssistant'
import { GENERAL_NOTES, useLabNotes } from './notes'

/** Two pages side by side on a wide screen. */
function usePerView(): 1 | 2 {
  const query = '(min-width: 1024px)'
  const [wide, setWide] = useState(() =>
    typeof matchMedia === 'undefined' ? false : matchMedia(query).matches,
  )
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return
    const m = matchMedia(query)
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide ? 2 : 1
}

type Leaf = { kind: 'cover' } | { kind: 'contents' } | { kind: 'entry'; page: JournalPage }

export function LabJournal() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const groupName = useSettings((s) => s.groupName).trim()
  const { almanac: found, labBook: book, ready } = useChallenge()
  const { sessions, events } = useChallengeData()
  const group = useCurrentGroup()
  const perView = usePerView()

  const mine = useMemo(() => groupData(sessions, events, group), [sessions, events, group])
  const entries = useMemo(() => {
    const lessonOf = new Map(mine.sessions.map((s) => [s.id, s.lessonId]))
    const observations = lessonObservations(mine.events, (id) => lessonOf.get(id))
    return journalPages({ found, book, observations, locale, t })
  }, [mine, found, book, locale, t])
  // The lab assistant (P8-309): the group's own written reflections, newest first, and the
  // words that must never be sent (buildLabBookContext takes them out).
  const reflections = useMemo(
    () =>
      mine.events
        .filter((e) => e.type === 'reflection_answered' && typeof e.payload.answer === 'string')
        .map((e) => String(e.payload.answer))
        .reverse(),
    [mine],
  )
  const classCode = useSettings((s) => s.classCode)
  const email = useAuth((a) => a.email)
  const privateWords = useMemo(
    () => [groupName, classCode, email ?? ''].filter(Boolean),
    [groupName, classCode, email],
  )
  const [assistant, setAssistant] = useState(false)

  const leaves: Leaf[] = useMemo(
    () => [
      { kind: 'cover' },
      { kind: 'contents' },
      ...entries.map((page) => ({ kind: 'entry' as const, page })),
    ],
    [entries],
  )
  const [at, setAt] = useState(0)
  const [dir, setDir] = useState<1 | -1>(1)
  const start = spreadStart(Math.min(at, leaves.length - 1), perView)
  const shown = leaves.slice(start, start + perView)
  const go = (i: number) => {
    const next = Math.max(0, Math.min(leaves.length - 1, i))
    setDir(next >= at ? 1 : -1)
    setAt(next)
  }
  const turn = (by: 1 | -1) => go(start + by * perView)
  const firstOf = (s: Section) => 2 + entries.findIndex((p) => p.section === s)
  // The ribbon follows the page jumped to: on a spread, a section's first page can be the
  // right-hand one, with the section before it still on the left (B-231).
  const aimed = leaves[Math.min(at, leaves.length - 1)]
  const firstEntry = shown.find((l) => l.kind === 'entry') as { page: JournalPage } | undefined
  const current: Section | null =
    aimed?.kind === 'entry' ? aimed.page.section : (firstEntry?.page.section ?? null)

  // Arrow keys and Page Up/Down turn pages, unless typing in the search box.
  const book$ = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el?.closest('input, textarea, [role="tablist"]')) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') turn(1)
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') turn(-1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // A horizontal swipe turns a page.
  const swipe = useRef<{ x: number; y: number } | null>(null)

  const sectionTabs = useRef<(HTMLButtonElement | null)[]>([])
  return (
    <div className="space-y-4">
      <BackButton />
      <div role="tablist" aria-label={t('journal.sections')} className="flex gap-1 overflow-x-auto">
        {SECTIONS.map((s, i) => (
          <button
            key={s}
            ref={(el) => {
              sectionTabs.current[i] = el
            }}
            type="button"
            role="tab"
            aria-selected={current === s}
            tabIndex={current === s || (!current && i === 0) ? 0 : -1}
            onClick={() => go(firstOf(s))}
            onKeyDown={(e) => {
              const j = radioKeyTarget(e.key, i, SECTIONS.length)
              if (j < 0) return
              e.preventDefault()
              go(firstOf(SECTIONS[j]))
              sectionTabs.current[j]?.focus()
            }}
            className={cn(
              'journal-ribbon min-h-11 shrink-0 rounded-b-lg px-4 pt-1 text-sm font-bold text-white shadow',
              `journal-ribbon-${s}`,
              current === s && 'translate-y-1',
            )}
          >
            {t(`labbook.tab_${s}`)}
          </button>
        ))}
      </div>

      <div
        ref={book$}
        data-testid="journal"
        aria-roledescription="book"
        aria-label={t('labbook.title')}
        className={cn('journal grid gap-0', perView === 2 ? 'grid-cols-2' : 'grid-cols-1')}
        style={{ touchAction: 'pan-y' }}
        onPointerDown={(e) => {
          swipe.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerUp={(e) => {
          const s = swipe.current
          swipe.current = null
          if (!s) return
          const dx = e.clientX - s.x
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.5)
            turn(dx < 0 ? 1 : -1)
        }}
      >
        {shown.map((leaf, k) => (
          <section
            key={`${start + k}`}
            data-testid="journal-page"
            data-page={start + k}
            aria-label={t('journal.pageOf', { n: start + k + 1, total: leaves.length })}
            className={cn(
              'journal-page relative min-h-[28rem] p-5 sm:p-7',
              dir === 1 ? 'journal-turn-next' : 'journal-turn-prev',
              perView === 2 && k === 0 && 'journal-left',
              perView === 2 && k === 1 && 'journal-right',
            )}
          >
            {leaf.kind === 'cover' ? (
              <Cover name={groupName} onOpen={() => go(1)} />
            ) : leaf.kind === 'contents' ? (
              <Contents entries={entries} ready={ready} onGo={(i) => go(2 + i)} />
            ) : (
              <Entry page={leaf.page} locale={locale} />
            )}
            <p className="absolute bottom-3 right-5 font-hand text-sm text-ink-soft" aria-hidden>
              {t('journal.pageNo', { n: start + k + 1 })}
            </p>
          </section>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" onClick={() => turn(-1)} disabled={start === 0}>
          <ChevronLeft className="size-5" aria-hidden />
          <span>{t('journal.prev')}</span>
        </Button>
        <p className="text-sm text-ink-soft" aria-live="polite">
          {t('journal.pageOf', { n: start + 1, total: leaves.length })}
        </p>
        <Button
          variant="outline"
          onClick={() => turn(1)}
          disabled={start + perView >= leaves.length}
        >
          <span>{t('journal.next')}</span>
          <ChevronRight className="size-5" aria-hidden />
        </Button>
      </div>
      <p className="text-center text-xs text-ink-muted">{t('journal.turnHint')}</p>
      <div className="flex justify-center">
        <Button variant="outline" onClick={() => setAssistant(true)}>
          <Bot className="size-5" aria-hidden />
          {t('labAssistant.open')}
        </Button>
      </div>
      {assistant && (
        <LabAssistant
          open
          onClose={() => setAssistant(false)}
          pages={entries}
          reflections={reflections}
          privateWords={privateWords}
        />
      )}
    </div>
  )
}

/** Answers the group kept from the lab assistant (P8-309), on this device only. */
function Notes({ page }: { page: string }) {
  const { t } = useTranslation()
  const notes = useLabNotes((s) => s.notes[page])
  const remove = useLabNotes((s) => s.remove)
  if (!notes?.length) return null
  return (
    <Block title={t('labAssistant.notes')}>
      <ul className="space-y-2" data-testid="lab-notes">
        {notes.map((n) => (
          <li
            key={n.at}
            className="relative rounded-md bg-sun-50 p-2 pr-12 font-hand dark:bg-sun-950/40"
          >
            {n.question && <p className="text-ink-soft">{n.question}</p>}
            <p>{n.text}</p>
            <button
              type="button"
              className="absolute top-0 right-0 grid size-11 place-items-center text-ink-soft"
              aria-label={t('labAssistant.removeNote')}
              onClick={() => remove(page, n.at)}
            >
              <X className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </Block>
  )
}

function Cover({ name, onOpen }: { name: string; onOpen: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 text-center">
      <h1 className="font-hand text-4xl font-bold">{t('journal.coverTitle')}</h1>
      {/* The name on this device only: it is never sent anywhere. */}
      <p className="font-hand text-2xl">
        {name ? t('journal.coverOf', { name }) : t('journal.coverNoName')}
      </p>
      <Button onClick={onOpen}>{t('journal.coverOpen')}</Button>
    </div>
  )
}

function Contents({
  entries,
  ready,
  onGo,
}: {
  entries: readonly JournalPage[]
  ready: boolean
  onGo: (index: number) => void
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const hits = searchPages(entries, query)
  return (
    <div className="space-y-5">
      <h2 className="font-hand text-3xl font-bold">{t('journal.contents')}</h2>
      {ready &&
        SECTIONS.map((s) => {
          const list = entries.filter((p) => p.section === s)
          const n = list.filter((p) => p.found).length
          const first = entries.findIndex((p) => p.section === s)
          return (
            <div key={s} className="space-y-1">
              <button
                type="button"
                className="flex min-h-11 w-full items-baseline justify-between font-hand text-xl font-bold underline-offset-4 hover:underline"
                onClick={() => onGo(first)}
              >
                {t(`labbook.tab_${s}`)}
                <span className="font-sans text-sm text-ink-soft tabular-nums">
                  {n}/{list.length}
                </span>
              </button>
              <Progress
                value={list.length ? (n / list.length) * 100 : 0}
                tone="sun"
                label={t(`labbook.tab_${s}`)}
              />
            </div>
          )
        })}
      <label className="relative block">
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
          className="min-h-11 w-full rounded-xl border border-line bg-surface/80 py-2 pr-3 pl-9 text-sm"
        />
      </label>
      {query.trim() && (
        <div className="space-y-1">
          <p className="text-sm text-ink-soft" role="status">
            {hits.length ? t('journal.results', { n: hits.length }) : t('labbook.none')}
          </p>
          <ul className="space-y-1">
            {hits.slice(0, 8).map((p) => (
              <li key={p.key}>
                <button
                  type="button"
                  className="min-h-11 text-left font-semibold underline underline-offset-4"
                  aria-label={t('journal.goTo', { title: p.title })}
                  onClick={() => onGo(entries.indexOf(p))}
                >
                  {p.title}
                  {!p.found && (
                    <span className="ml-2 text-xs text-ink-soft">({t('journal.locked')})</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Notes page={GENERAL_NOTES} />
    </div>
  )
}

function Sketch({ page }: { page: JournalPage }) {
  return (
    <div className="journal-sketch relative grid size-24 shrink-0 place-items-center rounded-md bg-white/90 shadow-sm">
      <span aria-hidden className="journal-tape" />
      {page.icon.material ? (
        <MaterialIcon id={page.icon.material} className="size-16" />
      ) : (
        <Sparkles className="size-10 text-sun-600" aria-hidden />
      )}
    </div>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <h3 className="font-hand text-lg font-bold">{title}</h3>
      <div className="text-sm leading-relaxed">{children}</div>
    </div>
  )
}

function Entry({ page, locale }: { page: JournalPage; locale: string }) {
  const { t } = useTranslation()
  if (!page.found) {
    return (
      <div className="journal-locked flex h-full flex-col gap-4" data-locked>
        <h2 className="font-hand text-3xl font-bold text-ink-soft">{page.title}</h2>
        <div
          aria-hidden
          className="grid size-24 place-items-center rounded-md border-2 border-dashed border-ink-muted font-hand text-4xl text-ink-muted"
        >
          ?
        </div>
        <p className="font-hand text-lg text-ink-soft">{t('journal.locked')}</p>
        {page.hint && <p className="font-hand text-lg text-ink-soft">{page.hint}</p>}
      </div>
    )
  }
  const date = page.at
    ? new Intl.DateTimeFormat(locale === 'fil' ? 'fil-PH' : 'en-PH', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(page.at)
    : null
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-4">
        <Sketch page={page} />
        <div className="min-w-0 space-y-1">
          <h2 className="font-hand text-3xl font-bold break-words">{page.title}</h2>
          {date && (
            <p className="text-sm text-ink-soft">
              {t(page.section === 'lessons' ? 'journal.firstStarted' : 'journal.firstFound', {
                date,
              })}
            </p>
          )}
          {page.how.length > 0 && (
            <p className="text-sm text-ink-soft">
              {t('journal.how', { how: page.how.join(', ') })}
            </p>
          )}
        </div>
      </div>
      {page.about && <Block title={t('journal.about')}>{page.about}</Block>}
      {page.usedIn.length > 0 && (
        <Block title={t('journal.usedIn')}>
          <ul className="list-disc pl-5">
            {page.usedIn.map((l) => (
              <li key={l.id}>
                <Link className="underline underline-offset-4" to={`/lessons/${l.id}`}>
                  {l.title}
                </Link>
              </li>
            ))}
          </ul>
        </Block>
      )}
      {page.saw.length > 0 && (
        <Block title={t('journal.saw')}>
          <ul className="list-disc pl-5">
            {page.saw.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </Block>
      )}
      {page.safety.length > 0 && (
        <Block title={t('journal.safety')}>
          <ul className="space-y-1">
            {page.safety.map((s) => (
              <li key={s} className="flex gap-2">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
                {s}
              </li>
            ))}
          </ul>
        </Block>
      )}
      {page.fact && (
        <Block
          title={t(
            page.section === 'lessons'
              ? 'journal.learned'
              : page.section === 'tools'
                ? 'journal.howTo'
                : 'journal.fact',
          )}
        >
          {page.fact}
        </Block>
      )}
      <Notes page={page.key} />
      {page.section === 'lessons' && (
        <Link
          to={`/lessons/${page.id}`}
          className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
        >
          {t('labbook.replay', { title: page.title })}
        </Link>
      )}
    </div>
  )
}
