/**
 * Rule engine for "Check my step". Deterministic, offline, unit-tested.
 * Evaluation order: unsafe rules first, then all others.
 * Spec: docs/LESSON-SPEC.md §7
 */
import type { Check, Lesson, Material, Step } from '@/content/types'
import type { Inventory } from '@/features/finder/inventory'

/** Detector trust snapshot (see useDetector.health). */
export interface DetectorTrust {
  ready: boolean
  fresh: boolean
  labels: ReadonlySet<string>
}

export type MaterialSource = 'detected' | 'manual' | 'substitute' | 'virtual' | 'none'

export interface MaterialState {
  count: number
  source: MaterialSource
}

export interface ColorState {
  label: string | null
  uncertain: boolean
}

export interface CheckContext {
  /** Keyed by lesson material id. */
  materials: Record<string, MaterialState | undefined>
  /** Confirmed detector classes in view (for forbidden-item checks). */
  detectedClasses: ReadonlySet<string>
  colors: Record<string, ColorState | undefined>
  previousColors?: Record<string, string | null | undefined>
  completedSteps: ReadonlySet<string>
  acknowledged: ReadonlySet<string>
  /** Check ids the group confirmed by self-report. */
  selfReports: ReadonlySet<string>
  /** Absent when there is no camera (Virtual Mode) or the detector never started. */
  detector?: DetectorTrust
}

/**
 * Can the camera vouch that `detectClass` is NOT on the table? Only if the detector is
 * running, has fresh results, and its model can actually recognize that class.
 */
export function cameraCanRuleOut(detectClass: string, d: DetectorTrust | undefined): boolean {
  return !!d && d.ready && d.fresh && d.labels.has(detectClass)
}

export type CheckOutcome = 'pass' | 'fail' | 'uncertain'

export interface CheckResult {
  check: Check
  outcome: CheckOutcome
}

export type StepStatus = 'correct' | 'not_yet' | 'unsafe' | 'uncertain'

export interface StepResult {
  status: StepStatus
  results: CheckResult[]
  /** First failing (or uncertain) check, for the feedback message and hints. */
  firstIssue?: Check
}

export function evaluateCheck(check: Check, ctx: CheckContext): CheckOutcome {
  switch (check.type) {
    case 'present': {
      const m = ctx.materials[check.material]
      return m && m.source !== 'none' && m.count >= (check.min ?? 1) ? 'pass' : 'fail'
    }
    case 'count': {
      const n = ctx.materials[check.material]?.count ?? 0
      return n >= check.min && (check.max === undefined || n <= check.max) ? 'pass' : 'fail'
    }
    case 'absent':
      if (ctx.detectedClasses.has(check.detectClass)) return 'fail'
      if (cameraCanRuleOut(check.detectClass, ctx.detector)) return 'pass'
      // The camera can't prove it is gone (no detector, stale frames, or the model
      // doesn't know the class): the group must confirm it themselves.
      return ctx.selfReports.has(check.id) ? 'pass' : 'uncertain'
    case 'color_in': {
      const c = ctx.colors[check.region]
      if (!c || c.label === null) return 'uncertain'
      if (check.labels.includes(c.label)) return 'pass'
      return c.uncertain ? 'uncertain' : 'fail'
    }
    case 'color_changed': {
      const c = ctx.colors[check.region]
      const prev = ctx.previousColors?.[check.region]
      if (!c || c.label === null || c.uncertain) return 'uncertain'
      if (prev === undefined || prev === null) return 'uncertain'
      return c.label !== prev ? 'pass' : 'fail'
    }
    case 'order':
      return ctx.completedSteps.has(check.after) ? 'pass' : 'fail'
    case 'ack':
      return ctx.acknowledged.has(check.safetyNote) ? 'pass' : 'fail'
    case 'self_report':
      return ctx.selfReports.has(check.id) ? 'pass' : 'fail'
  }
}

export function evaluateStep(step: Step, ctx: CheckContext): StepResult {
  const ordered = [
    ...step.checks.filter((c) => c.severity === 'unsafe'),
    ...step.checks.filter((c) => c.severity !== 'unsafe'),
  ]
  const results = ordered.map((check) => ({ check, outcome: evaluateCheck(check, ctx) }))
  const unsafe = results.find((r) => r.check.severity === 'unsafe' && r.outcome === 'fail')
  if (unsafe) return { status: 'unsafe', results, firstIssue: unsafe.check }
  const failed = results.find((r) => r.outcome === 'fail')
  if (failed) return { status: 'not_yet', results, firstIssue: failed.check }
  const unsure = results.find((r) => r.outcome === 'uncertain')
  if (unsure) return { status: 'uncertain', results, firstIssue: unsure.check }
  return { status: 'correct', results }
}

/**
 * Resolve each lesson material to a state using the inventory (detections + manual),
 * the ontology's substitutes, and the set of materials the group filled virtually.
 */
export function resolveMaterials(
  lesson: Lesson,
  inventory: Inventory,
  materials: ReadonlyMap<string, Material>,
  virtual: ReadonlySet<string>,
): Record<string, MaterialState> {
  const out: Record<string, MaterialState> = {}
  for (const lm of lesson.materials) {
    let count = 0
    let anyDetected = false
    for (const id of lm.materialIds) {
      const item = inventory.get(id)
      if (item) {
        count += item.count
        if (item.source === 'detected') anyDetected = true
      }
    }
    let source: MaterialSource = count === 0 ? 'none' : anyDetected ? 'detected' : 'manual'
    if (count === 0) {
      for (const id of lm.materialIds) {
        const sub = materials.get(id)?.substitutes.find((s) => inventory.has(s.id))
        if (sub) {
          count = inventory.get(sub.id)!.count
          source = 'substitute'
          break
        }
      }
    }
    if (count === 0 && virtual.has(lm.id)) {
      count = lm.quantity
      source = 'virtual'
    }
    out[lm.id] = { count, source }
  }
  return out
}
