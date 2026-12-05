import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { lazyRetry } from '@/app/lazyRetry'
import { useNavigate, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowRight, Bot, LogOut, ScanEye } from 'lucide-react'
import { NotFoundCard } from '@/components/NotFoundCard'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { materialById, materialsFile, tr } from '@/content'
import type { Check } from '@/content/types'
import { AiTeacherPanel } from '@/features/ai/AiTeacherPanel'
import { SecondOpinion } from '@/features/ai/SecondOpinion'
import { buildPayload, captureForTutor, type TutorTurn } from '@/features/ai/context'
import { CameraView } from '@/features/camera/CameraView'
import { grabFrame, useCamera } from '@/features/camera/useCamera'
import { readRegions } from '@/features/color/color'
import { useDetector } from '@/features/detection/useDetector'
import { buildInventory } from '@/features/finder/inventory'
import { CheckFeedback } from '@/features/lesson/components/CheckFeedback'
import { ColorGuideOverlay } from '@/features/lesson/components/ColorGuide'
import { MaterialsPanel } from '@/features/lesson/components/MaterialsPanel'
import { ObservePanel } from '@/features/lesson/components/ObservePanel'
import { PredictionCompare, PredictionPicker } from '@/features/lesson/components/PredictionPicker'
import { ReflectionPanel } from '@/features/lesson/components/ReflectionPanel'
import { SafetyNotes } from '@/features/lesson/components/SafetyNotes'
import { SelfReport } from '@/features/lesson/components/SelfReport'
import { StepCard } from '@/features/lesson/components/StepCard'
import { usePlayer, withManual } from '@/features/lesson/usePlayer'
import { cameraCanRuleOut, resolveMaterials } from '@/features/rules/engine'
import { Bench } from '@/features/virtual/Bench'
import type { BenchCup } from '@/features/virtual/bench-shared'
import { RoleChip } from '@/features/challenge/RoleChip'
import { flags } from '@/lib/flags'
import { useClassroom } from '@/features/classroom/store'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

// three.js + WebXR (~1 MB) load only when a step shows the virtual bench (P8-07).
// Through lazyRetry: after a deploy the old chunk is gone and a plain lazy() crashes (B-96).
// The 3D bench is lazy inside features/virtual/Bench (P8-07).
const CircuitBuilder = lazy(
  lazyRetry(() =>
    import('@/features/circuits/CircuitBuilder').then((m) => ({ default: m.CircuitBuilder })),
  ),
)

const CAMERA_CHECKS: Check['type'][] = ['present', 'count', 'absent', 'color_in', 'color_changed']
const EMPTY_CUP = 'rgb(226,232,240)'
const NON_SOURCE = new Set(['container', 'card', 'stirrer', 'bottle', 'spoon', 'funnel'])

export function PlayerPage() {
  const { sessionId = '' } = useParams()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const settings = useSettings()
  const locale = settings.locale
  const P = usePlayer(sessionId)
  const { lesson, step, progress, session, actions } = P
  const camera = useCamera()
  const detector = useDetector(camera.videoRef)
  const [aiOpen, setAiOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [benchCameraOverlay, setBenchCameraOverlay] = useState(false)

  // A teacher assignment overrides the device's AI hint level, voice and language (P6-05).
  const assignment = useClassroom((c) =>
    session?.assignmentId ? c.assignments.find((x) => x.id === session.assignmentId) : undefined,
  )
  const hintLevel = assignment?.hintLevel ?? settings.hintLevel
  const mode = session?.mode ?? 'improvised'
  const isVirtual = mode === 'virtual'
  const colorRegions = useMemo(() => {
    if (!step) return []
    const fromChecks = step.checks.flatMap((c) =>
      c.type === 'color_in' || c.type === 'color_changed' ? [c.region] : [],
    )
    return [...new Set([...fromChecks, ...(step.observe ?? [])])]
  }, [step])
  const usesCamera =
    !isVirtual &&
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
  // Old detections must not leak into the next step's checks.
  const resetDet = detector.reset
  useEffect(() => resetDet(), [step?.id, resetDet])

  const inventory = useMemo(
    () => buildInventory(detector.confirmed, materialsFile.materials),
    [detector.confirmed],
  )
  const materialStates = useMemo(() => {
    if (!lesson) return {}
    const inv = withManual(lesson, inventory, progress.manual)
    return resolveMaterials(lesson, inv, materialById, new Set(progress.virtual))
  }, [lesson, inventory, progress.manual, progress.virtual])

  const bandColor = useCallback(
    (label: string | null | undefined) => {
      const band = lesson?.colorTable?.find((b) => b.label === label)
      return band ? `rgb(${band.rgb.join(',')})` : EMPTY_CUP
    },
    [lesson],
  )

  const readColorsNow = useCallback(() => {
    if (!lesson?.colorGuide || !lesson.colorTable || !camera.videoRef.current) return undefined
    const frame = grabFrame(camera.videoRef.current)
    if (!frame) return undefined
    const regions = lesson.colorGuide.regions.filter(
      (r) => colorRegions.includes(r.id) && progress.colors[r.id]?.source !== 'virtual',
    )
    const readings = readRegions(frame, lesson.colorGuide.white, regions, lesson.colorTable)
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

  if (!P.loaded) return <p className="p-4">…</p>
  if (!lesson || !step || !session) return <NotFoundCard message={t('errors.sessionNotFound')} />

  const total = P.steps.length
  const hintsUsed = progress.hintsUsed[step.id] ?? 0
  // The teacher may fix the AI's language; voice and saved hints follow it.
  const replyLocale =
    assignment && assignment.aiLanguage !== 'auto' ? assignment.aiLanguage : locale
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
  // Pour results learned from the lesson: which colour each liquid makes in the indicator.
  const pourColor = new Map<string, string>()
  for (const s of P.steps) {
    const src = s.materials?.find((m) => !NON_SOURCE.has(m))
    const label = s.result?.regions ? Object.values(s.result.regions)[0] : undefined
    if (src && label && !pourColor.has(src)) pourColor.set(src, label)
  }
  const stepMaterials = step.materials ?? []
  const hasVirtualPart = stepMaterials.some(
    (m) => progress.virtual.includes(m) && !NON_SOURCE.has(m),
  )
  // Circuit lessons use the circuit board instead of the pouring bench, on their circuit steps.
  const circuitGoal = step.bench?.circuit
  const circuitLesson = P.steps.some((s) => s.bench?.circuit)
  const showBench = circuitLesson
    ? !!circuitGoal && (isVirtual || hasVirtualPart)
    : isVirtual || (hasVirtualPart && (colorRegions.length > 0 || !lesson.colorGuide))
  const needsCheck = step.checks.length > 0

  async function onCheck() {
    if (busy) return
    setBusy(true)
    // The check itself is synchronous: give the "Checking…" label one frame to paint
    // first (it used to be set and cleared in the same task, so it never showed, B-116).
    await new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)))
    const colors = usesCamera && colorRegions.length ? readColorsNow() : undefined
    actions.check({
      inventory,
      detectedClasses: new Set(detector.confirmed.keys()),
      colors,
      detector: usesCamera ? detector.health() : undefined,
    })
    setBusy(false)
  }

  function onReadColors() {
    const colors = isVirtual ? undefined : readColorsNow()
    if (colors) actions.setColors(colors)
    setTimeout(() => actions.recordObservations(step?.observe ?? []), 0)
  }

  function onPour(sourceId: string | null, cupId: string | null) {
    if (!lesson || !step) return
    if (!lesson.colorGuide) {
      // Non-color lesson (balloon): a virtual action completes the step's self-reports.
      for (const c of step.checks) if (c.type === 'self_report') actions.setSelfReport(c.id, true)
      return
    }
    const isExtract = lesson.materials
      .find((m) => m.id === sourceId)
      ?.materialIds.includes('red_cabbage')
    if (isExtract) {
      const neutral = lesson.colorTable?.find((b) => b.class === 'neutral')
      if (neutral && cupId)
        actions.setColors(
          { [cupId]: { label: neutral.label, uncertain: false, phRange: neutral.phRange } },
          'virtual',
        )
      return
    }
    // The liquid decides the colour, wherever it is poured (so a wrong pour shows a wrong colour).
    const label = cupId && sourceId ? pourColor.get(sourceId) : undefined
    if (cupId && label) {
      const band = lesson.colorTable?.find((b) => b.label === label)
      actions.setColors({ [cupId]: { label, uncertain: false, phRange: band?.phRange } }, 'virtual')
    }
  }

  async function onNext() {
    const r = await actions.next()
    if (r === 'done') navigate(`/summary/${session!.id}`)
  }

  const cups: BenchCup[] = (lesson.colorGuide?.regions ?? []).map((r) => ({
    id: r.id,
    label: tr(r.label, locale),
    color: bandColor(progress.colors[r.id]?.label),
    colorName: progress.colors[r.id]?.label ?? null,
  }))
  const sources = stepMaterials
    .filter((m) => !NON_SOURCE.has(m) || (isVirtual && m === 'bottle' && !lesson.colorGuide))
    .map((id) => {
      const lm = lesson.materials.find((m) => m.id === id)!
      return { id, label: tr(lm.name, locale), icon: materialById.get(lm.materialIds[0])?.icon }
    })
  // A step marked `bench.inflates` keeps the balloon up once its virtual action ran (or the step was completed).
  const balloonInflated = lesson.stages
    .flatMap((st) => st.steps)
    .some(
      (s) =>
        s.bench?.inflates &&
        (progress.completedSteps.includes(s.id) ||
          (s.id === step.id &&
            s.checks.some((c) => c.type === 'self_report' && progress.selfReports.includes(c.id)))),
    )
  const comparePred = step.compareWith
    ? lesson.predictions.find((p) => p.id === step.compareWith)
    : undefined
  const compareRegion = step.result?.regions ? Object.keys(step.result.regions)[0] : undefined
  const actualBand = lesson.colorTable?.find(
    (b) => b.label === progress.colors[compareRegion ?? '']?.label,
  )

  const hasMedia = usesCamera || showBench

  return (
    <div className="space-y-4 pb-28">
      <div className={cn('flex items-center gap-3', !hasMedia && 'mx-auto max-w-3xl')}>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/')}
          aria-label={t('player.leave')}
        >
          <LogOut className="size-5" />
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

      <div
        className={cn(
          'space-y-4',
          hasMedia
            ? 'lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6 lg:gap-y-4 lg:space-y-0'
            : 'mx-auto max-w-3xl',
        )}
      >
        <div className="space-y-4 lg:col-start-2">
          {flags.challenge && <RoleChip stepIndex={progress.stepIndex} />}
          <StepCard step={step} stage={step.stage} />

          <SafetyNotes
            lesson={lesson}
            noteIds={step.safetyNotes ?? []}
            acknowledged={progress.acknowledged}
            onAck={actions.acknowledge}
          />

          {!isVirtual && (
            <MaterialsPanel
              lesson={lesson}
              materialIds={stepMaterials}
              states={materialStates}
              onHaveIt={actions.confirmManual}
              onVirtual={actions.fillVirtual}
            />
          )}
        </div>
        {hasMedia && (
          <div className="space-y-3 lg:sticky lg:top-6 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start">
            {usesCamera && (
              <>
                <CameraView
                  videoRef={camera.videoRef}
                  status={camera.status}
                  onStart={() => void startCameraAndDetector()}
                  detections={detector.detections}
                  frameSize={detector.frameSize}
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
                {lesson.colorGuide && colorRegions.length > 0 && (
                  <p className="text-sm text-ink-muted">{t('player.alignCups')}</p>
                )}
                {(() => {
                  // Say exactly what is wrong with the white card, so the group can fix it.
                  const reason = colorRegions
                    .map((r) => progress.colors[r]?.reason)
                    .find((x) => x?.startsWith('white_'))
                  return reason ? (
                    <p
                      className="text-sm font-semibold text-amber-800 dark:text-amber-200"
                      role="status"
                    >
                      {t(`player.${reason}`)}
                    </p>
                  ) : null
                })()}
              </>
            )}

            {showBench && (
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
                  <Bench
                    stepId={step.id}
                    cups={cups}
                    sources={sources}
                    balloon={!lesson.colorGuide ? { inflated: balloonInflated } : undefined}
                    onPour={onPour}
                    // The lesson camera owns the rear camera on its steps (B-102).
                    cameraOverlay={benchCameraOverlay && !usesCamera}
                    onCameraOverlayChange={setBenchCameraOverlay}
                    cameraAvailable={!usesCamera}
                  />
                )}
              </Suspense>
            )}
          </div>
        )}
        <div className="space-y-4 lg:col-start-2">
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
            checks={step.checks}
            confirmed={progress.selfReports}
            onToggle={actions.setSelfReport}
            canRuleOut={canRuleOut}
            lookalikeSeen={lookalikeSeen}
          />

          {step.observe && (
            <div className="space-y-2">
              <Button variant="secondary" block onClick={onReadColors}>
                <ScanEye className="size-5" /> {t('player.readColors')}
              </Button>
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
                label ? (lesson.colorTable?.find((b) => b.label === label)?.name.en ?? label) : null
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
                    assignment && assignment.aiLanguage !== 'auto' ? assignment.aiLanguage : locale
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
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 p-3 backdrop-blur">
        <div
          className={cn('mx-auto flex items-center gap-2', hasMedia ? 'max-w-6xl' : 'max-w-3xl')}
        >
          <Button
            variant="ghost"
            onClick={actions.back}
            disabled={progress.stepIndex === 0}
            aria-label={t('player.back')}
          >
            <ArrowLeft className="size-5" />
          </Button>
          <Button
            variant="outline"
            onClick={() => setAiOpen(true)}
            aria-label={t('player.askTeacher')}
          >
            <Bot className="size-5" aria-hidden />{' '}
            <span className="hidden sm:inline">{t('player.askTeacher')}</span>
          </Button>
          {needsCheck &&
          P.lastResult?.status !== 'correct' &&
          !progress.completedSteps.includes(step.id) ? (
            <Button className="flex-1" size="lg" onClick={() => void onCheck()} disabled={busy}>
              {busy ? t('player.checking') : t('player.check')}
            </Button>
          ) : (
            <Button
              className="flex-1"
              size="lg"
              variant="success"
              onClick={() => void onNext()}
              disabled={!P.canAdvance}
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
        allowVoice={lesson.aiTeacher.allowVoice && (assignment?.allowVoice ?? true)}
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
            virtual: progress.virtual,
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
  )
}
