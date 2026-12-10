/**
 * The Lab Book as a paper journal (P8-301 to P8-305, docs/plans/lab-book-journal.md), in
 * builds with VITE_FEATURE_LAB_JOURNAL on; today's Lab Book page shows otherwise. A cover,
 * a contents page with search and progress, index ribbons for the three sections, and one
 * page per material, lesson and tool. Pages turn with a swipe, the arrow keys, Page Up and
 * Page Down, or the buttons; with reduced motion they cross-fade. It opens on the contents;
 * on a wide screen held sideways the contents stay on the left and the right page turns
 * (board F9). Search is a sheet; on a laptop the assistant docks beside the book.
 * Everything is worked out from what this device already keeps.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  BookOpen,
  MessageCircleQuestion,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  List,
  ScanLine,
  Search,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react'
import { MaterialIcon } from '@/components/MaterialIcon'
import { Button, ButtonLink } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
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
  type JournalPage,
  type Section,
} from './journal'
import { LabAssistant } from './LabAssistant'
import { GENERAL_NOTES, useLabNotes } from './notes'

/** Whether a media query matches, kept up to date. */
function useMedia(query: string): boolean {
  const [on, setOn] = useState(() =>
    typeof matchMedia === 'undefined' ? false : matchMedia(query).matches,
  )
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return
    const m = matchMedia(query)
    const change = () => setOn(m.matches)
    change()
    m.addEventListener('change', change)
    return () => m.removeEventListener('change', change)
  }, [query])
  return on
}

type Leaf = { kind: 'cover' } | { kind: 'contents' } | { kind: 'entry'; page: JournalPage }
type Tab = 'contents' | Section

const TAB_ICONS: Record<Tab, typeof List> = {
  contents: List,
  materials: FlaskConical,
  lessons: BookOpen,
  tools: Wrench,
}

const TAB_LABEL: Record<Tab, string> = {
  contents: 'journal.contents',
  materials: 'labbook.tab_materials',
  lessons: 'labbook.tab_lessons',
  tools: 'labbook.tab_tools',
}

/** A section's colour and its soft tint, for the tab, ring, sketch and bookmark. */
function secVars(s: Tab): CSSProperties {
  return { '--sec': `var(--sec-${s})`, '--sec-tint': `var(--sec-${s}-tint)` } as CSSProperties
}

/** The first leaf that is a page (the cover is 0, the contents 1). */
const FIRST_ENTRY = 2

export function LabJournal() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const groupName = useSettings((s) => s.groupName).trim()
  const { almanac: found, labBook: book, ready } = useChallenge()
  const { sessions, events } = useChallengeData()
  const group = useCurrentGroup()
  // Two pages side by side only on a wide screen held sideways (board F9): a 1024 tablet in
  // portrait keeps one readable page.
  const spread = useMedia('(min-width: 1024px) and (orientation: landscape)')
  // On a laptop the assistant sits beside the book, so the page it talks about stays readable.
  const docked = useMedia('(min-width: 1280px) and (pointer: fine)')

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
  const [searching, setSearching] = useState(false)

  const leaves: Leaf[] = useMemo(
    () => [
      { kind: 'cover' },
      { kind: 'contents' },
      ...entries.map((page) => ({ kind: 'entry' as const, page })),
    ],
    [entries],
  )
  const last = leaves.length - 1
  // The book opens on its contents (board F9). On a spread the contents stay on the left and
  // the right-hand page turns.
  const lowest = spread ? Math.min(FIRST_ENTRY, last) : 0
  const [want, setWant] = useState(1)
  const at = Math.max(lowest, Math.min(want, last))
  // No turn on the first page shown: only a page turned by the group animates.
  const [dir, setDir] = useState<1 | -1 | 0>(0)
  const go = (i: number) => {
    const next = Math.max(lowest, Math.min(last, i))
    setDir(next >= at ? 1 : -1)
    setWant(next)
  }
  const turn = (by: 1 | -1) => go(at + by)
  const pageOf = (i: number) => FIRST_ENTRY + i
  const firstOf = (s: Section) => pageOf(entries.findIndex((p) => p.section === s))
  const leaf = leaves[at]
  const current: Tab = leaf?.kind === 'entry' ? leaf.page.section : 'contents'
  const tabs: Tab[] = spread ? [...SECTIONS] : ['contents', ...SECTIONS]
  const openTab = (tab: Tab) => go(tab === 'contents' ? 1 : firstOf(tab))

  // Arrow keys and Page Up/Down turn pages, unless typing, on the tabs, or while search or
  // the assistant is open (L1: the page behind never turns).
  const covered = searching || (assistant && !docked)
  useEffect(() => {
    if (covered) return
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el?.closest('input, textarea, [role="tablist"], [data-lab-assistant]')) return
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
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const pageBody = (l: Leaf | undefined, n: number) =>
    !l ? null : l.kind === 'cover' ? (
      <Cover name={groupName} onOpen={() => go(1)} />
    ) : l.kind === 'contents' ? (
      <Contents entries={entries} ready={ready} onGo={(i) => go(pageOf(i))} />
    ) : (
      <Entry page={l.page} locale={locale} n={n} />
    )

  return (
    <div className="journal-shell flex gap-6">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mb-2 flex min-h-12 items-center justify-between gap-3">
          <h1 className="font-display text-[1.65rem] leading-none font-extrabold sm:text-3xl">
            {t('labbook.title')}
          </h1>
          <div className="flex shrink-0 gap-2">
            <ToolButton
              icon={Search}
              label={t('labbook.search')}
              short={t('journal.searchShort')}
              onClick={() => setSearching(true)}
            />
            <ToolButton
              icon={MessageCircleQuestion}
              label={t('labAssistant.open')}
              short={t('journal.assistantShort')}
              pressed={docked ? assistant : undefined}
              onClick={() => setAssistant((v) => !v)}
            />
          </div>
        </div>

        <div
          role="tablist"
          aria-label={t('journal.sections')}
          className="relative z-[2] flex items-end px-1 sm:px-4"
        >
          {tabs.map((s, i) => {
            const on = current === s
            const Icon = TAB_ICONS[s]
            return (
              <button
                key={s}
                ref={(el) => {
                  tabRefs.current[i] = el
                }}
                type="button"
                role="tab"
                aria-selected={on}
                tabIndex={on || (!tabs.includes(current) && i === 0) ? 0 : -1}
                onClick={() => openTab(s)}
                onKeyDown={(e) => {
                  const j = radioKeyTarget(e.key, i, tabs.length)
                  if (j < 0) return
                  e.preventDefault()
                  openTab(tabs[j])
                  tabRefs.current[j]?.focus()
                }}
                style={secVars(s)}
                className={cn('journal-tab', on && 'journal-tab-on', i > 0 && 'ms-0.5 sm:ms-1')}
              >
                <Icon className="journal-tab-icon size-3.5 shrink-0 sm:size-[18px]" aria-hidden />
                <span className="whitespace-nowrap">{t(TAB_LABEL[s])}</span>
              </button>
            )
          })}
        </div>

        <div
          data-testid="journal"
          aria-roledescription="book"
          aria-label={t('labbook.title')}
          className={cn('journal journal-book', spread ? 'grid grid-cols-2' : 'flex')}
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
          {spread && (
            <section
              data-testid="journal-page"
              data-page={1}
              aria-label={t('journal.pageOf', { n: 2, total: leaves.length })}
              className="journal-page journal-left"
            >
              {pageBody(leaves[1], 2)}
            </section>
          )}
          <section
            key={at}
            data-testid="journal-page"
            data-page={at}
            aria-label={t('journal.pageOf', { n: at + 1, total: leaves.length })}
            className={cn(
              'journal-page min-w-0 flex-1',
              dir === 1 && 'journal-turn-next',
              dir === -1 && 'journal-turn-prev',
              spread && 'journal-right',
            )}
          >
            {leaf?.kind === 'entry' && (
              <span aria-hidden className="journal-mark" style={secVars(leaf.page.section)} />
            )}
            {pageBody(leaf, at + 1)}
          </section>
        </div>

        {/* One line at every size: Previous · 12 / 76 · Next. */}
        <div className="flex items-center justify-between gap-2 pt-3">
          <Button
            variant="outline"
            onClick={() => turn(-1)}
            disabled={at <= lowest}
            aria-label={t('journal.prev')}
          >
            <ChevronLeft className="size-5" aria-hidden />
            <span aria-hidden className="max-[359px]:sr-only">
              {t('journal.prevShort')}
            </span>
          </Button>
          <p className="font-mono text-[15px] tabular-nums" aria-live="polite">
            <span aria-hidden>
              {at + 1} / {leaves.length}
            </span>
            <span className="sr-only">
              {t('journal.pageOf', { n: at + 1, total: leaves.length })}
            </span>
          </p>
          <Button
            variant="outline"
            onClick={() => turn(1)}
            disabled={at >= last}
            aria-label={t('journal.next')}
          >
            <span aria-hidden className="max-[359px]:sr-only">
              {t('journal.nextShort')}
            </span>
            <ChevronRight className="size-5" aria-hidden />
          </Button>
        </div>
      </div>

      {assistant && (
        <LabAssistant
          open
          docked={docked}
          onClose={() => setAssistant(false)}
          pages={entries}
          reflections={reflections}
          privateWords={privateWords}
        />
      )}
      <SearchSheet
        open={searching}
        onClose={() => setSearching(false)}
        entries={entries}
        onGo={(i) => {
          setSearching(false)
          go(pageOf(i))
        }}
      />
    </div>
  )
}

/** Search and the assistant: 48 px pills above the book, icon-only on a phone. */
function ToolButton({
  icon: Icon,
  label,
  short,
  pressed,
  onClick,
}: {
  icon: typeof Search
  label: string
  short: string
  pressed?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      className={cn(
        'inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-full border-[1.5px] border-ink/15 bg-surface px-3 font-extrabold outline-offset-2 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-focus sm:ps-3 sm:pe-4',
        pressed && 'bg-tint-sky',
      )}
    >
      <Icon className="size-[22px] shrink-0" aria-hidden />
      <span aria-hidden className="max-sm:hidden">
        {short}
      </span>
    </button>
  )
}

/** Search opens as a sheet (board F9); the book behind stays still while it is open. */
function SearchSheet({
  open,
  onClose,
  entries,
  onGo,
}: {
  open: boolean
  onClose: () => void
  entries: readonly JournalPage[]
  onGo: (index: number) => void
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!open) return
    // After the sheet has focused its first control.
    const id = requestAnimationFrame(() => input.current?.focus())
    return () => cancelAnimationFrame(id)
  }, [open])
  const hits = searchPages(entries, query)
  return (
    <Sheet open={open} onClose={onClose} title={t('labbook.search')}>
      <div className="space-y-3">
        <label className="relative block">
          <span className="sr-only">{t('labbook.search')}</span>
          <Search
            className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-ink-soft"
            aria-hidden
          />
          <input
            ref={input}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('labbook.search')}
            className="min-h-13 w-full rounded-full border-[1.5px] border-ink/15 bg-surface py-2 ps-11 pe-4 text-base"
          />
        </label>
        {query.trim() && (
          <>
            <p
              className="font-mono text-xs tracking-[0.06em] text-ink-soft uppercase"
              role="status"
            >
              {hits.length ? t('journal.results', { n: hits.length }) : t('labbook.none')}
            </p>
            <ul className="space-y-2">
              {hits.slice(0, 12).map((p) => (
                <li key={p.key}>
                  <button
                    type="button"
                    aria-label={t('journal.goTo', { title: p.title })}
                    onClick={() => onGo(entries.indexOf(p))}
                    className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-[1.5px] border-ink/15 bg-surface px-3 py-1.5 text-start hover:bg-surface-2"
                  >
                    <PageIcon page={p} className="size-9" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-extrabold">{p.title}</span>
                      <span className="font-mono text-xs tracking-[0.04em] text-ink-soft uppercase">
                        {t(TAB_LABEL[p.section])} ·{' '}
                        {t('journal.pageNo', { n: FIRST_ENTRY + entries.indexOf(p) + 1 })} ·{' '}
                        {p.found ? t('journal.foundShort') : t('journal.locked')}
                      </span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-accent-ink" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Sheet>
  )
}

function PageIcon({ page, className }: { page: JournalPage; className?: string }) {
  return page.icon.material ? (
    <MaterialIcon id={page.icon.material} className={cn('shrink-0', className)} />
  ) : (
    <MaterialIcon className={cn('shrink-0', className)} />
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
            className="relative rounded-xl bg-sun-50 p-2 pe-12 font-hand text-lg text-accent-ink dark:bg-sun-950/40"
          >
            {n.question && <p className="text-ink-soft">{n.question}</p>}
            <p>{n.text}</p>
            <button
              type="button"
              className="absolute end-0 top-0 grid size-12 place-items-center text-ink-soft"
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
      <h2 className="font-hand text-4xl font-bold">{t('journal.coverTitle')}</h2>
      {/* The name on this device only: it is never sent anywhere. */}
      <p className="font-hand text-2xl">
        {name ? t('journal.coverOf', { name }) : t('journal.coverNoName')}
      </p>
      <Button onClick={onOpen}>{t('journal.coverOpen')}</Button>
    </div>
  )
}

/** A section's progress as a ring: a soft track, an arc in the section colour, the share inside. */
function Ring({ n, total, section }: { n: number; total: number; section: Section }) {
  const { t } = useTranslation()
  const r = 20
  const c = 2 * Math.PI * r
  const pct = total ? Math.round((100 * n) / total) : 0
  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-label={t('journal.ringLabel', { n, total })}
      className="size-12 shrink-0"
      style={secVars(section)}
    >
      <circle cx="24" cy="24" r={r} fill="none" stroke="var(--sec-tint)" strokeWidth="6" />
      {n > 0 && (
        <circle
          cx="24"
          cy="24"
          r={r}
          fill="none"
          stroke="var(--sec)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${(c * n) / total} ${c}`}
          transform="rotate(-90 24 24)"
        />
      )}
      <text
        x="24"
        y="28.5"
        textAnchor="middle"
        className="fill-current font-mono text-[12px] font-bold"
      >
        {pct}%
      </text>
    </svg>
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
  const foundAll = entries.filter((p) => p.found).length
  const recent = entries
    .filter((p) => p.found && p.at)
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
    .slice(0, 3)
  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-display text-[1.75rem] leading-none font-extrabold">
          {t('journal.contents')}
        </h2>
        {ready && (
          <p className="font-mono text-xs tracking-[0.06em] text-ink-soft uppercase">
            {t('journal.pagesFound', { n: foundAll, total: entries.length })}
          </p>
        )}
      </div>
      {ready && (
        <div className="space-y-2">
          {SECTIONS.map((s) => {
            const list = entries.filter((p) => p.section === s)
            const n = list.filter((p) => p.found).length
            const first = entries.findIndex((p) => p.section === s)
            const name = t(TAB_LABEL[s])
            return (
              <button
                key={s}
                type="button"
                aria-label={t('journal.sectionGo', { name, n, total: list.length })}
                onClick={() => onGo(first)}
                style={secVars(s)}
                className="flex min-h-15 w-full items-center gap-3 rounded-2xl border-[1.5px] border-ink/15 bg-surface py-1.5 ps-1.5 pe-2.5 text-start hover:bg-surface-2"
              >
                <Ring n={n} total={list.length} section={s} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2">
                    <span aria-hidden className="size-2.5 shrink-0 rounded-[3px] bg-[var(--sec)]" />
                    <span className="font-display text-lg leading-tight font-extrabold">
                      {name}
                    </span>
                  </span>
                  <span className="text-sm text-ink-soft">
                    {n === 0
                      ? t('journal.sectionEmpty')
                      : n === list.length
                        ? t('journal.sectionAll', { total: list.length })
                        : t('journal.sectionFound', {
                            n,
                            total: list.length,
                            left: list.length - n,
                          })}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-accent-ink" aria-hidden />
              </button>
            )
          })}
        </div>
      )}
      {ready && foundAll === 0 && (
        <div className="space-y-2 rounded-2xl border-[1.5px] border-dashed border-ink/25 bg-surface p-3.5">
          <p className="text-lg font-extrabold">{t('journal.emptyTitle')}</p>
          <p className="text-ink-soft">{t('journal.emptyBody')}</p>
          <ButtonLink to="/finder" variant="secondary">
            <ScanLine className="size-5" aria-hidden />
            {t('journal.emptyScan')}
          </ButtonLink>
        </div>
      )}
      {recent.length > 0 && (
        <div className="space-y-2">
          <p className="font-mono text-xs font-bold tracking-[0.08em] text-ink-soft uppercase">
            {t('journal.justFound')}
          </p>
          <ul className="flex flex-wrap gap-2">
            {recent.map((p) => (
              <li key={p.key}>
                <button
                  type="button"
                  aria-label={t('journal.goTo', { title: p.title })}
                  onClick={() => onGo(entries.indexOf(p))}
                  className="flex min-h-12 items-center gap-2 rounded-full border-[1.5px] border-ink/15 bg-surface py-1 ps-1.5 pe-3 text-start text-sm font-extrabold hover:bg-surface-2"
                >
                  <PageIcon page={p} className="size-8" />
                  {p.title}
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
    <div
      style={secVars(page.section)}
      className={cn(
        'grid size-22 shrink-0 -rotate-2 place-items-center rounded-2xl border-[1.5px] border-ink/15',
        page.found ? 'bg-[var(--sec-tint)]' : 'border-dashed bg-transparent',
      )}
    >
      {page.found ? (
        <PageIcon page={page} className="size-15" />
      ) : (
        <span aria-hidden className="font-hand text-4xl text-ink-soft">
          ?
        </span>
      )}
    </div>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <h3 className="font-mono text-xs font-bold tracking-[0.08em] text-ink-soft uppercase">
        {title}
      </h3>
      <div className="text-base leading-relaxed">{children}</div>
    </div>
  )
}

function Entry({ page, locale, n }: { page: JournalPage; locale: string; n: number }) {
  const { t } = useTranslation()
  const pageNo = (
    <p className="text-end font-mono text-[13px] text-ink-soft" aria-hidden>
      {t('journal.pageNo', { n })}
    </p>
  )
  if (!page.found) {
    return (
      <div className="journal-locked flex flex-col gap-3" data-locked>
        <div className="flex items-center gap-4 pe-8">
          <Sketch page={page} />
          <h2 className="min-w-0 font-display text-[1.75rem] leading-tight font-extrabold break-words text-ink-soft">
            {page.title}
          </h2>
        </div>
        <p className="font-hand text-xl text-ink-soft">{t('journal.locked')}</p>
        {page.hint && <p className="font-hand text-lg text-ink-soft">{page.hint}</p>}
        {pageNo}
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
      <div className="flex items-center gap-4 pe-8">
        <Sketch page={page} />
        <div className="min-w-0 space-y-1">
          <h2 className="font-display text-[1.75rem] leading-[1.05] font-extrabold break-words">
            {page.title}
          </h2>
          {date && (
            <p className="journal-stamp font-mono text-xs tracking-[0.04em] uppercase">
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
      {page.about && <p className="font-hand text-lg leading-normal">{page.about}</p>}
      {page.saw.length > 0 && (
        <div className="rounded-2xl border-[1.5px] border-ink/15 bg-surface p-3">
          <Block title={t('journal.saw')}>
            <ul className="list-disc ps-5">
              {page.saw.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </Block>
        </div>
      )}
      {page.usedIn.length > 0 && (
        <Block title={t('journal.usedIn')}>
          <ul className="list-disc ps-5">
            {page.usedIn.map((l) => (
              <li key={l.id}>
                <Link
                  className="text-accent-ink underline underline-offset-4"
                  to={`/lessons/${l.id}`}
                >
                  {l.title}
                </Link>
              </li>
            ))}
          </ul>
        </Block>
      )}
      {page.safety.length > 0 && (
        <Block title={t('journal.safety')}>
          <ul className="space-y-1">
            {page.safety.map((s) => (
              <li key={s} className="flex gap-2">
                <ShieldAlert className="mt-1 size-4 shrink-0 text-danger" aria-hidden />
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
          className="inline-flex min-h-12 items-center font-semibold text-accent-ink underline underline-offset-4"
        >
          {t('labbook.replay', { title: page.title })}
        </Link>
      )}
      {pageNo}
    </div>
  )
}
