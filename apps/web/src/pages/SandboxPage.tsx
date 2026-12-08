/**
 * Sandbox mode (P8-63–79, docs/plans/sandbox-mode.md): a free-play lab with no lesson and
 * no steps. Students put any material on the bench, pour, mix and knock things over;
 * every pour goes through the hazard gate and then the rules engine, and the AI Lab
 * Guide only offers help once it can tell what they are trying to do.
 * Routed only when VITE_FEATURE_SANDBOX is on (the default; `false` drops it from the build).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { ChevronLeft, Trash2, X } from 'lucide-react'
import { NotFoundCard } from '@/components/NotFoundCard'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { catalog, catalogById, materialById, tr } from '@/content'
import type { Dir, Knock } from '@/features/bench/motion'
import type { ComboWarning } from '@/features/rules/hazards'
import { savedAdultAnswer, saveAdultAnswer, type AdultAnswer } from '@/features/lesson/adult'
import { AdultQuestion } from '@/features/sandbox/AdultQuestion'
import {
  addSource,
  addFromScan,
  addVessel,
  roomForScan,
  clearBench,
  sawOnTable,
  startSandbox,
  knockSandbox,
  pourSandbox,
  removeItem,
  standUpSandbox,
  type SandboxKind,
  type SandboxState,
} from '@/features/sandbox/bench'
import type { ScanOffer } from '@/features/bench/scanToBench'
import {
  cardFor,
  sandboxAdult,
  sandboxCandidates,
  sandboxLessons,
  sandboxShelf,
  sandboxTable,
} from '@/features/sandbox/data'
import { guessExperiment, type Guess } from '@/features/sandbox/guess'
import { freeStep, guideLesson, logLines } from '@/features/sandbox/guide'
import { SandboxGuide } from '@/features/sandbox/SandboxGuide'
import { useSandboxSession } from '@/features/sandbox/useSandboxSession'
import { AiTeacherPanel, nextOfflineHint } from '@/features/ai/AiTeacherPanel'
import { buildPayload, type TutorTurn } from '@/features/ai/context'
import { voiceAllowed } from '@/features/lesson/voice'
import { MaterialCardSheet } from '@/features/sandbox/MaterialCardSheet'
import { adultAccess, SANDBOX_ADULT_KEY } from '@/features/sandbox/safety'
import { cardIdOf, SandboxShelf } from '@/features/sandbox/SandboxShelf'
import type { ShelfEntry } from '@/features/sandbox/shelf'
import { RealReporter } from '@/features/sandbox/RealReporter'
import { hazardLiquid } from '@/features/sandbox/table'
import { useFinderStore } from '@/features/finder/store'
import { StopCard } from '@/features/sandbox/StopCard'
import { TableScan } from '@/features/sandbox/TableScan'
import { Bench } from '@/features/virtual/Bench'
import { benchVessels } from '@/features/virtual/benchModel'
import type { BenchEvent, BenchSource, PourResult } from '@/features/virtual/bench-shared'
import type { PourVia } from '@/features/bench/interaction'
import { useAuth } from '@/lib/auth'
import { useSettings } from '@/lib/settings'

const KINDS: readonly SandboxKind[] = ['virtual', 'real', 'mixed']

export function SandboxPage() {
  const { kind: param } = useParams()
  const kind = KINDS.find((k) => k === param)
  const { t } = useTranslation()
  if (!kind) return <NotFoundCard message={t('sandbox.notFound')} />
  return <SandboxLab key={kind} kind={kind} />
}

function SandboxLab({ kind }: { kind: SandboxKind }) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const teacherSupervision = useSettings((s) => s.teacherSupervision)
  const classId = useAuth((s) => s.classId)
  const [state, setState] = useState<SandboxState>(() => startSandbox(kind))
  const [have, setHave] = useState<ReadonlySet<string>>(() => new Set())
  const nearby = useFinderStore((s) => s.nearby)
  const hintLevel = useSettings((s) => s.hintLevel)
  const deviceVoice = useSettings((s) => s.voice)
  const [aiOpen, setAiOpen] = useState(false)
  const [hintsUsed, setHintsUsed] = useState(0)
  const [later, setLater] = useState<string | null>(null)
  const [guideOff, setGuideOff] = useState(() => readGuideOff())
  const [adult, setAdult] = useState<AdultAnswer | null>(() => savedAdultAnswer(SANDBOX_ADULT_KEY))
  const [card, setCard] = useState<string | null>(null)
  const [stop, setStop] = useState<{ warning?: ComboWarning; keepAlone?: boolean } | null>(null)
  const [notice, setNotice] = useState('')
  const [event, setEvent] = useState<BenchEvent | null>(null)
  const [overlay, setOverlay] = useState(false)
  const seq = useRef(0)
  // The latest state, so two quick pours never both start from the same contents.
  const latest = useRef(state)
  latest.current = state
  const commit = (next: SandboxState) => {
    latest.current = next
    setState(next)
  }

  // What the group has on its table (Real lab and Mixed) counts as explored.
  const onHave = useCallback((ids: ReadonlySet<string>) => {
    setHave(ids)
    const next = sawOnTable(latest.current, ids)
    if (next !== latest.current) {
      latest.current = next
      setState(next)
    }
  }, [])

  // Scanned containers onto the bench (P8-185): Real lab and Mixed.
  const scanBench = {
    room: roomForScan(state),
    onAdd: (items: ScanOffer[]) => {
      const { state: next, added } = addFromScan(latest.current, items)
      if (added) commit(next)
      return added
    },
  }

  // What the student seems to be trying (on the device, from the log only).
  const guess = useMemo(
    () => guessExperiment(state.log, sandboxCandidates, sandboxLessons, sandboxTable),
    [state.log],
  )
  useEffect(() => {
    if (!guess || latest.current.found.includes(guess.experimentId)) return
    commit({ ...latest.current, found: [...latest.current.found, guess.experimentId] })
  }, [guess])

  // Saved locally and synced like a lesson session (P8-74).
  useSandboxSession(state)

  const access = adultAccess({ inClass: !!classId, teacherSupervision, answer: adult })
  const blockedReason = (e: ShelfEntry) => {
    const id = cardIdOf(e)
    return id && sandboxAdult.has(id) && access !== 'allowed' ? t('sandbox.adultBlocked') : null
  }
  const onBench = (e: ShelfEntry) => e.kind === 'liquid' && state.sources.includes(e.liquid)

  function put(e: ShelfEntry) {
    if (blockedReason(e)) return
    const s = latest.current
    const next =
      e.kind === 'vessel'
        ? addVessel(s, e.item, !!e.balloon)
        : e.kind === 'liquid'
          ? addSource(s, e.liquid)
          : null
    if (next) {
      commit(next)
      setNotice('')
    } else if (e.kind !== 'look') setNotice(t('sandbox.benchFull'))
  }

  const nameOfVessel = (id: string) => tr(state.vessels[id]?.label, locale)
  const liquidName = (liquid: string) => tr(sandboxTable.liquids.get(liquid)?.name, locale)

  function onPour(source: string, vessel: string, via?: PourVia): PourResult {
    const r = pourSandbox(latest.current, sandboxTable, source, vessel)
    commit(r.state)
    if (!r.ok) {
      if (r.reason === 'never_mix') setStop({ warning: r.warning })
      else if (r.reason === 'keep_alone') setStop({ keepAlone: true })
      return {
        ok: false,
        reason: r.reason === 'never_mix' || r.reason === 'keep_alone' ? 'blocked' : r.reason,
      }
    }
    setStop(null)
    setEvent({ ...r.event, seq: ++seq.current, via })
    setNotice(
      r.nothing
        ? t('sandbox.nothingVisible')
        : r.event.state
          ? t('sandbox.result', { vessel: nameOfVessel(vessel), state: liquidName(r.event.state) })
          : '',
    )
    return { ok: true }
  }

  function onKnock(vessel: string, k: Exclude<Knock, 'none'>, dir: Dir) {
    if (k === 'tip') commit(knockSandbox(latest.current, vessel, dir))
  }

  const vessels = useMemo(
    () => benchVessels({ vessels: state.vessels }, state.contents, sandboxTable.liquids, locale),
    [state.vessels, state.contents, locale],
  )
  const sources: BenchSource[] = state.sources.map((liquid) => {
    const src = sandboxTable.sources[liquid]
    const mat = src.materialId ? materialById.get(src.materialId) : undefined
    const entry = sandboxShelf.find((e) => e.kind === 'liquid' && e.liquid === liquid)
    return {
      id: liquid,
      label: liquidName(liquid),
      icon: entry?.icon ?? mat?.icon,
      item: src.item,
      liquid: sandboxTable.liquids.get(liquid) ?? null,
      pourMl: src.pourMl,
    }
  })
  const ready = vessels.length > 0 && sources.length > 0
  // Liquids the group can report pouring for real: on its table, adult rule respected.
  const reportable = Object.values(sandboxTable.sources)
    .filter((src) => !src.hazardId && !!src.materialId && have.has(src.materialId))
    .filter((src) => access === 'allowed' || !sandboxAdult.has(src.materialId!))
    .map((src) => src.liquid)
    // Household chemicals the group says are nearby (Finder safety card): a report of
    // pouring one gets the stop warning before it is recorded.
    .concat(nearby.map(hazardLiquid))
  const reporter = (
    <RealReporter
      state={state}
      table={sandboxTable}
      liquids={reportable}
      locale={locale}
      commit={commit}
    />
  )
  const foundLine = state.found.length > 0 && (
    <p className="text-sm font-semibold">
      {t('sandbox.found', {
        list: state.found.map((id) => tr(catalogById.get(id)?.title, locale)).join(', '),
      })}
    </p>
  )
  const explored = state.explored.length > 0 && (
    <p className="text-sm text-ink-muted">
      {t('sandbox.explored', {
        list: state.explored
          .map((id) => tr(cardFor(id)?.name, locale))
          .filter(Boolean)
          .join(', '),
      })}
    </p>
  )

  const guessLesson = guess?.lessonId
    ? sandboxLessons.find((l) => l.id === guess.lessonId)
    : undefined
  const step = freeStep(guess, guessLesson)
  const guide =
    guess && !guideOff && later !== guess.experimentId ? (
      <SandboxGuide
        title={tr(catalogById.get(guess.experimentId)?.title, locale)}
        hint={nextOfflineHint(step, locale, undefined, 0)}
        next={nextText(guess, locale, t)}
        lessonId={guess.lessonId}
        onAsk={() => setAiOpen(true)}
        onLater={() => setLater(guess.experimentId)}
        onNever={() => {
          saveGuideOff()
          setGuideOff(true)
        }}
      />
    ) : null
  const voice = voiceAllowed({
    lessonAllows: guessLesson?.aiTeacher.allowVoice ?? false,
    deviceVoice,
  })

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={t('sandbox.title')}
        title={t(`sandbox.kind_${kind}`)}
        subtitle={t('sandbox.subtitle')}
        actions={
          <Link
            to="/sandbox"
            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent-ink underline"
          >
            <ChevronLeft className="size-4" aria-hidden /> {t('sandbox.back')}
          </Link>
        }
      />
      {access === 'ask' && sandboxAdult.size > 0 && (
        <AdultQuestion
          answer={adult}
          onAnswer={(a) => {
            saveAdultAnswer(SANDBOX_ADULT_KEY, a)
            setAdult(a)
          }}
        />
      )}
      {kind === 'real' ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(18rem,26rem)_1fr]">
          <TableScan
            locale={locale}
            title={t('sandbox.realTable')}
            onHave={onHave}
            bench={scanBench}
          />
          <Card className="h-fit space-y-4 p-4">
            {guide}
            {reporter}
            {explored}
            {foundLine}
          </Card>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(18rem,24rem)_1fr]">
          <Card className="h-fit max-h-[60vh] overflow-y-auto p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]">
            {kind === 'mixed' && (
              <details open className="mb-4">
                <summary className="cursor-pointer py-2 font-bold">
                  {t('sandbox.realTable')}
                </summary>
                <TableScan
                  locale={locale}
                  title={t('sandbox.realTable')}
                  onHave={onHave}
                  bench={scanBench}
                />
              </details>
            )}
            <SandboxShelf
              entries={sandboxShelf}
              locale={locale}
              onPut={put}
              onWhat={setCard}
              blockedReason={blockedReason}
              onBench={onBench}
              have={kind === 'mixed' ? have : undefined}
            />
          </Card>
          <div className="min-w-0 space-y-4">
            {guide}
            <StopCard
              warning={stop?.warning}
              keepAlone={stop?.keepAlone}
              blocked
              locale={locale}
              onDismiss={() => setStop(null)}
            />
            <section aria-labelledby="sandbox-bench-h" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="sandbox-bench-h" className="text-lg font-bold">
                  {t('sandbox.bench')}
                </h2>
                {(vessels.length > 0 || sources.length > 0) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => commit(clearBench(latest.current))}
                  >
                    <Trash2 className="size-4" aria-hidden /> {t('sandbox.clear')}
                  </Button>
                )}
              </div>
              <BenchItems
                state={state}
                liquidName={liquidName}
                nameOfVessel={nameOfVessel}
                onRemove={(id) => commit(removeItem(latest.current, id))}
              />
              {ready ? (
                <Bench
                  stepId="sandbox"
                  vessels={vessels}
                  sources={sources}
                  event={event}
                  onPour={onPour}
                  onKnock={onKnock}
                  onStandUp={(v) => commit(standUpSandbox(latest.current, v))}
                  cameraOverlay={overlay}
                  onCameraOverlayChange={setOverlay}
                />
              ) : (
                <p className="rounded-2xl border-2 border-dashed border-line p-6 text-center text-ink-muted">
                  {!vessels.length && !sources.length
                    ? t('sandbox.emptyBench')
                    : !vessels.length
                      ? t('sandbox.needVessel')
                      : t('sandbox.needSource')}
                </p>
              )}
              <p aria-live="polite" role="status" className="min-h-6 text-sm font-semibold">
                {notice}
              </p>
            </section>
            {kind === 'mixed' && vessels.length > 0 && reporter}
            {explored}
            {foundLine}
          </div>
        </div>
      )}
      <AiTeacherPanel
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        step={step}
        allowVoice={voice.talk}
        readAloud={voice.readAloud}
        hintsUsed={hintsUsed}
        hintLevel={hintLevel}
        replyLocale={locale}
        checkFailing={false}
        onAsked={(_q, countsAsHint) => {
          if (countsAsHint) setHintsUsed((n) => n + 1)
        }}
        buildPayload={async (question: string, history: TutorTurn[], countsAsHint: boolean) =>
          buildPayload({
            lesson: guideLesson(guess, sandboxLessons, catalog),
            step,
            mode: 'sandbox',
            language: locale,
            hintLevel,
            question,
            confirmed: new Map(),
            virtual: latest.current.sources.map(liquidName),
            failed: [],
            colors: {},
            hintsUsed: countsAsHint ? hintsUsed : 0,
            history,
            sandboxLog: logLines(latest.current, sandboxTable),
          })
        }
      />
      <MaterialCardSheet
        card={card ? cardFor(card) : null}
        locale={locale}
        onClose={() => setCard(null)}
      />
    </div>
  )
}

/** What is on the bench, each with a 44 px "take it off" button. */
function BenchItems({
  state,
  liquidName,
  nameOfVessel,
  onRemove,
}: {
  state: SandboxState
  liquidName: (l: string) => string
  nameOfVessel: (id: string) => string
  onRemove: (id: string) => void
}) {
  const { t } = useTranslation()
  const items = [
    ...Object.keys(state.vessels).map((id) => ({ id, name: nameOfVessel(id) })),
    ...state.sources.map((l) => ({ id: l, name: liquidName(l) })),
  ]
  if (!items.length) return null
  return (
    <ul className="flex flex-wrap gap-2" aria-label={t('sandbox.onBench')}>
      {items.map((i) => (
        <li key={i.id}>
          <button
            type="button"
            onClick={() => onRemove(i.id)}
            aria-label={t('sandbox.remove', { name: i.name })}
            className="inline-flex min-h-11 items-center gap-1 rounded-full border border-line bg-surface px-3 text-sm"
          >
            {i.name} <X className="size-4" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  )
}

const GUIDE_OFF_KEY = 'sinag-sandbox-guide-off'
/** "Don't ask again" lasts for this browser session (sessionStorage). */
function readGuideOff(): boolean {
  try {
    return sessionStorage.getItem(GUIDE_OFF_KEY) === '1'
  } catch {
    return false
  }
}
function saveGuideOff() {
  try {
    sessionStorage.setItem(GUIDE_OFF_KEY, '1')
  } catch {
    /* private mode: it asks again next time */
  }
}

/** The guess's next useful step in words, from the lesson data only. */
function nextText(guess: Guess, locale: 'en' | 'fil', t: TFunction) {
  const liquid = (l: string) => tr(sandboxTable.liquids.get(l)?.name, locale)
  const n = guess.nextStep
  if (n.kind === 'reaction')
    return n.needs.length
      ? t('sandbox.nextReaction', { adds: liquid(n.adds), needs: n.needs.map(liquid).join(', ') })
      : t('sandbox.nextReactionAlone', { adds: liquid(n.adds) })
  if (n.kind === 'material')
    return t('sandbox.nextMaterial', { material: tr(materialById.get(n.materialId)?.name, locale) })
  return t('sandbox.nextDone')
}
