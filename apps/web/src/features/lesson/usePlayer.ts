/**
 * Lesson player state machine (P3-02). Wraps the rule engine, logs process
 * events, persists progress for pause/resume, and computes the final score.
 */
import { demoLesson } from '@/content/demo'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  catalogById,
  flattenSteps,
  getLesson,
  hazardsFile,
  materialById,
  materialsFile,
  useLessonsVersion,
} from '@/content'
import type { Lesson, Mode, Step } from '@/content/types'
import { makeEvent, type EventType } from '@/features/assessment/events'
import { predictionCorrect, reflectionCorrect, scoreSession } from '@/features/assessment/scoring'
import type { Inventory } from '@/features/finder/inventory'
import {
  evaluateStep,
  resolveMaterials,
  type ColorState,
  type DetectorTrust,
  type MaterialState,
  type StepResult,
} from '@/features/rules/engine'
import { db, recordEvent, saveSession, type SessionRecord } from '@/lib/db'
import { kitStatus } from './kitGate'
import { withAcceptedSubstitutes } from './substitutes'
import { stepSupervision, supervisionNoteId } from './supervision'
import { switchTargets } from './modes'
import {
  applyReadings,
  emptyProgress,
  loadSession,
  progressForMode,
  restoreProgress,
  virtualForMode,
  type PlayerProgress,
} from './session'
import { initialContents, virtualSetup, type BenchContents } from '@/features/rules/reactions'
import {
  paperPassed,
  paperUse,
  selfReportIds,
  withoutPaperCheck,
  withPaperCheck,
  withPaperUse,
  type PaperUse,
} from '@/features/paper/stepResult'
import { paperStageAt } from '@/features/paper/lessons'
import { useClassroom } from '@/features/classroom/store'
import type { PaperSetup } from '../../../../../supabase/functions/_shared/paper-setups.ts'

export interface CheckInputs {
  inventory: Inventory
  detectedClasses: ReadonlySet<string>
  colors?: Record<string, ColorState & { phRange?: string }>
  /** Detector trust at check time; omitted in Virtual Mode. */
  detector?: DetectorTrust
}

const EMPTY_INVENTORY: Inventory = new Map()

/**
 * Merge the group's manual confirmations ("We have it") into the camera inventory.
 * Manual entries always win: the item counts as the full lesson quantity, even when
 * the camera only saw some of them (e.g. 3 of 5 clear cups).
 */
export function withManual(
  lesson: Lesson,
  inventory: Inventory,
  manual: readonly string[],
): Inventory {
  const inv: Inventory = new Map(inventory)
  for (const id of manual) {
    const lm = lesson.materials.find((m) => m.id === id)
    const mid = lm?.materialIds[0]
    if (!lm || !mid) continue
    const seen = inv.get(mid)?.count ?? 0
    if (seen < lm.quantity) inv.set(mid, { materialId: mid, count: lm.quantity, source: 'manual' })
  }
  return inv
}

/**
 * Drop camera matches the group marked as wrong ("Not right"), for example an earphone
 * case read as a clear cup. Only camera sources are dropped: an item the group then
 * confirms by hand still counts.
 */
export function withoutRejected(
  lesson: Lesson,
  states: Record<string, MaterialState>,
  rejected: readonly string[],
  manual: readonly string[] = [],
): Record<string, MaterialState> {
  if (!rejected.length) return states
  const out = { ...states }
  for (const id of rejected) {
    const st = out[id]
    if (!st || (st.source !== 'detected' && st.source !== 'substitute')) continue
    const lm = lesson.materials.find((m) => m.id === id)
    // "We have it" still counts the full quantity; otherwise the item is missing.
    out[id] =
      manual.includes(id) && lm
        ? { count: lm.quantity, source: 'manual' }
        : { count: 0, source: 'none' }
  }
  return out
}

export function usePlayer(sessionId: string) {
  const [session, setSession] = useState<SessionRecord | null>(null)
  const [progress, setProgress] = useState<PlayerProgress>(emptyProgress())
  const [lastResult, setLastResult] = useState<StepResult | null>(null)
  const [loaded, setLoaded] = useState(false)
  /** Set when the device refused a write (storage full, private mode). */
  const [saveError, setSaveError] = useState(false)
  /** Guards next()/Finish against double taps. */
  const advancing = useRef(false)
  const progressRef = useRef(progress)
  const sessionRef = useRef<SessionRecord | null>(null)
  /** Event writes still in flight; awaited before scoring. */
  const pendingWrites = useRef(new Set<Promise<void>>())

  useEffect(() => {
    let alive = true
    void loadSession(sessionId).then((s) => {
      if (!alive) return
      if (s) {
        sessionRef.current = s
        setSession(s)
        const restored = restoreProgress(s.state, s.mode)
        progressRef.current = restored
        setProgress(restored)
      }
      setLoaded(true)
    })
    return () => {
      alive = false
    }
  }, [sessionId])

  const lessonsVersion = useLessonsVersion()
  // A demo session runs the lesson's short demo path (P8-212), derived from the full lesson.
  const lesson: Lesson | undefined = useMemo(
    () => {
      const full = session ? getLesson(session.lessonId) : undefined
      return full && session?.demo && full.demo ? demoLesson(full) : full
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-read when custom lessons load (B-99)
    [session, lessonsVersion],
  )
  const steps = useMemo(() => (lesson ? flattenSteps(lesson) : []), [lesson])
  const step = steps[progress.stepIndex] as (Step & { stage: string }) | undefined

  /**
   * Paper Mode at this step (P7-21, P7-25): offered only at a drawable setup step of a
   * Virtual session, with the flag on and Virtual allowed by the session's assignment. On
   * the paper path the step's self-reports are answered by the saved setup check alone.
   */
  const allowedModes = useClassroom((c) =>
    session?.assignmentId
      ? c.assignments.find((x) => x.id === session.assignmentId)?.allowedModes
      : undefined,
  )
  const paperStage = paperStageAt(lesson, step, { mode: session?.mode, allowed: allowedModes })
  const onPaper = !!paperStage && !!step && paperUse(progress, step.id) === 'paper'
  const paperOk = onPaper && !!lesson && !!step && paperPassed(progress, lesson.id, step.id)
  /** Self-reports as the step's checks see them: on paper, only a passing setup counts. */
  const reportsFor = useCallback(
    (p: PlayerProgress): Set<string> => {
      if (!onPaper || !lesson || !step) return new Set(p.selfReports)
      const own = selfReportIds(step)
      const rest = p.selfReports.filter((id) => !own.includes(id))
      return new Set(paperPassed(p, lesson.id, step.id) ? [...rest, ...own] : rest)
    },
    [onPaper, lesson, step],
  )

  /** Adult supervision this step needs for what the group is using (sharp, chemical, hot). */
  const sessionMode = session?.mode
  const supervisionFor = useCallback(
    (p: PlayerProgress) =>
      lesson && step && sessionMode
        ? stepSupervision(lesson, step, {
            mode: sessionMode,
            substitutes: p.substitutes,
            materials: materialById,
            catalog: catalogById,
            hazards: hazardsFile,
          })
        : [],
    [lesson, step, sessionMode],
  )

  const sessionId_ = session?.id
  const log = useCallback(
    (type: EventType, payload: Record<string, unknown> = {}, stepId?: string): Promise<void> => {
      if (!sessionId_) return Promise.resolve()
      // A failed write must not become an unhandled rejection or block scoring.
      const p = recordEvent(makeEvent(sessionId_, type, payload, stepId))
        .catch((err: unknown) => {
          console.error('Sinag: could not save event', type, err)
          setSaveError(true)
        })
        .finally(() => pendingWrites.current.delete(p))
      pendingWrites.current.add(p)
      return p
    },
    [sessionId_],
  )

  /** Persist progress (and optional session fields). Builds on the latest session so patches never drop. */
  const persist = useCallback(
    async (next: PlayerProgress, patch: Partial<SessionRecord> = {}) => {
      const base = sessionRef.current
      if (!base) return
      const updated: SessionRecord = {
        ...base,
        ...patch,
        state: next,
        currentStepId: steps[next.stepIndex]?.id ?? null,
        updatedAt: Date.now(),
      }
      sessionRef.current = updated
      setSession(updated)
      try {
        await saveSession(updated)
      } catch (err) {
        console.error('Sinag: could not save progress', err)
        setSaveError(true)
      }
    },
    [steps],
  )

  const update = useCallback(
    (fn: (p: PlayerProgress) => PlayerProgress, patch?: Partial<SessionRecord>) => {
      const next = fn(progressRef.current)
      progressRef.current = next
      setProgress(next)
      void persist(next, patch)
      return next
    },
    [persist],
  )

  // ---------- actions ----------

  const acknowledge = useCallback(
    (noteId: string) => {
      if (progressRef.current.acknowledged.includes(noteId)) return
      log('safety_ack', { noteId }, step?.id)
      update((p) => ({ ...p, acknowledged: [...p.acknowledged, noteId] }))
    },
    [log, step, update],
  )

  const setSelfReport = useCallback(
    (checkId: string, on: boolean) =>
      update((p) => ({
        ...p,
        selfReports: on
          ? [...new Set([...p.selfReports, checkId])]
          : p.selfReports.filter((x) => x !== checkId),
      })),
    [update],
  )

  const predict = useCallback(
    (predictionId: string, optionId: string) => {
      // A prediction is locked once its step is done: no changing it after seeing the result.
      if (step && progressRef.current.completedSteps.includes(step.id)) return
      // Tapping the option that is already chosen changes nothing (and logs nothing).
      if (progressRef.current.predictions[predictionId] === optionId) return
      const pred = lesson?.predictions.find((p) => p.id === predictionId)
      log(
        'prediction_made',
        { predictionId, choice: optionId, correct: predictionCorrect(pred, optionId) ?? false },
        step?.id,
      )
      update((p) => ({ ...p, predictions: { ...p.predictions, [predictionId]: optionId } }))
    },
    [lesson, log, step, update],
  )

  /**
   * The group confirms it has a material: by hand ("We have it", the Full Kit checklist)
   * or by accepting what the camera saw (`source: 'detected'`).
   */
  const confirmManual = useCallback(
    (materialId: string, source: 'manual' | 'detected' = 'manual') => {
      if (!progressRef.current.loggedMaterials.includes(materialId))
        log('material_detected', { materialId, source, confirmedBy: 'group' }, step?.id)
      update((p) => ({
        ...p,
        manual: [...new Set([...p.manual, materialId])],
        loggedMaterials: [...new Set([...p.loggedMaterials, materialId])],
      }))
    },
    [log, step, update],
  )

  /**
   * The group answered "Is this a beaker or a cup?" (docs/plans/scan-accuracy.md §8).
   * Logged like a manual confirmation, with the question; "Neither" logs nothing, as
   * "that's not right" does.
   */
  const answerScanQuestion = useCallback(
    (answer: string | null, question: readonly [string, string]) => {
      if (!answer) return
      const materialId = materialsFile.materials.find((m) => m.detectClasses.includes(answer))?.id
      if (!materialId) return
      log(
        'material_detected',
        { materialId, source: 'manual', confirmedBy: 'group', question: [...question], answer },
        step?.id,
      )
    },
    [log, step],
  )

  /**
   * The group answered "What's in it?" for a container the camera confirmed (P8-209).
   * It counts as the group's confirmation, logged like any other answer to a scan
   * question, never as a camera detection. A material that needs an adult keeps its
   * supervision whatever the camera says next (supervision.ts reads the lesson, not
   * the scan).
   */
  const confirmContents = useCallback(
    (lessonMaterialId: string, container: string) => {
      if (!progressRef.current.loggedMaterials.includes(lessonMaterialId))
        log(
          'material_detected',
          {
            materialId: lessonMaterialId,
            source: 'manual',
            confirmedBy: 'group',
            question: [container, 'contents'],
            answer: lessonMaterialId,
          },
          step?.id,
        )
      update((p) => ({
        ...p,
        manual: [...new Set([...p.manual, lessonMaterialId])],
        loggedMaterials: [...new Set([...p.loggedMaterials, lessonMaterialId])],
      }))
    },
    [log, step, update],
  )

  /** Untick a Full Kit checklist item before the lesson starts. */
  const unconfirmManual = useCallback(
    (materialId: string) => {
      update((p) => ({ ...p, manual: p.manual.filter((m) => m !== materialId) }))
    },
    [update],
  )

  /**
   * Continue this session in another mode without restarting (P5-11). `allowed` is what
   * the lesson, the device and the teacher's assignment permit; anything else is refused.
   * The session id, its start event and the group's progress stay as they are.
   */
  const switchMode = useCallback(
    (to: Mode, allowed: readonly Mode[]): boolean => {
      const s = sessionRef.current
      if (!s || !lesson || !switchTargets(s.mode, allowed).includes(to)) return false
      if (!lesson.modes.includes(to)) return false
      update((p) => progressForMode(lesson, p, to), { mode: to })
      return true
    },
    [lesson, update],
  )

  /**
   * Improvised (P5-12): the group accepts a documented substitute for a material it does
   * not have. Only ids offered by `substituteOptions` reach here.
   */
  const acceptSubstitute = useCallback(
    (materialId: string, substituteId: string) => {
      if (sessionRef.current?.mode !== 'improvised') return
      log('gap_filled', { materialId, how: 'substitute', substituteId }, step?.id)
      update((p) => ({
        ...p,
        substitutes: { ...(p.substitutes ?? {}), [materialId]: substituteId },
      }))
    },
    [log, step, update],
  )

  /** Undo an accepted substitute during preparation. */
  const clearSubstitute = useCallback(
    (materialId: string) => {
      update((p) => {
        const { [materialId]: _gone, ...rest } = p.substitutes ?? {}
        return { ...p, substitutes: rest }
      })
    },
    [update],
  )

  /**
   * Finish the preparation check (Full Kit or Improvised); refused while a required
   * material is neither confirmed nor, in Improvised, covered by an accepted substitute.
   */
  const finishKitCheck = useCallback((): boolean => {
    const p = progressRef.current
    const subs = sessionRef.current?.mode === 'improvised' ? p.substitutes : undefined
    if (!lesson || !kitStatus(lesson, p.manual, {}, subs).ready) return false
    update((q) => ({ ...q, kitReady: true }))
    return true
  }, [lesson, update])

  /** The group says the camera is wrong about this material: stop counting the camera's match. */
  const rejectDetection = useCallback(
    (materialId: string) => {
      update((p) => ({
        ...p,
        rejected: [...new Set([...(p.rejected ?? []), materialId])],
      }))
    },
    [update],
  )

  /** Apply the expected virtual result for this step's regions (Virtual mode only, P5-13). */
  const applyVirtualResult = useCallback(() => {
    const regions = step?.result?.regions
    if (!regions || !lesson || sessionRef.current?.mode !== 'virtual') return
    update((p) => {
      const colors = { ...p.colors }
      for (const [region, label] of Object.entries(regions)) {
        const band = lesson.colorTable?.find((c) => c.label === label)
        colors[region] = { label, uncertain: false, phRange: band?.phRange, source: 'virtual' }
      }
      return { ...p, colors }
    })
  }, [lesson, step, update])

  /** Save what the virtual bench holds after a pour (P8-30). */
  const setBench = useCallback((bench: BenchContents) => update((p) => ({ ...p, bench })), [update])

  /**
   * Paper Mode (P7-21): draw this step's setup on paper, or use the on-screen bench. Either
   * way the step's own checks must be passed again (P7-25): the bench is not a pass.
   */
  const setPaperUse = useCallback(
    (use: PaperUse) => {
      if (!step || !paperStage) return
      setLastResult(null)
      update((p) => withPaperUse(p, step.id, use))
    },
    [step, paperStage, update],
  )

  /**
   * Save the setup the students checked for this step's drawing (P7-21, P7-25). Only on
   * the paper path of a drawable step; the result is worked out from the setup itself.
   */
  const recordPaperCheck = useCallback(
    (setup: PaperSetup): boolean => {
      if (!lesson || !step || !onPaper) return false
      if (!withPaperCheck(progressRef.current, lesson, step, setup)) return false
      setLastResult(null)
      update((p) => withPaperCheck(p, lesson, step, setup) ?? p)
      return true
    },
    [lesson, step, onPaper, update],
  )

  /** The drawing changed (edited, new draft, new page): its old result no longer counts. */
  const invalidatePaperCheck = useCallback(() => {
    if (!step || !paperStage) return
    const p = progressRef.current
    if (withoutPaperCheck(p, step.id) === p) return
    setLastResult(null)
    update((q) => withoutPaperCheck(q, step.id))
  }, [step, paperStage, update])

  const setColors = useCallback(
    (
      readings: Record<string, ColorState & { phRange?: string }>,
      source: 'camera' | 'virtual' = 'camera',
    ) => {
      // Simulated readings belong to Virtual mode only (P5-13).
      if (source === 'virtual' && sessionRef.current?.mode !== 'virtual') return
      update((p) => ({
        ...p,
        ...applyReadings(
          p,
          Object.fromEntries(Object.entries(readings).map(([k, r]) => [k, { ...r, source }])),
          step?.id ?? '',
        ),
      }))
    },
    [update, step?.id],
  )

  const recordObservations = useCallback(
    (regions: string[]) => {
      for (const region of regions) {
        const c = progressRef.current.colors[region]
        // An unsure reading (bad light, tinted card, empty cup) is not an observation.
        if (c?.label && !c.uncertain)
          log(
            'observation_recorded',
            { region, label: c.label, alt: c.alt, phRange: c.phRange, source: c.source },
            step?.id,
          )
      }
    },
    [log, step],
  )

  const answerReflection = useCallback(
    (reflectionId: string, answer: string[] | string) => {
      const r = lesson?.reflections.find((x) => x.id === reflectionId)
      // The same rule the server uses to recompute the score.
      const correct = reflectionCorrect(r, answer)
      log('reflection_answered', { reflectionId, answer, correct }, step?.id)
      update((p) => ({ ...p, reflections: { ...p.reflections, [reflectionId]: answer } }))
    },
    [lesson, log, step, update],
  )

  /** Run "Check my step" with the latest camera inputs. */
  const check = useCallback(
    (
      inputs: CheckInputs = { inventory: EMPTY_INVENTORY, detectedClasses: new Set() },
    ): StepResult | null => {
      if (!lesson || !step || !session) return null
      const p = progressRef.current
      const benchSetup = virtualSetup(lesson)
      // A step with sharp items, chemicals or hot water waits for the adult's confirmation:
      // nothing is checked or logged before it.
      if (supervisionFor(p).length && !p.acknowledged.includes(supervisionNoteId(step.id)))
        return null
      const inv = withManual(lesson, inputs.inventory, p.manual)
      const materials = withAcceptedSubstitutes(
        lesson,
        withoutRejected(
          lesson,
          resolveMaterials(lesson, inv, materialById, new Set(virtualForMode(session.mode, p))),
          p.rejected ?? [],
          p.manual,
        ),
        p.substitutes,
      )
      // Fresh camera readings replace the old ones; remember what they replaced so
      // color_changed checks compare against the right reading.
      const { colors, previousColors, colorBaselineStep } = applyReadings(
        p,
        Object.fromEntries(
          Object.entries(inputs.colors ?? {}).map(([k, r]) => [
            k,
            { ...r, source: 'camera' as const },
          ]),
        ),
        step.id,
      )
      const result = evaluateStep(step, {
        materials,
        detectedClasses: inputs.detectedClasses,
        colors,
        previousColors,
        completedSteps: new Set(p.completedSteps),
        acknowledged: new Set(p.acknowledged),
        selfReports: reportsFor(p),
        detector: inputs.detector,
        // A `bench` check reads what was really poured: Virtual only, and not on the paper
        // path, where the saved setup check stands in for the bench.
        bench:
          benchSetup && session.mode === 'virtual' && !onPaper
            ? (p.bench ?? initialContents(benchSetup))
            : undefined,
      })
      setLastResult(result)

      // Log newly present materials once.
      const newlyLogged: string[] = []
      for (const [id, st] of Object.entries(materials)) {
        if (st.source !== 'none' && !p.loggedMaterials.includes(id)) {
          log('material_detected', { materialId: id, source: st.source, count: st.count }, step.id)
          newlyLogged.push(id)
        }
      }

      const attempt = (p.attempts[step.id] ?? 0) + 1
      log(
        'check_attempt',
        {
          attempt,
          result: result.status,
          failedRules: result.results.filter((r) => r.outcome === 'fail').map((r) => r.check.id),
        },
        step.id,
      )
      if (result.status === 'unsafe')
        log('safety_violation', { ruleId: result.firstIssue?.id }, step.id)
      const wasFailing = p.failedSinceHint[step.id]
      if (result.status === 'correct' && wasFailing)
        log('self_correction', { stepId: step.id, attempts: attempt }, step.id)

      const flag =
        result.status === 'unsafe'
          ? 'safety'
          : result.status === 'not_yet' && attempt >= 3
            ? 'stuck'
            : null
      update(
        (prev) => ({
          ...prev,
          colors,
          previousColors,
          colorBaselineStep,
          attempts: { ...prev.attempts, [step.id]: attempt },
          failedSinceHint: {
            ...prev.failedSinceHint,
            [step.id]:
              result.status === 'not_yet'
                ? true
                : result.status === 'correct'
                  ? false
                  : (prev.failedSinceHint[step.id] ?? false),
          },
          loggedMaterials: [...prev.loggedMaterials, ...newlyLogged],
        }),
        { flag },
      )
      return result
    },
    [lesson, step, session, log, update, supervisionFor, reportsFor, onPaper],
  )

  /** Show the next offline hint for the current issue (hint ladder). Returns the hint text index. */
  const takeHint = useCallback(() => {
    if (!step) return 0
    const level = progressRef.current.hintsUsed[step.id] ?? 0
    const checkId = lastResult?.firstIssue?.id
    const issueKey = `${step.id}:${checkId ?? ''}`
    void log('hint_used', { level: Math.min(level, 2), source: 'offline', checkId }, step.id)
    update((p) => ({
      ...p,
      hintsUsed: { ...p.hintsUsed, [step.id]: level + 1 },
      issueHints: { ...p.issueHints, [issueKey]: (p.issueHints[issueKey] ?? 0) + 1 },
      failedSinceHint: { ...p.failedSinceHint, [step.id]: false },
    }))
    return level
  }, [step, lastResult, log, update])

  /**
   * Record an AI Lab Guide question. Only questions asked while a check is failing climb
   * the hint ladder (and can cost the Independent star); a general or safety question
   * is logged at level 0 so the teacher still sees it among the most-asked questions.
   */
  const recordAiHint = useCallback(
    (question: string, countsAsHint = true, rung?: number) => {
      if (!step) return 0
      if (!countsAsHint) {
        log('hint_used', { level: 0, source: 'ai', question, general: true }, step.id)
        return 0
      }
      // Record the rung the reply actually used (it depends on the teacher's hint setting),
      // so the score and the Independent star match the help the group really got.
      const level = Math.max(0, Math.min(rung ?? progressRef.current.hintsUsed[step.id] ?? 0, 2))
      log('hint_used', { level, source: 'ai', question }, step.id)
      update((p) => ({
        ...p,
        hintsUsed: { ...p.hintsUsed, [step.id]: (p.hintsUsed[step.id] ?? 0) + 1 },
        failedSinceHint: { ...p.failedSinceHint, [step.id]: false },
      }))
      return level
    },
    [step, log, update],
  )

  /** Student flagged an AI reply (PRIVACY §6): stored as an event so the teacher sees it. */
  const reportAiReply = useCallback(
    (text: string) => void log('ai_reported', { text: text.slice(0, 1000) }, step?.id),
    [log, step],
  )

  const supervision = useMemo(() => supervisionFor(progress), [supervisionFor, progress])
  const supervised =
    !step || !supervision.length || progress.acknowledged.includes(supervisionNoteId(step.id))

  const canAdvance = useMemo(() => {
    if (!step) return false
    if (progress.completedSteps.includes(step.id)) return true
    if (!supervised) return false
    // On the paper path the step opens only while its saved setup passes (P7-25).
    if (onPaper && !paperOk) return false
    if (step.checks.length) return lastResult?.status === 'correct'
    if (step.predictions?.length) return step.predictions.every((id) => progress.predictions[id])
    if (step.reflections?.length)
      return step.reflections.every((id) => progress.reflections[id] !== undefined)
    if (step.observe?.length)
      return step.observe.every((r) => progress.colors[r]?.label && !progress.colors[r]?.uncertain)
    return true
  }, [step, progress, lastResult, supervised, onPaper, paperOk])
  const canAdvanceRef = useRef(false)
  canAdvanceRef.current = canAdvance

  const next = useCallback(async () => {
    if (!step || !lesson || !session || advancing.current) return
    // Only what the Next button allows: never a step whose checks (or setup) are not done.
    if (!canAdvanceRef.current) return
    // A double tap on Finish must not log session_completed (and score) twice.
    advancing.current = true
    try {
      const p = progressRef.current
      if (!p.completedSteps.includes(step.id))
        void log('step_completed', { stepId: step.id }, step.id)
      const completed = [...new Set([...p.completedSteps, step.id])]
      setLastResult(null)
      if (p.stepIndex + 1 >= steps.length) {
        void log('session_completed', {})
        // Every event must be stored before scoring reads them back.
        await Promise.all([...pendingWrites.current])
        const events = await db.events.where('sessionId').equals(session.id).toArray()
        const score = scoreSession(lesson, events)
        const done = { ...progressRef.current, completedSteps: completed }
        progressRef.current = done
        setProgress(done)
        // Wait for the save so the summary page never reads a half-finished session.
        await persist(done, { status: 'completed', completedAt: Date.now(), score, flag: null })
        return 'done' as const
      }
      update((prev) => ({ ...prev, completedSteps: completed, stepIndex: prev.stepIndex + 1 }), {
        flag: null,
      })
      return 'next' as const
    } finally {
      advancing.current = false
    }
  }, [step, lesson, session, steps.length, log, update, persist])

  const back = useCallback(() => {
    setLastResult(null)
    update((p) => ({ ...p, stepIndex: Math.max(0, p.stepIndex - 1) }))
  }, [update])

  /**
   * Jump back to the first step of an earlier stage (the camera stage's stepper). Only
   * backwards: a later stage never opens this way, so no Check or safety step is skipped.
   * Completed steps and check records stay as they are, like Back.
   */
  const goToStage = useCallback(
    (stage: string) => {
      const target = stageJump(
        steps as Array<{ stage?: string }>,
        stage,
        progressRef.current.stepIndex,
      )
      if (target === null) return
      setLastResult(null)
      update((p) => ({ ...p, stepIndex: target }))
    },
    [steps, update],
  )

  return {
    loaded,
    session,
    lesson,
    steps,
    step,
    progress,
    lastResult,
    canAdvance,
    /** Paper Mode at this step: its stage (null when not offered), the path and the result. */
    paper: { stage: paperStage, onPaper, passed: paperOk },
    /** Why this step needs an adult watching (sharp, chemical, hot); empty when it doesn't. */
    supervision,
    supervised,
    saveError,
    actions: {
      acknowledge,
      setSelfReport,
      predict,
      confirmManual,
      confirmContents,
      answerScanQuestion,
      unconfirmManual,
      finishKitCheck,
      acceptSubstitute,
      clearSubstitute,
      switchMode,
      rejectDetection,
      applyVirtualResult,
      setBench,
      setPaperUse,
      recordPaperCheck,
      invalidatePaperCheck,
      setColors,
      recordObservations,
      answerReflection,
      check,
      takeHint,
      recordAiHint,
      reportAiReply,
      next,
      back,
      goToStage,
    },
  }
}

/**
 * Where the camera stage's stepper may jump: the first step of `stage`, only when that is
 * before `current`. null for the current stage, a later one, or one the lesson lacks.
 */
export function stageJump(
  steps: ReadonlyArray<{ stage?: string }>,
  stage: string,
  current: number,
): number | null {
  const target = steps.findIndex((s) => s.stage === stage)
  return target >= 0 && target < current ? target : null
}
