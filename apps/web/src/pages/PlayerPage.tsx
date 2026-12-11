import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { ComponentType } from 'react'
import { lazyRetry } from '@/app/lazyRetry'
import { useLocation, useNavigate, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowRight, ChevronLeft, Maximize, ScanEye } from 'lucide-react'
import { CameraStage, StageBox, StageSheet, StageTasks } from '@/components/camera/CameraStage'
import {
  StageLessonProvider,
  type StageLesson as StageLessonValue,
} from '@/components/camera/StageChrome'
import { useReadAloud } from '@/features/lesson/useReadAloud'
import { benchCards } from '@/features/ar-labels/labelContent'
import { NotFoundCard } from '@/components/NotFoundCard'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { catalogById, hazardsFile, materialById, materialsFile, tr } from '@/content'
import type { Check, Locale, Step } from '@/content/types'
import { AiTeacherPanel } from '@/features/ai/AiTeacherPanel'
import { SecondOpinion } from '@/features/ai/SecondOpinion'
import { buildPayload, captureForTutor, type TutorTurn } from '@/features/ai/context'
import { CameraView } from '@/features/camera/CameraView'
import { grabFrame, useCamera } from '@/features/camera/useCamera'
import { AskChips } from '@/features/detection/AskChips'
import type { ScanContext } from '@/features/detection/scanContext'
import { useDetector } from '@/features/detection/useDetector'
import { buildInventory } from '@/features/finder/inventory'
import { CheckFeedback } from '@/features/lesson/components/CheckFeedback'
import { ColorGuideOverlay } from '@/features/lesson/components/ColorGuide'
import { BenchCoach, coachMessages } from '@/features/lesson/components/BenchCoach'
import { BenchOverlay } from '@/features/lesson/components/BenchOverlay'
import { playSfx } from '@/lib/sfx'
import { benchProblems, readyToStir } from '@/features/lesson/benchCoach'
import { ContentsChips } from '@/features/lesson/components/ContentsChips'
import { KitCheck } from '@/features/lesson/components/KitCheck'
import { MaterialsPanel } from '@/features/lesson/components/MaterialsPanel'
import { ObservePanel } from '@/features/lesson/components/ObservePanel'
import { PredictionCompare, PredictionPicker } from '@/features/lesson/components/PredictionPicker'
import { ReflectionPanel } from '@/features/lesson/components/ReflectionPanel'
import { SafetyNotes } from '@/features/lesson/components/SafetyNotes'
import { SupervisionNotice } from '@/features/lesson/components/SupervisionNotice'
import { supervisionNoteId } from '@/features/lesson/supervision'
import { SelfReport } from '@/features/lesson/components/SelfReport'
import { StepCard } from '@/features/lesson/components/StepCard'
import { voiceAllowed } from '@/features/lesson/voice'
import { usePlayer, withManual, withoutRejected } from '@/features/lesson/usePlayer'
import { kitStatus, needsKitCheck } from '@/features/lesson/kitGate'
import { containersSeen } from '@/features/lesson/scanRoute'
import {
  directOnly,
  substituteOptions,
  withAcceptedSubstitutes,
} from '@/features/lesson/substitutes'
import { availableModes, lessonHasBench, showsBench, switchTargets } from '@/features/lesson/modes'
import { PaperPathChoice } from '@/features/paper/PaperPathChoice'
import { benchPlan } from '@/features/paper/benchReplay'
import { paperUse } from '@/features/paper/stepResult'
import { virtualForMode } from '@/features/lesson/session'
import { useCapabilities } from '@/lib/capabilities'
import { cameraCanRuleOut, resolveMaterials } from '@/features/rules/engine'
import { Bench } from '@/features/virtual/Bench'
import { SharedLab } from '@/features/shared-ar/SharedLab'
import { useSharedRoom } from '@/features/shared-ar/useSharedRoom'
import { benchVessels, capacityOf, knockOver } from '@/features/virtual/benchModel'
import { useSpills } from '@/features/virtual/bench-shared'
import type {
  BenchEvent,
  BenchSource,
  BenchVessel,
  PourResult,
} from '@/features/virtual/bench-shared'
import type { PourVia } from '@/features/bench/interaction'
import type { ItemId } from '@/features/bench/catalog'
import { liquidTable } from '@/features/bench/liquids'
import type { Dir, Knock } from '@/features/bench/motion'
import {
  initialContents,
  pour as pourInto,
  standUp as standUpVessel,
  virtualSetup,
  type BenchContents,
} from '@/features/rules/reactions'
import { RoleChip } from '@/features/challenge/RoleChip'
import { flags } from '@/lib/flags'
import { useClassroom } from '@/features/classroom/store'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { recordCorrection } from '@/features/detection/corrections'
import { useShallow } from 'zustand/react/shallow'
import { Baso } from '@/components/mascot/Baso'

// three.js + WebXR (~1 MB) load only when a step shows the virtual bench (P8-07).
// Through lazyRetry: after a deploy the old chunk is gone and a plain lazy() crashes (B-96).
// The 3D bench is lazy inside features/virtual/Bench (P8-07).
const CircuitBuilder = lazy(
  lazyRetry(() =>
    import('@/features/circuits/CircuitBuilder').then((m) => ({ default: m.CircuitBuilder })),
  ),
)

// Paper Mode's scanner and setup check load only at a step that is drawn on paper (P7-21).
// Compared with the raw env value so the bundler drops the chunk (and it never reaches the
// service worker's precache) when the flag is off (B-119).
const PaperStep: ComponentType<
  Parameters<typeof import('@/features/paper/PaperStep').PaperStep>[0]
> =
  import.meta.env.VITE_FEATURE_PAPER_MODE === 'true'
    ? lazy(
        lazyRetry(() =>
          import('@/features/paper/PaperStep').then((m) => ({ default: m.PaperStep })),
        ),
      )
    : () => null

// The bench replay of a passed drawing (P7-29) loads with Paper Mode only.
const PaperReplay: ComponentType<
  Parameters<typeof import('@/features/paper/PaperReplay').PaperReplay>[0]
> =
  import.meta.env.VITE_FEATURE_PAPER_MODE === 'true'
    ? lazy(
        lazyRetry(() =>
          import('@/features/paper/PaperReplay').then((m) => ({ default: m.PaperReplay })),
        ),
      )
    : () => null

const CAMERA_CHECKS: Check['type'][] = ['present', 'count', 'absent', 'color_in', 'color_changed']

export function PlayerPage() {
  const { sessionId = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { t } = useTranslation()
  // Only the fields the player uses: a device-check save must not re-render it (P8-161).
  const settings = useSettings(
    useShallow((s) => ({ locale: s.locale, hintLevel: s.hintLevel, voice: s.voice })),
  )
  const locale = settings.locale
  const P = usePlayer(sessionId)
  const { lesson, step, progress, session, actions } = P
  const camera = useCamera()
  // The scan knows the lesson's mode and materials (P8-91): in Full Kit lab labels win
  // and "beaker or cup?" is asked; what the lesson needs is expected.
  const scanContext = useMemo<ScanContext>(
    () => ({
      mode: session?.mode === 'full_kit' ? 'full_kit' : 'improvised',
      expected: lesson?.materials.flatMap((m) => m.materialIds),
    }),
    [session?.mode, lesson],
  )
  const detector = useDetector(camera.videoRef, scanContext)
  const [aiOpen, setAiOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [benchCameraOverlay, setBenchCameraOverlay] = useState(false)
  // Full screen without the camera stays on through Next and Back until Exit.
  const [benchFull, setBenchFull] = useState(false)
  // The lesson camera in the full-screen stage (P8-286), in builds with the flag on.
  const [cameraStaged, setCameraStaged] = useState(false)
  // Kept through a restart ('starting'), so the stage never collapses and comes back.
  const cameraFull =
    flags.fullscreenCamera &&
    cameraStaged &&
    (camera.status === 'on' || camera.status === 'starting')
  const [benchEvent, setBenchEvent] = useState<BenchEvent | null>(null)
  const [sharedEntry] = useState<{ intent: 'host' | 'join'; helper: string; code: string } | null>(
    () => {
      const state = location.state as {
        sharedIntent?: unknown
        helper?: unknown
        code?: unknown
      } | null
      return state?.sharedIntent === 'host' || state?.sharedIntent === 'join'
        ? {
            intent: state.sharedIntent,
            helper: typeof state.helper === 'string' ? state.helper : '',
            code: typeof state.code === 'string' ? state.code : '',
          }
        : null
    },
  )
  const sharedRoom = useSharedRoom()
  const benchSeq = useRef(0)
  /** Which vessels each source went into during the current step (self-reports). */
  const stepPours = useRef<{ step: string; hits: Map<string, Set<string>> }>({
    step: '',
    hits: new Map(),
  })
  const benchRef = useRef<{ session: string; contents: BenchContents } | null>(null)
  /** The bench as this step began, for "start this step again" (not saved). */
  const stepStart = useRef<{ step: string; contents: BenchContents } | null>(null)
  const spilled = useSpills((s) => s.spills > 0)
  const shakeRef = useRef<HTMLDivElement>(null)

  // A teacher assignment overrides the device's AI hint level, voice and language (P6-05).
  const assignment = useClassroom((c) =>
    session?.assignmentId ? c.assignments.find((x) => x.id === session.assignmentId) : undefined,
  )
  const hintLevel = assignment?.hintLevel ?? settings.hintLevel
  const mode = session?.mode ?? 'improvised'
  const isVirtual = mode === 'virtual'
  const { identity: sharedIdentity, leave: leaveShared } = sharedRoom
  useEffect(() => {
    if (sharedIdentity && (!isVirtual || lesson?.id !== 'red-cabbage-ph')) leaveShared()
  }, [sharedIdentity, leaveShared, isVirtual, lesson?.id])
  // Full Kit: the group confirms the kit before the first step (P5-10). Sessions saved
  // before this check have no `kitReady` and start as before.
  const kitGate = needsKitCheck(mode, progress)
  const [kitScan, setKitScan] = useState(false)
  const deviceCamera = useCapabilities((s) => s.camera)
  const colorRegions = useMemo(() => {
    if (!step) return []
    const fromChecks = step.checks.flatMap((c) =>
      c.type === 'color_in' || c.type === 'color_changed' ? [c.region] : [],
    )
    return [...new Set([...fromChecks, ...(step.observe ?? [])])]
  }, [step])
  const usesCamera =
    !isVirtual &&
    !kitGate &&
    !!step &&
    (step.checks.some((c) => CAMERA_CHECKS.includes(c.type)) || colorRegions.length > 0)

  // Camera + detector follow the step.
  const { start: startCam, stop: stopCam } = camera
  const { load, start: startDet, stop: stopDet } = detector
  // The detector (two ONNX models and a 100 ms loop) only starts once the camera runs (B-97).
  const startCameraAndDetector = useCallback(
    async (cancelled: () => boolean = () => false) => {
      if (!(await startCam()) || cancelled()) return
      await load()
      if (!cancelled()) startDet()
    },
    [startCam, load, startDet],
  )
  useEffect(() => {
    if (!usesCamera) return
    let cancelled = false
    void startCameraAndDetector(() => cancelled)
    return () => {
      // Leaving a camera step (or the page) releases the camera and stops detection.
      cancelled = true
      stopDet()
      stopCam()
    }
  }, [usesCamera, startCameraAndDetector, stopDet, stopCam])
  // The Full Kit scan is optional: the camera starts only when the group asks for it.
  useEffect(() => {
    if (!kitGate || !kitScan) return
    let cancelled = false
    void startCameraAndDetector(() => cancelled)
    return () => {
      cancelled = true
      stopDet()
      stopCam()
    }
  }, [kitGate, kitScan, startCameraAndDetector, stopDet, stopCam])
  // Old detections must not leak into the next step's checks.
  const resetDet = detector.reset
  useEffect(() => resetDet(), [step?.id, resetDet])

  const inventory = useMemo(
    () => buildInventory(detector.confirmed, materialsFile.materials),
    [detector.confirmed],
  )
  const confirmedLabels = useMemo(() => new Set(detector.confirmed.keys()), [detector.confirmed])
  /** "That's not right": the lesson's own rejection, and a count on this phone (P8-136). */
  const rejectAndCount = (materialId: string) => {
    actions.rejectDetection(materialId)
    void recordCorrection({ source: 'lesson', kind: 'not_right', from: materialId })
  }
  const scanAsk = (
    <AskChips
      detections={detector.detections}
      locale={locale}
      onAnswer={(id, label, ask) => {
        detector.answer(id, label)
        actions.answerScanQuestion(label, ask)
        // Counted on this phone, "Neither" included (it was never logged, B-180).
        const from = ask.find((l) => l !== label) ?? ask[0]
        void recordCorrection(
          label
            ? { source: 'lesson', kind: 'ask', from, to: label }
            : { source: 'lesson', kind: 'neither', from },
        )
      }}
    />
  )
  const materialStates = useMemo(() => {
    if (!lesson) return {}
    const inv = withManual(lesson, inventory, progress.manual)
    return withAcceptedSubstitutes(
      lesson,
      withoutRejected(
        lesson,
        // Virtual materials count only in Virtual mode (P5-13).
        resolveMaterials(
          lesson,
          inv,
          materialById,
          new Set(virtualForMode(mode, { virtual: progress.virtual })),
        ),
        progress.rejected ?? [],
        progress.manual,
      ),
      progress.substitutes,
    )
  }, [
    lesson,
    inventory,
    mode,
    progress.manual,
    progress.virtual,
    progress.rejected,
    progress.substitutes,
  ])

  // The virtual bench: the lesson's setup (or one derived from it), its colour table,
  // and what the bench holds now (saved with the session, P8-30).
  const benchSetup = useMemo(() => (lesson ? virtualSetup(lesson) : null), [lesson])
  const liquids = useMemo(() => liquidTable(lesson ?? undefined), [lesson])
  // Every source of the lesson, so the bench keeps one size on the printed mat (Job A).
  const benchMat = useMemo(
    () =>
      benchSetup
        ? {
            guide: lesson?.colorGuide,
            sources: Object.entries(benchSetup.sources).map(([id, s]) => ({
              id,
              item: s.item as ItemId,
              from: s.from,
              action: s.action,
            })),
          }
        : undefined,
    [benchSetup, lesson?.colorGuide],
  )
  const benchNow = (): BenchContents => {
    const mine = benchRef.current
    if (mine && mine.session === sessionId) return mine.contents
    return progress.bench ?? (benchSetup ? initialContents(benchSetup) : {})
  }

  // Colours are read on the printed mat when its corner markers are in view (P3-05),
  // otherwise in the fixed guide boxes. The marker detector loads on first use.
  const [matStatus, setMatStatus] = useState<'found' | 'guide' | null>(null)
  const readColorsNow = useCallback(async () => {
    if (!lesson?.colorGuide || !lesson.colorTable || !camera.videoRef.current) return undefined
    const frame = grabFrame(camera.videoRef.current)
    if (!frame) return undefined
    const ids = lesson.colorGuide.regions
      .filter((r) => colorRegions.includes(r.id) && progress.colors[r.id]?.source !== 'virtual')
      .map((r) => r.id)
    const { readMatColors } = await import('@/features/color/matReader')
    const { located, readings } = readMatColors(frame, lesson.colorGuide, ids, lesson.colorTable)
    setMatStatus(located ? 'found' : 'guide')
    return Object.fromEntries(
      Object.entries(readings).map(([k, r]) => [
        k,
        {
          label: r.label,
          uncertain: r.uncertain,
          phRange: r.phRange,
          alt: r.alt,
          reason: r.reason,
        },
      ]),
    )
  }, [lesson, camera.videoRef, colorRegions, progress.colors])

  // "Done! Next: …" for 3 s when a check passes (P8-292), with the full-screen camera flag.
  const [doneNote, setDoneNote] = useState<string | null>(null)
  const passed = P.lastResult?.status === 'correct' ? P.lastResult : null
  const nextTitle = P.steps?.[progress.stepIndex + 1]?.title
  useEffect(() => {
    if (!flags.fullscreenCamera || !passed) return
    setDoneNote(
      nextTitle ? t('labels.done', { next: tr(nextTitle, locale) }) : t('labels.doneLast'),
    )
    const id = setTimeout(() => setDoneNote(null), 3000)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per passing result
  }, [passed])

  if (!P.loaded)
    // A blank, busy space while the saved session loads (a few ms), not a flash of "…".
    return <div className="min-h-[60dvh]" aria-busy="true" />
  if (!lesson || !step || !session) return <NotFoundCard message={t('errors.sessionNotFound')} />

  if (kitGate) {
    // Camera matches are suggestions for the original items only (never a substitute or a
    // rejected guess); only the group's confirmations count (P5-10, P5-12).
    const improvised = mode === 'improvised'
    const kit = kitStatus(
      lesson,
      progress.manual,
      withoutRejected(
        lesson,
        resolveMaterials(lesson, inventory, directOnly(materialById), new Set()),
        progress.rejected ?? [],
      ),
      improvised ? progress.substitutes : {},
    )
    const allowedModes = availableModes(lesson, {
      camera: deviceCamera,
      allowed: assignment?.allowedModes,
    })
    const otherModes = switchTargets(mode, allowedModes)
    return (
      <div className="mx-auto max-w-6xl space-y-4 pb-10">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate(`/lessons/${lesson.id}`)}>
            <ArrowLeft className="size-5" aria-hidden />
            <span className="max-sm:sr-only">{t('player.leaveShort')}</span>
            <span className="sr-only">: {tr(lesson.title, locale)}</span>
          </Button>
          <p className="text-xs font-semibold text-ink-soft">{tr(lesson.title, locale)}</p>
        </div>
        <div className={cn('space-y-4', kitScan && 'lg:grid lg:grid-cols-2 lg:gap-6 lg:space-y-0')}>
          {kitScan && (
            // The camera, its questions and the "what's in it" chips stay one column at the
            // picture's own height (a grid cell stretched the box past the video, B-237),
            // kept in view beside a long checklist on a laptop.
            <div className="space-y-3 lg:sticky lg:top-6 lg:self-start">
              <CameraView
                videoRef={camera.videoRef}
                status={camera.status}
                onStart={() => void startCameraAndDetector()}
                otherModesHref={`/lessons/${lesson.id}`}
                detections={detector.detections}
                confirmedLabels={confirmedLabels}
                frameSize={detector.frameSize}
                hint={detector.hint}
              />
              {scanAsk}
              <ContentsChips
                lesson={lesson}
                containers={containersSeen(lesson, confirmedLabels, materialById)}
                covered={kit.items.filter((i) => i.covered).map((i) => i.id)}
                locale={locale}
                onPick={actions.confirmContents}
              />
            </div>
          )}
          <KitCheck
            lesson={lesson}
            status={kit}
            scanning={kitScan}
            cameraAvailable={deviceCamera}
            otherModes={otherModes}
            onToggle={(id, on) => (on ? actions.confirmManual(id) : actions.unconfirmManual(id))}
            onAcceptSeen={(id) => actions.confirmManual(id, 'detected')}
            onScan={() => setKitScan(true)}
            onStopScan={() => setKitScan(false)}
            onStart={() => {
              if (actions.finishKitCheck()) setKitScan(false)
            }}
            onSwitch={(m) => {
              if (actions.switchMode(m, allowedModes)) setKitScan(false)
            }}
            variant={improvised ? 'improvised' : 'full_kit'}
            substitutesFor={
              improvised
                ? (id) =>
                    substituteOptions(lesson, id, {
                      materials: materialById,
                      catalog: catalogById,
                      hazards: hazardsFile,
                    })
                : undefined
            }
            onReject={rejectAndCount}
            onAcceptSubstitute={actions.acceptSubstitute}
            onClearSubstitute={actions.clearSubstitute}
          />
        </div>
      </div>
    )
  }

  const total = P.steps.length
  const hintsUsed = progress.hintsUsed[step.id] ?? 0
  // The teacher may fix the AI's language; voice and saved hints follow it.
  const replyLocale =
    assignment && assignment.aiLanguage !== 'auto' ? assignment.aiLanguage : locale
  // Talking: the teacher's assignment decides in a class, the device's Voice switch alone.
  const voice = voiceAllowed({
    lessonAllows: lesson.aiTeacher.allowVoice,
    assignmentAllows: assignment?.allowVoice,
    deviceVoice: settings.voice,
  })
  const issueHints = progress.issueHints[`${step.id}:${P.lastResult?.firstIssue?.id ?? ''}`] ?? 0
  const canRuleOut = (cls: string) => usesCamera && cameraCanRuleOut(cls, detector.health())
  // The model can't see bleach, but it sees bottles: point the group at that bottle's label.
  const lookalikeSeen = (cls: string) => {
    const seen = materialsFile.forbidden
      .find((f) => f.detectClass === cls)
      ?.lookalikes?.find((l) => detector.confirmed.has(l))
    if (!seen) return undefined
    const m = materialsFile.materials.find((x) => x.detectClasses.includes(seen))
    return m ? tr(m.name, locale).toLowerCase() : seen
  }
  const stepMaterials = step.materials ?? []
  // Circuit lessons use the circuit board instead of the pouring bench, on their circuit
  // steps; both are Virtual mode only (P5-13).
  const circuitGoal = step.bench?.circuit
  const hasBench = lessonHasBench(lesson)
  // Paper Mode (P7-21, P7-25): at a supported setup step of a Virtual session the group
  // draws the step's setup, or picks the on-screen bench instead. On paper, the saved setup
  // check answers the step's self-reports and gates Next; every other step runs as before.
  const { stage: paperStage, onPaper, passed: paperPassed } = P.paper
  // On paper the bench appears once the drawing has passed, to show the step working (P7-29).
  const showBench = (!onPaper || paperPassed) && showsBench(mode, step, P.steps, hasBench)
  const replay = onPaper && paperPassed ? benchPlan(lesson, step.id, progress) : null
  const needsCheck = step.checks.length > 0
  // The bench as this step began (or as it was when the page loaded on it): what "start this
  // step again" goes back to. Set the first time the step renders; nothing is saved.
  if (stepStart.current?.step !== step.id)
    stepStart.current = { step: step.id, contents: benchNow() }

  async function onCheck() {
    if (busy) return
    setBusy(true)
    try {
      // The check itself is synchronous: give the "Checking…" label one frame to paint
      // first (it used to be set and cleared in the same task, so it never showed, B-116).
      await new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)))
      // A colour read that fails (its chunk cannot load offline) checks without colours
      // instead of leaving the button stuck on "Checking…" (P8-154).
      const colors =
        usesCamera && colorRegions.length ? await readColorsNow().catch(() => undefined) : undefined
      actions.check({
        inventory,
        detectedClasses: new Set(detector.confirmed.keys()),
        colors,
        detector: usesCamera ? detector.health() : undefined,
      })
    } finally {
      setBusy(false)
    }
  }

  async function onReadColors() {
    const colors = isVirtual ? undefined : await readColorsNow().catch(() => undefined)
    if (colors) actions.setColors(colors)
    setTimeout(() => actions.recordObservations(step?.observe ?? []), 0)
  }

  // The reaction engine alone decides what each pour makes (BENCH-ART §1, P8-30); the
  // bench only animates the event it returns. The latest contents live in a ref, so two
  // quick pours never both start from the same contents.
  function onPour(sourceId: string, vesselId: string, via?: PourVia): PourResult {
    if (!lesson || !step || !benchSetup) return { ok: false, reason: 'unknown_vessel' }
    const out = pourInto(benchSetup, benchNow(), { source: sourceId, vessel: vesselId }, capacityOf)
    if (!out.ok) return { ok: false, reason: out.reason }
    benchRef.current = { session: sessionId, contents: out.contents }
    actions.setBench(out.contents)
    setBenchEvent({ ...out.event, seq: ++benchSeq.current, via })
    // A cup on the colour guide reports its colour to the checks, as the camera would.
    // A state that is not an indicator band (acid with no extract) reads as no colour.
    reportColor(vesselId, out.event.state)
    // Non-colour lesson (balloon, starch, mixtures): the virtual actions complete the
    // step's self-reports once they did what the step asks: every source offered in this
    // step went into each vessel it is meant for (a step that inflates needs the engine
    // to inflate).
    if (stepPours.current.step !== step.id) stepPours.current = { step: step.id, hits: new Map() }
    const hits = stepPours.current.hits
    hits.set(sourceId, new Set([...(hits.get(sourceId) ?? []), vesselId]))
    const did = step.bench?.inflates
      ? out.event.effects.includes('inflate')
      : sources.every((src) => {
          const got = hits.get(src.id)
          return !!got && (src.into ?? [...got]).every((v) => got.has(v))
        })
    if (!lesson.colorGuide && did)
      for (const c of step.checks) if (c.type === 'self_report') actions.setSelfReport(c.id, true)
    return { ok: true }
  }

  /** What a vessel on the colour guide shows the checks, as the camera would. */
  function reportColor(vesselId: string, state: string | null) {
    if (!lesson?.colorGuide?.regions.some((r) => r.id === vesselId)) return
    const band = lesson.colorTable?.find((b) => b.label === state)
    actions.setColors(
      {
        [vesselId]: band
          ? { label: band.label, uncertain: false, phRange: band.phRange }
          : { label: null, uncertain: false },
      },
      'virtual',
    )
  }

  // A fast drag knocked a vessel (Job D). The bench says which way and how much the vessel
  // keeps on its side (its shape); the rules engine alone spills. A wobble changes nothing.
  function onKnock(vesselId: string, kind: Exclude<Knock, 'none'>, dir: Dir) {
    if (kind !== 'tip' || !benchSetup) return
    const out = knockOver(benchSetup, benchNow(), vesselId, dir)
    if (!out) return
    benchRef.current = { session: sessionId, contents: out.contents }
    actions.setBench(out.contents)
    reportColor(vesselId, out.contents[vesselId].state)
  }

  /**
   * Start this step again (P8-247): the bench goes back to how the step began, the spills
   * are wiped and the step's ticked boxes are cleared. Earlier steps keep their progress.
   */
  function onRestartStep() {
    if (!step || stepStart.current?.step !== step.id) return
    const contents = stepStart.current.contents
    benchRef.current = { session: sessionId, contents }
    actions.setBench(contents)
    stepPours.current = { step: step.id, hits: new Map() }
    useSpills.getState().wipe()
    for (const c of step.checks) if (c.type === 'self_report') actions.setSelfReport(c.id, false)
    setBenchEvent(null)
  }

  /** A new mistake on the bench: one short shake (off with reduced motion) and the error sound. */
  function onWrong() {
    playSfx('error')
    const el = shakeRef.current
    if (!el) return
    el.classList.remove('bench-shake')
    // A transform on an ancestor changes the containing block of the fixed camera stage.
    if (benchCameraOverlay || cameraFull || document.body.dataset.cameraStage) return
    void el.offsetWidth // restart the animation if it was still running
    el.classList.add('bench-shake')
  }

  function onStandUp(vesselId: string) {
    const contents = standUpVessel(benchNow(), vesselId)
    benchRef.current = { session: sessionId, contents }
    actions.setBench(contents)
    reportColor(vesselId, contents[vesselId]?.state ?? null)
  }

  async function onNext() {
    // A failed save must not become an unhandled rejection; the step stays put (P8-154).
    const r = await actions.next().catch(() => null)
    if (r === 'done') navigate(`/summary/${session!.id}`)
  }

  const contents = benchNow()
  const vessels: BenchVessel[] = benchSetup
    ? benchVessels(
        benchSetup,
        contents,
        liquids,
        locale,
        (id) => lesson.colorGuide?.regions.find((r) => r.id === id)?.label,
        (id) => P.steps.findIndex((s) => s.id === id) <= progress.stepIndex,
      )
    : []
  // A source is offered on the steps it names, or on every step that lists its material.
  const allSources = Object.entries(benchSetup?.sources ?? {}).map(([id, src]) => {
    const lm = lesson.materials.find((m) => m.id === id)
    return {
      id,
      label: tr(src.label ?? lm?.name ?? { en: id }, locale),
      icon: lm ? materialById.get(lm.materialIds[0])?.icon : undefined,
      item: src.item as ItemId,
      liquid: liquids.get(src.liquid) ?? null,
      action: src.action,
      from: src.from,
      into: src.into,
      steps: src.steps,
      pourMl: src.pourMl,
    }
  })
  // This step's sources that went into every cup they are meant for: their floating
  // instruction is finished, so it goes away (the pours re-render the bench).
  const poured = stepPours.current.step === step?.id ? stepPours.current.hits : null
  const sourcesDone = new Set(
    allSources
      .filter((src) => {
        const got = poured?.get(src.id)
        return !!got && (src.into ?? [...got]).every((v) => got.has(v))
      })
      .map((src) => src.id),
  )
  const sources: BenchSource[] = allSources.filter((src) =>
    src.steps ? src.steps.includes(step.id) : stepMaterials.includes(src.id),
  )
  const comparePred = step.compareWith
    ? lesson.predictions.find((p) => p.id === step.compareWith)
    : undefined
  const compareRegion = step.result?.regions ? Object.keys(step.result.regions)[0] : undefined
  const actualBand = lesson.colorTable?.find(
    (b) => b.label === progress.colors[compareRegion ?? '']?.label,
  )

  const hasMedia = usesCamera || showBench || onPaper
  // A spill on the tray must be wiped before the step can go on, even when every amount is
  // right (P8-260).
  const wipeFirst = spilled && showBench && isVirtual && !circuitGoal

  // What is wrong on the bench right now, in plain sentences (P8-245, P8-252).
  const problems =
    showBench && isVirtual && benchSetup && !circuitGoal
      ? benchProblems(step.checks, progress.bench ?? benchNow())
      : []
  const coach = coachMessages(
    t,
    problems,
    spilled,
    (id) => vessels.find((v) => v.id === id)?.label ?? id,
    (id) => (liquids.get(id) ? tr(liquids.get(id)!.name, locale) : id).toLocaleLowerCase(locale),
  )

  const benchProps = {
    stepId: step.id,
    vessels,
    sources,
    event: benchEvent,
    onPour,
    onKnock,
    onStandUp,
    cameraOverlay: benchCameraOverlay && !usesCamera,
    onCameraOverlayChange: setBenchCameraOverlay,
    fullScreen: benchFull,
    onFullScreenChange: setBenchFull,
    cameraAvailable: deviceCamera && !usesCamera,
    mat: benchMat,
    stirReady: readyToStir(step.checks, progress.bench ?? benchNow()),
    // Label cards for this step's parts (P8-291), with the full-screen camera flag on.
    labels: flags.fullscreenCamera
      ? {
          cards: benchCards({ lesson, sources, vessels, locale, t, done: sourcesDone }),
          readAloud: voice.readAloud,
        }
      : undefined,
    overlay:
      isVirtual && benchSetup && !circuitGoal ? (
        <BenchOverlay messages={coach} onRestart={onRestartStep} />
      ) : undefined,
    stageFeedback:
      isVirtual && benchSetup && !circuitGoal ? (
        <BenchCoach
          problems={problems}
          spilled={spilled}
          cupName={(id) => vessels.find((v) => v.id === id)?.label ?? id}
          liquidName={(id) =>
            (liquids.get(id) ? tr(liquids.get(id)!.name, locale) : id).toLocaleLowerCase(locale)
          }
          onStandUp={onStandUp}
          onWipe={() => useSpills.getState().wipe()}
          onRestart={onRestartStep}
        />
      ) : undefined,
    stageHasProblems: problems.length > 0 || spilled,
  }
  const sharedBenchProps = {
    ...benchProps,
    stepId: 'do-a',
    sources: allSources.filter((src) => src.id === 'acid1'),
  }
  const sharedOptions = {
    initialIntent: sharedEntry?.intent,
    initialHelper: sharedEntry?.helper,
    initialCode: sharedEntry?.code,
  }
  if (sharedRoom.identity && !sharedRoom.identity.host) {
    return (
      <div className="space-y-4 pb-28">
        <SharedLab {...sharedBenchProps} {...sharedOptions} room={sharedRoom} />
      </div>
    )
  }

  // In the full-screen camera the step's tasks sit in its sheet, which opens itself when a
  // safety reminder waits to be accepted or Check has said something other than correct.
  const stageNeedsSafety =
    !P.supervised || (step.safetyNotes ?? []).some((id) => !progress.acknowledged.includes(id))
  const stageNeedsResult = !!P.lastResult && P.lastResult.status !== 'correct'

  // The play area: the camera, the paper step or the bench (bench-ux-research D1). A sticky
  // box is its own stacking context, so while it holds the full-screen camera stage it goes
  // static: the stage (z-40) then covers the app header (z-30) on a laptop too (B-229).
  const stage = (
    <div className="space-y-3 lg:sticky lg:top-6 lg:has-[.camera-stage]:static lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:self-start phone-land:col-start-1 phone-land:row-span-3 phone-land:row-start-1 phone-land:self-start">
      {usesCamera && (
        <CameraStage active={cameraFull} onExit={() => setCameraStaged(false)}>
          <StageBox active={cameraFull}>
            <CameraView
              cover={cameraFull}
              className={cameraFull ? 'h-full rounded-none' : undefined}
              videoRef={camera.videoRef}
              status={camera.status}
              onStart={() => void startCameraAndDetector()}
              otherModesHref={`/lessons/${lesson.id}`}
              detections={detector.detections}
              confirmedLabels={confirmedLabels}
              frameSize={detector.frameSize}
              hint={detector.hint}
              overlay={
                lesson.colorGuide && colorRegions.length > 0 ? (
                  <ColorGuideOverlay
                    guide={lesson.colorGuide}
                    table={lesson.colorTable ?? []}
                    readings={progress.colors}
                    highlight={colorRegions}
                  />
                ) : undefined
              }
            />
            <StageSheet active={cameraFull} spacing="space-y-3">
              {flags.fullscreenCamera && camera.status === 'on' && !cameraFull && (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11"
                  onClick={() => setCameraStaged(true)}
                >
                  <Maximize className="size-5" aria-hidden />
                  {t('camStage.enter')}
                </Button>
              )}
              {scanAsk}
              {lesson.colorGuide && colorRegions.length > 0 && (
                <p className="text-sm text-ink-muted">{t('player.alignCups')}</p>
              )}
              {(() => {
                // Say exactly what is wrong (the white card, or a cup out of view), so the
                // group can fix it.
                const reason = colorRegions
                  .map((r) => progress.colors[r]?.reason)
                  .find((x) => x?.startsWith('white_') || x === 'out_of_view')
                return reason ? (
                  <p
                    className="text-sm font-semibold text-amber-800 dark:text-amber-200"
                    role="status"
                  >
                    {t(`player.${reason}`)}
                  </p>
                ) : null
              })()}
            </StageSheet>
          </StageBox>
        </CameraStage>
      )}

      {onPaper && paperStage && (
        <Suspense
          fallback={
            <div className="grid aspect-[4/3] place-items-center rounded-3xl bg-surface-2 text-ink-soft">
              {t('paper.loading')}
            </div>
          }
        >
          <PaperStep
            key={step.id}
            lesson={lesson}
            stepId={step.id}
            passed={paperPassed}
            onChecked={actions.recordPaperCheck}
            onChanged={actions.invalidatePaperCheck}
            onUseBench={() => actions.setPaperUse('bench')}
          />
        </Suspense>
      )}

      {showBench && replay && (
        <Suspense fallback={null}>
          <PaperReplay
            key={step.id}
            plan={replay}
            play={(a) => onPour(a.source, a.vessel, 'button').ok}
          />
        </Suspense>
      )}

      {showBench && (
        <div ref={shakeRef} className="relative">
          <Suspense
            fallback={
              <div className="grid aspect-[4/3] place-items-center rounded-3xl bg-surface-2 text-ink-soft">
                {t('player.benchLoading')}
              </div>
            }
          >
            {circuitGoal ? (
              <CircuitBuilder
                key={step.id}
                storeKey={session.id}
                goal={circuitGoal}
                onGoal={() => {
                  // The solver confirms the goal: tick this step's self-reports.
                  for (const c of step.checks)
                    if (c.type === 'self_report') actions.setSelfReport(c.id, true)
                }}
              />
            ) : (
              <BenchForStep
                sharedEligible={
                  mode === 'virtual' && lesson.id === 'red-cabbage-ph' && step.id === 'do-a'
                }
                room={sharedRoom}
                {...sharedOptions}
                {...benchProps}
              />
            )}
          </Suspense>
        </div>
      )}

      {showBench && isVirtual && benchSetup && !circuitGoal && (
        <BenchCoach
          problems={problems}
          spilled={spilled}
          cupName={(id) => vessels.find((v) => v.id === id)?.label ?? id}
          liquidName={(id) =>
            (liquids.get(id) ? tr(liquids.get(id)!.name, locale) : id).toLocaleLowerCase(locale)
          }
          onStandUp={onStandUp}
          onWipe={() => useSpills.getState().wipe()}
          onRestart={onRestartStep}
          onWrong={onWrong}
        />
      )}
    </div>
  )

  return (
    <StageLesson
      steps={P.steps}
      stepIndex={progress.stepIndex}
      onGoToStage={actions.goToStage}
      locale={replyLocale}
      readAloud={voice.readAloud}
      compact={usesCamera && !!lesson.colorGuide && colorRegions.length > 0}
    >
      <div className="space-y-4 pb-28">
        {isVirtual &&
          lesson.id === 'red-cabbage-ph' &&
          step.id !== 'do-a' &&
          (sharedEntry || sharedRoom.identity) && (
            <SharedLab
              {...sharedBenchProps}
              {...sharedOptions}
              room={sharedRoom}
              showBench={false}
            />
          )}
        <div className={cn('flex items-center gap-3', !hasMedia && 'mx-auto max-w-3xl')}>
          {/* Back to the lesson page, where the students can pick another mode. */}
          <Button variant="ghost" size="sm" onClick={() => navigate(`/lessons/${lesson.id}`)}>
            <ArrowLeft className="size-5" aria-hidden />
            <span className="max-sm:sr-only">{t('player.leaveShort')}</span>
            <span className="sr-only">: {tr(lesson.title, locale)}</span>
          </Button>
          <div className="flex-1">
            <p className="text-xs font-semibold text-ink-soft">
              {tr(lesson.title, locale)} · {t('player.step', { n: progress.stepIndex + 1, total })}
            </p>
            <Progress
              value={((progress.stepIndex + 1) / total) * 100}
              label={t('player.step', { n: progress.stepIndex + 1, total })}
            />
          </div>
        </div>

        {P.saveError && (
          <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm font-semibold text-danger">
            {t('player.saveError')}
          </p>
        )}

        {/* Phones: step, then the stage, then what to do with it (bench-ux-research D1).
          Wide screens and a phone on its side: the stage in a sticky left column (D4, D5). */}
        <div
          className={cn(
            'space-y-4',
            hasMedia
              ? 'lg:grid lg:grid-cols-2 lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-6 lg:gap-y-4 lg:space-y-0 phone-land:grid phone-land:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] phone-land:grid-rows-[auto_auto_1fr] phone-land:items-start phone-land:gap-x-4 phone-land:gap-y-3 phone-land:space-y-0'
              : 'mx-auto max-w-3xl',
          )}
        >
          <div className="space-y-4 lg:col-start-2 lg:row-start-1 phone-land:col-start-2 phone-land:row-start-1">
            {flags.challenge && <RoleChip stepIndex={progress.stepIndex} />}
            <StepCard
              step={step}
              stage={step.stage}
              speechLocale={replyLocale}
              readAloud={voice.readAloud}
            />
          </div>
          {hasMedia && stage}
          <div className="space-y-4 lg:col-start-2 lg:row-start-2 phone-land:col-start-2 phone-land:row-start-2">
            {/* In the full-screen camera these move into its sheet (StageTasks). */}
            <StageTasks attention={stageNeedsSafety}>
              <SupervisionNotice
                kinds={P.supervision}
                confirmed={P.supervised}
                onConfirm={() => actions.acknowledge(supervisionNoteId(step.id))}
              />

              <SafetyNotes
                lesson={lesson}
                noteIds={step.safetyNotes ?? []}
                acknowledged={progress.acknowledged}
                onAck={actions.acknowledge}
              />

              {/* Virtual: draw this step's setup on paper, or use the on-screen bench (P7-21). */}
              {paperStage && (
                <PaperPathChoice use={paperUse(progress, step.id)} onChange={actions.setPaperUse} />
              )}
              {wipeFirst && (
                <p id="wipe-first" role="status" className="text-sm font-semibold text-warn">
                  {t('player.wipeFirst')}
                </p>
              )}
              {onPaper && !paperPassed && !progress.completedSteps.includes(step.id) && (
                <p id="paper-check-first" role="status" className="text-sm font-semibold">
                  {t('paper.checkFirst')}
                </p>
              )}
              {/* Virtual without a bench: the step's result stands in for the observation. */}
              {isVirtual && !hasBench && step.result?.text && (
                <Card className="space-y-1" data-virtual-result>
                  <h2 className="text-sm font-bold uppercase text-ink-soft">
                    {t('player.whatHappens')}
                  </h2>
                  <p>{tr(step.result.text, locale)}</p>
                </Card>
              )}

              {!isVirtual && (
                <MaterialsPanel
                  lesson={lesson}
                  materialIds={stepMaterials}
                  states={materialStates}
                  onHaveIt={actions.confirmManual}
                  onNotRight={rejectAndCount}
                  substituteNames={Object.fromEntries(
                    Object.entries(progress.substitutes ?? {}).map(([id, sub]) => [
                      id,
                      tr(materialById.get(sub)?.name, locale),
                    ]),
                  )}
                  substitutesFor={
                    mode === 'improvised'
                      ? (id) =>
                          substituteOptions(lesson, id, {
                            materials: materialById,
                            catalog: catalogById,
                            hazards: hazardsFile,
                          })
                      : undefined
                  }
                  onAcceptSubstitute={actions.acceptSubstitute}
                  onClearSubstitute={actions.clearSubstitute}
                />
              )}
            </StageTasks>
          </div>
          <div className="space-y-4 lg:col-start-2 lg:row-start-3 phone-land:col-start-2 phone-land:row-start-3">
            <StageTasks attention={stageNeedsResult}>
              {step.predictions?.map((id) => {
                const pred = lesson.predictions.find((p) => p.id === id)
                return pred ? (
                  <PredictionPicker
                    key={id}
                    prediction={pred}
                    value={progress.predictions[id]}
                    onChange={(o) => actions.predict(id, o)}
                    locked={progress.completedSteps.includes(step.id)}
                  />
                ) : null
              })}

              <SelfReport
                // On paper, the setup check answers the step's self-reports (P7-25).
                checks={onPaper ? step.checks.filter((c) => c.type !== 'self_report') : step.checks}
                confirmed={progress.selfReports}
                onToggle={actions.setSelfReport}
                canRuleOut={canRuleOut}
                lookalikeSeen={lookalikeSeen}
              />

              {step.observe && (
                <div className="space-y-2">
                  <Button variant="secondary" block onClick={() => void onReadColors()}>
                    <ScanEye className="size-5" /> {t('player.readColors')}
                  </Button>
                  {matStatus && usesCamera && (
                    <p role="status" className="text-sm text-ink-soft">
                      {t(matStatus === 'found' ? 'player.matFound' : 'player.matGuide')}
                    </p>
                  )}
                  <ObservePanel lesson={lesson} regions={step.observe} progress={progress} />
                </div>
              )}

              {step.reflections && (
                <ReflectionPanel
                  reflections={lesson.reflections.filter((r) => step.reflections!.includes(r.id))}
                  answers={progress.reflections}
                  onSubmit={actions.answerReflection}
                />
              )}

              {P.lastResult && (
                <CheckFeedback
                  step={step}
                  result={P.lastResult}
                  hintIndex={issueHints}
                  onHint={() => actions.takeHint()}
                />
              )}
              {flags.secondOpinion &&
                usesCamera &&
                lesson.colorGuide &&
                P.lastResult &&
                P.lastResult.status !== 'unsafe' &&
                (() => {
                  // Advisory only, for the first low-confidence colour region (P4-12).
                  const guide = lesson.colorGuide
                  const region = guide.regions.find(
                    (r) => colorRegions.includes(r.id) && progress.colors[r.id]?.uncertain,
                  )
                  if (!region) return null
                  const nameOf = (label: string | null | undefined) =>
                    label
                      ? (lesson.colorTable?.find((b) => b.label === label)?.name.en ?? label)
                      : null
                  const expected = step.result?.regions?.[region.id]
                  return (
                    <SecondOpinion
                      lessonId={lesson.id}
                      lessonTitle={tr(lesson.title, 'en')}
                      stepId={step.id}
                      regionLabel={tr(region.label, locale)}
                      reading={nameOf(progress.colors[region.id]?.label)}
                      expected={expected ? [nameOf(expected) ?? expected] : []}
                      language={
                        assignment && assignment.aiLanguage !== 'auto'
                          ? assignment.aiLanguage
                          : locale
                      }
                      getImage={() =>
                        camera.videoRef.current
                          ? captureForTutor(camera.videoRef.current, detector.detections, [
                              guide.white,
                              region,
                            ])
                          : Promise.resolve(null)
                      }
                    />
                  )
                })()}
              {P.lastResult?.status === 'correct' && comparePred && (
                <PredictionCompare
                  prediction={comparePred}
                  chosen={progress.predictions[comparePred.id]}
                  actualLabel={actualBand ? tr(actualBand.name, locale) : undefined}
                  actualId={actualBand?.label}
                />
              )}
            </StageTasks>
          </div>
        </div>

        {flags.fullscreenCamera && (
          <p
            role="status"
            aria-live="polite"
            data-testid="done-note"
            className={cn(
              'pointer-events-none fixed inset-x-0 top-3 z-50 mx-auto w-fit max-w-[90vw] rounded-full bg-ok px-4 py-2 text-center text-sm font-bold text-white shadow-lg',
              !doneNote && 'sr-only',
            )}
          >
            {doneNote ? `✓ ${doneNote}` : ''}
          </p>
        )}
        <div
          data-player-bar
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 p-3 backdrop-blur phone-land:py-1.5"
        >
          <div
            className={cn('mx-auto flex items-center gap-2', hasMedia ? 'max-w-6xl' : 'max-w-3xl')}
          >
            {/* Previous step: hidden on the first step, where there is nothing to go back to. */}
            {progress.stepIndex > 0 && (
              <Button variant="ghost" data-bar-back onClick={actions.back}>
                <ChevronLeft className="size-5" aria-hidden />
                <span className="max-sm:sr-only">{t('player.back')}</span>
              </Button>
            )}
            <Button
              variant="outline"
              data-bar-ask
              onClick={() => setAiOpen(true)}
              aria-label={t('player.askTeacher')}
            >
              <Baso pose="hello" className="w-6" />{' '}
              <span className="hidden sm:inline">{t('player.askTeacher')}</span>
            </Button>
            {needsCheck &&
            P.lastResult?.status !== 'correct' &&
            !progress.completedSteps.includes(step.id) ? (
              <Button
                className="flex-1"
                size="lg"
                onClick={() => void onCheck()}
                // On paper, the drawing's setup check comes first (P7-25).
                disabled={busy || !P.supervised || (onPaper && !paperPassed) || wipeFirst}
                aria-describedby={
                  wipeFirst
                    ? 'wipe-first'
                    : onPaper && !paperPassed
                      ? 'paper-check-first'
                      : undefined
                }
              >
                {busy ? t('player.checking') : t('player.check')}
              </Button>
            ) : (
              <Button
                className="flex-1"
                size="lg"
                variant="success"
                onClick={() => void onNext()}
                disabled={!P.canAdvance || wipeFirst}
                aria-describedby={wipeFirst ? 'wipe-first' : undefined}
              >
                {progress.stepIndex + 1 >= total ? t('player.finish') : t('player.next')}{' '}
                <ArrowRight className="size-5" />
              </Button>
            )}
          </div>
        </div>

        <AiTeacherPanel
          open={aiOpen}
          onClose={() => setAiOpen(false)}
          step={step}
          allowVoice={voice.talk}
          readAloud={voice.readAloud}
          issueId={P.lastResult?.firstIssue?.id}
          hintsUsed={hintsUsed}
          hintLevel={hintLevel}
          replyLocale={replyLocale}
          checkFailing={P.lastResult?.status === 'not_yet' || P.lastResult?.status === 'unsafe'}
          onAsked={actions.recordAiHint}
          onReport={actions.reportAiReply}
          buildPayload={async (question: string, history: TutorTurn[], countsAsHint: boolean) => {
            const image =
              usesCamera && camera.videoRef.current
                ? await captureForTutor(
                    camera.videoRef.current,
                    detector.detections,
                    lesson.colorGuide && colorRegions.length
                      ? [
                          lesson.colorGuide.white,
                          ...lesson.colorGuide.regions.filter((r) => colorRegions.includes(r.id)),
                        ]
                      : [],
                  )
                : null
            return buildPayload({
              lesson,
              step,
              mode,
              language: replyLocale,
              hintLevel,
              question,
              confirmed: detector.confirmed,
              virtual: virtualForMode(mode, progress),
              failed: P.lastResult?.results.filter((r) => r.outcome !== 'pass') ?? [],
              colors: progress.colors,
              // A general question gets a guiding first answer, not the next hint rung.
              hintsUsed: countsAsHint ? hintsUsed : 0,
              history,
              image,
            })
          }}
        />
      </div>
    </StageLesson>
  )
}

/**
 * Tells the camera stage where the group is: the lesson's stages, the step, and read-aloud,
 * so the stage can show them over the picture (board F8).
 */
function StageLesson({
  steps,
  stepIndex,
  onGoToStage,
  locale,
  readAloud,
  compact,
  children,
}: {
  steps: ReadonlyArray<{ stage?: string; title: Step['title']; instruction: Step['instruction'] }>
  stepIndex: number
  onGoToStage: (stage: string) => void
  locale: Locale
  readAloud: boolean
  /** The top of the picture must stay clear (the white paper box of the colour check). */
  compact: boolean
  children: ReactNode
}) {
  const appLocale = useSettings((s) => s.locale)
  const reader = useReadAloud(locale)
  const step = steps[stepIndex]
  const value = useMemo<StageLessonValue | null>(() => {
    if (!step?.stage) return null
    const stages = [...new Set(steps.map((s) => s.stage).filter((x): x is string => !!x))]
    const title = tr(step.title, appLocale)
    const text = tr(step.instruction, appLocale)
    return {
      stages,
      current: step.stage,
      onGoToStage,
      stepNumber: stepIndex + 1,
      total: steps.length,
      title,
      text,
      onReadAloud: readAloud ? () => reader.read(`${title}. ${text}`) : undefined,
      compact,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reader is a fresh object each render
  }, [steps, step, stepIndex, onGoToStage, appLocale, readAloud, locale, compact])
  return <StageLessonProvider value={value}>{children}</StageLessonProvider>
}

function BenchForStep({
  sharedEligible,
  room,
  initialIntent,
  initialHelper,
  initialCode,
  ...props
}: React.ComponentProps<typeof Bench> & {
  sharedEligible: boolean
  room: ReturnType<typeof useSharedRoom>
  initialIntent?: 'host' | 'join'
  initialHelper?: string
  initialCode?: string
}) {
  return sharedEligible ? (
    <SharedLab
      {...props}
      initialIntent={initialIntent}
      initialHelper={initialHelper}
      initialCode={initialCode}
      room={room}
    />
  ) : (
    <Bench {...props} />
  )
}
