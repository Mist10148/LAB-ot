/**
 * Rule engine for "Check my step". Deterministic, offline, unit-tested.
 * Evaluation order: unsafe rules first, then all others.
 * Spec: docs/LESSON-SPEC.md §7
 */
import type { Check, Lesson, Material, Step } from '@/content/types'
import type { Inventory } from '@/features/finder/inventory'
import type { BenchContents } from '@/features/rules/reactions'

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
  /**
   * What the Virtual bench holds, for `bench` checks. Absent outside Virtual (and on the
   * paper path), where a `bench` check does not apply and the step's other checks decide.
   */
  bench?: BenchContents
}

/**
 * Can the camera vouch that `detectClass` is NOT on the table? Only if the detector is
 * running, has fresh results, and its model can actually recognize that class.
 */
export function cameraCanRuleOut(detectClass: string, d: DetectorTrust | undefined): boolean {
  return !!d && d.ready && d.fresh && d.labels.has(detectClass)
}

/**
 * A missing material only counts as a real "not yet" when the camera had a fair chance
 * to see it. While the detector is still loading or has no fresh frames, the group has
 * not done anything wrong: report "uncertain" instead of a scored failure. Materials the
 * group confirmed by hand, and virtual materials in Virtual mode, are never affected.
 */
function detectorWarmingUp(m: MaterialState | undefined, d: DetectorTrust | undefined): boolean {
  if (!d) return false
  if (m && (m.source === 'manual' || m.source === 'virtual')) return false
  return !d.ready || !d.fresh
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
      if (m && m.source !== 'none' && m.count >= (check.min ?? 1)) return 'pass'
      return detectorWarmingUp(m, ctx.detector) ? 'uncertain' : 'fail'
    }
    case 'count': {
      const m = ctx.materials[check.material]
      const n = m?.count ?? 0
      if (n >= check.min && (check.max === undefined || n <= check.max)) return 'pass'
      // Too many is a real problem; too few may just be the camera warming up.
      if (check.max !== undefined && n > check.max) return 'fail'
      return detectorWarmingUp(m, ctx.detector) ? 'uncertain' : 'fail'
    }
    case 'absent':
      if (ctx.detectedClasses.has(check.detectClass)) return 'fail'
      if (cameraCanRuleOut(check.detectClass, ctx.detector)) return 'pass'
      // The camera can't prove it is gone (no detector, stale frames, or the model
      // doesn't know the class): the group must confirm it themselves.
      return ctx.selfReports.has(check.id) ? 'pass' : 'uncertain'
    case 'color_in': {
      const c = ctx.colors[check.region]
      // An unreliable reading (too far from every band, or a bad white card) never
      // passes: an empty or unreacted cup can sit nearest to an accepted band.
      if (!c || c.label === null || c.uncertain) return 'uncertain'
      return check.labels.includes(c.label) ? 'pass' : 'fail'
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
    case 'bench': {
      // Judged from what was really poured, so ticking a box can never stand in for it.
      if (!ctx.bench) return 'pass'
      if (check.stirred && !ctx.bench[check.vessel]?.stirred) return 'fail'
      const ml = ctx.bench[check.vessel]?.contents[check.liquid] ?? 0
      const least = check.min ?? (check.max === undefined ? 1e-6 : 0)
      return ml >= least && (check.max === undefined || ml <= check.max) ? 'pass' : 'fail'
    }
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
 * the ontology's substitutes, and the virtual materials. Pass the virtual set only in
 * Virtual mode (`virtualForMode`, P5-13); physical modes pass an empty set.
 */
export function resolveMaterials(
  lesson: Lesson,
  inventory: Inventory,
  materials: ReadonlyMap<string, Material>,
  virtual: ReadonlySet<string>,
): Record<string, MaterialState> {
  const out: Record<string, MaterialState> = {}
  // Inventory items already used for a role. One physical item can't fill two roles
  // (e.g. a single bottle as both the container and the funnel).
  const claimed = new Set<string>()
  const pending: typeof lesson.materials = []
  for (const lm of lesson.materials) {
    let count = 0
    let anyDetected = false
    for (const id of lm.materialIds) {
      const item = inventory.get(id)
      if (item) {
        count += item.count
        claimed.add(id)
        if (item.source === 'detected') anyDetected = true
      }
    }
    if (count > 0) out[lm.id] = { count, source: anyDetected ? 'detected' : 'manual' }
    else pending.push(lm)
  }
  // Substitutes second, best quality first (same order as the Finder's scoring).
  for (const lm of pending) {
    let state: MaterialState = { count: 0, source: 'none' }
    const subs = lm.materialIds
      .flatMap((id) => materials.get(id)?.substitutes ?? [])
      .filter((s) => inventory.has(s.id) && !claimed.has(s.id))
      .sort((a, b) => b.quality - a.quality)
    const sub = subs[0]
    if (sub) {
      claimed.add(sub.id)
      state = { count: inventory.get(sub.id)!.count, source: 'substitute' }
    } else if (virtual.has(lm.id)) {
      state = { count: lm.quantity, source: 'virtual' }
    }
    out[lm.id] = state
  }
  return out
}
