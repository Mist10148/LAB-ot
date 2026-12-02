/**
 * Lesson player state machine (P3-02). Wraps the rule engine, logs process
 * events, persists progress for pause/resume, and computes the final score.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flattenSteps, getLesson, materialById } from '@/content'
import type { Lesson, Step } from '@/content/types'
import { makeEvent, type EventType } from '@/features/assessment/events'
import { scoreSession } from '@/features/assessment/scoring'
import type { Inventory } from '@/features/finder/inventory'
import {
  evaluateStep,
  resolveMaterials,
  type ColorState,
  type DetectorTrust,
  type StepResult,
} from '@/features/rules/engine'
import { db, recordEvent, saveSession, type SessionRecord } from '@/lib/db'
import { emptyProgress, loadSession, type PlayerProgress } from './session'

export interface CheckInputs {
  inventory: Inventory
  detectedClasses: ReadonlySet<string>
  colors?: Record<string, ColorState & { phRange?: string }>
  /** Detector trust at check time; omitted in Virtual Mode. */
  detector?: DetectorTrust
}

const EMPTY_INVENTORY: Inventory = new Map()

export function usePlayer(sessionId: string) {
  const [session, setSession] = useState<SessionRecord | null>(null)
  const [progress, setProgress] = useState<PlayerProgress>(emptyProgress())
  const [lastResult, setLastResult] = useState<StepResult | null>(null)
  const [loaded, setLoaded] = useState(false)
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
        const restored = { ...emptyProgress(), ...(s.state as PlayerProgress) }
        progressRef.current = restored
        setProgress(restored)
      }
      setLoaded(true)
    })
    return () => {
      alive = false
    }
  }, [sessionId])

  const lesson: Lesson | undefined = useMemo(
    () => (session ? getLesson(session.lessonId) : undefined),
    [session],
  )
  const steps = useMemo(() => (lesson ? flattenSteps(lesson) : []), [lesson])
  const step = steps[progress.stepIndex] as (Step & { stage: string }) | undefined

  const sessionId_ = session?.id
  const log = useCallback(
    (type: EventType, payload: Record<string, unknown> = {}, stepId?: string): Promise<void> => {
      if (!sessionId_) return Promise.resolve()
      const p = recordEvent(makeEvent(sessionId_, type, payload, stepId)).finally(() =>
        pendingWrites.current.delete(p),
      )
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
      await saveSession(updated)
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
      const pred = lesson?.predictions.find((p) => p.id === predictionId)
      log(
        'prediction_made',
        { predictionId, choice: optionId, correct: pred?.answer === optionId },
        step?.id,
      )
      update((p) => ({ ...p, predictions: { ...p.predictions, [predictionId]: optionId } }))
    },
    [lesson, log, step, update],
  )

  const fillVirtual = useCallback(
    (materialId: string) => {
      log('gap_filled', { materialId, how: 'virtual' }, step?.id)
      update((p) => ({ ...p, virtual: [...new Set([...p.virtual, materialId])] }))
    },
    [log, step, update],
  )

  const confirmManual = useCallback(
    (materialId: string) => {
      if (!progressRef.current.loggedMaterials.includes(materialId))
        log('material_detected', { materialId, source: 'manual' }, step?.id)
      update((p) => ({
        ...p,
        manual: [...new Set([...p.manual, materialId])],
        loggedMaterials: [...new Set([...p.loggedMaterials, materialId])],
      }))
    },
    [log, step, update],
  )

  /** Apply the expected virtual result for this step's regions (mixed reality / Virtual Mode). */
  const applyVirtualResult = useCallback(() => {
    const regions = step?.result?.regions
    if (!regions || !lesson) return
    update((p) => {
      const colors = { ...p.colors }
      for (const [region, label] of Object.entries(regions)) {
        const band = lesson.colorTable?.find((c) => c.label === label)
        colors[region] = { label, uncertain: false, phRange: band?.phRange, source: 'virtual' }
      }
      return { ...p, colors }
    })
  }, [lesson, step, update])

  const setColors = useCallback(
    (
      readings: Record<string, ColorState & { phRange?: string }>,
      source: 'camera' | 'virtual' = 'camera',
    ) =>
      update((p) => {
        const previousColors = { ...p.previousColors }
        const colors = { ...p.colors }
        for (const [region, r] of Object.entries(readings)) {
          previousColors[region] = p.colors[region]?.label ?? null
          colors[region] = { ...r, source }
        }
        return { ...p, colors, previousColors }
      }),
    [update],
  )

  const recordObservations = useCallback(
    (regions: string[]) => {
      for (const region of regions) {
        const c = progressRef.current.colors[region]
        if (c?.label)
          log(
            'observation_recorded',
            { region, label: c.label, phRange: c.phRange, source: c.source },
            step?.id,
          )
      }
    },
    [log, step],
  )

  const answerReflection = useCallback(
    (reflectionId: string, answer: string[] | string) => {
      const r = lesson?.reflections.find((x) => x.id === reflectionId)
      let correct: boolean | null = null
      if (r && Array.isArray(answer) && r.answer) {
        correct =
          r.type === 'order'
            ? answer.join(',') === r.answer.join(',')
            : answer.length === r.answer.length && r.answer.every((a) => answer.includes(a))
      }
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
      const inv: Inventory = new Map(inputs.inventory)
      // Manual confirmations ("We have it") map to the lesson material's first ontology id.
      for (const id of p.manual) {
        const lm = lesson.materials.find((m) => m.id === id)
        const mid = lm?.materialIds[0]
        if (mid && !inv.has(mid))
          inv.set(mid, { materialId: mid, count: lm.quantity, source: 'manual' })
      }
      const materials = resolveMaterials(lesson, inv, materialById, new Set(p.virtual))
      const colors = { ...p.colors, ...(inputs.colors ?? {}) }
      const result = evaluateStep(step, {
        materials,
        detectedClasses: inputs.detectedClasses,
        colors,
        previousColors: p.previousColors,
        completedSteps: new Set(p.completedSteps),
        acknowledged: new Set(p.acknowledged),
        selfReports: new Set(p.selfReports),
        detector: inputs.detector,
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
    [lesson, step, session, log, update],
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

  /** Record an AI Teacher hint (level from hint ladder). */
  const recordAiHint = useCallback(
    (question: string) => {
      if (!step) return 0
      const level = Math.min(progressRef.current.hintsUsed[step.id] ?? 0, 2)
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

  const canAdvance = useMemo(() => {
    if (!step) return false
    if (progress.completedSteps.includes(step.id)) return true
    if (step.checks.length) return lastResult?.status === 'correct'
    if (step.predictions?.length) return step.predictions.every((id) => progress.predictions[id])
    if (step.reflections?.length)
      return step.reflections.every((id) => progress.reflections[id] !== undefined)
    if (step.observe?.length) return step.observe.every((r) => progress.colors[r]?.label)
    return true
  }, [step, progress, lastResult])

  const next = useCallback(async () => {
    if (!step || !lesson || !session) return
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
      update((prev) => ({ ...prev, completedSteps: completed }), {
        status: 'completed',
        completedAt: Date.now(),
        score,
        flag: null,
      })
      return 'done' as const
    }
    update((prev) => ({ ...prev, completedSteps: completed, stepIndex: prev.stepIndex + 1 }), {
      flag: null,
    })
    return 'next' as const
  }, [step, lesson, session, steps.length, log, update])

  const back = useCallback(() => {
    setLastResult(null)
    update((p) => ({ ...p, stepIndex: Math.max(0, p.stepIndex - 1) }))
  }, [update])

  return {
    loaded,
    session,
    lesson,
    steps,
    step,
    progress,
    lastResult,
    canAdvance,
    actions: {
      acknowledge,
      setSelfReport,
      predict,
      fillVirtual,
      confirmManual,
      applyVirtualResult,
      setColors,
      recordObservations,
      answerReflection,
      check,
      takeHint,
      recordAiHint,
      reportAiReply,
      next,
      back,
    },
  }
}
