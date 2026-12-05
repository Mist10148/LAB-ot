/**
 * The rules engine for mixing on the virtual bench (P8-28). It alone decides what a
 * pour makes: the new contents of the vessel, the liquid state it shows, the effects
 * (fizz, bubbles, precipitate, inflate) and how long they take. The 2D and 3D benches
 * only animate what it returns (BENCH-ART §1). Deterministic and offline.
 *
 * - Reactions come from the lesson's `virtual` block. Lessons without one get a block
 *   derived from their materials, colour guide and step results (`virtualSetup`).
 * - A reaction applies when every liquid it `needs`, and the one it `adds`, is in the
 *   vessel, in any order. The most specific matching reaction wins; between equally
 *   specific ones, the reagent there is more of; then the latest pour.
 * - Colour needs an indicator: acid poured into a cup with no red-cabbage extract stays
 *   the colour of the acid (B-120: the old player turned it red anyway).
 * - A vessel never overflows: a pour that would is refused ("Cup A is full").
 * Spec: docs/BENCH-ART.md §1, docs/LESSON-SPEC.md §16
 */
import type {
  Lesson,
  LessonVirtual,
  ReactionEffect,
  ReactionTiming,
  VirtualReaction,
} from '@/content/types'
import { MATERIAL_LIQUIDS } from '@/features/bench/liquids'

export interface VesselState {
  /** mL of each liquid in the vessel, in the order they were first added. */
  contents: Record<string, number>
  /** Liquid state shown (a colour-table label or a liquid id); null when empty. */
  state: string | null
  /** Reaction that made the current state. */
  reaction?: string
  /** A balloon on this vessel has filled. */
  inflated?: boolean
  /** Pours so far (recency for ties). */
  pours?: number
  /** Last pour number for each liquid. */
  lastAdded?: Record<string, number>
  /**
   * Knocked over (Job D): which way it lies, how much spilled and what it held before,
   * so standing it back up can set it as it was and a lesson never gets stuck.
   */
  tipped?: { dir: { x: number; z: number }; spilledMl: number; before: Omit<VesselState, 'tipped'> }
}

/** Everything on the bench, by vessel id. Saved with the session. */
export type BenchContents = Record<string, VesselState>

export interface ReactionEvent {
  vessel: string
  /** What was poured (lesson material id) and how much. */
  source: string
  addedMl: number
  state: string | null
  /** Total in the vessel after the pour, mL. */
  volumeMl: number
  reaction?: string
  effects: ReactionEffect[]
  timing: ReactionTiming
  precipitate?: string
}

export type PourOutcome =
  | { ok: true; contents: BenchContents; event: ReactionEvent }
  | { ok: false; vessel: string; reason: 'full' | 'tipped' | 'unknown_source' | 'unknown_vessel' }

/** A plain pour with no reaction: the liquid's colour settles into the vessel. */
export const POUR_TIMING: ReactionTiming = { delayMs: 0, durationMs: 700, settleMs: 0 }

/** Capacity (mL) of each vessel item, from the catalog's fill lines (BENCH-ART §7). */
export type CapacityOf = (item: string) => number

/** Total volume in a vessel, mL. */
export const totalMl = (v: VesselState | undefined) =>
  v ? Object.values(v.contents).reduce((a, b) => a + b, 0) : 0

/** Contents when the lesson starts. */
export function initialContents(setup: LessonVirtual): BenchContents {
  const out: BenchContents = {}
  for (const [id, v] of Object.entries(setup.vessels)) {
    out[id] = v.start
      ? { contents: { [v.start.liquid]: v.start.ml }, state: v.start.liquid, pours: 0 }
      : { contents: {}, state: null, pours: 0 }
  }
  return out
}

/** Which reaction (if any) a vessel's contents make. */
export function matchReaction(
  reactions: readonly VirtualReaction[],
  v: VesselState,
): VirtualReaction | undefined {
  const has = (l: string) => (v.contents[l] ?? 0) > 0
  const candidates = reactions.filter((r) => has(r.adds) && r.needs.every(has))
  if (!candidates.length) return undefined
  const size = (r: VirtualReaction) => r.needs.length + 1
  return [...candidates].sort(
    (a, b) =>
      size(b) - size(a) ||
      (v.contents[b.adds] ?? 0) - (v.contents[a.adds] ?? 0) ||
      (v.lastAdded?.[b.adds] ?? 0) - (v.lastAdded?.[a.adds] ?? 0),
  )[0]
}

/** The state a vessel shows with no reaction: the liquid there is most of. */
function plainState(v: VesselState): string | null {
  let best: string | null = null
  let most = 0
  for (const [l, ml] of Object.entries(v.contents))
    if (ml > most || (ml === most && (v.lastAdded?.[l] ?? 0) > (v.lastAdded?.[best ?? ''] ?? 0))) {
      best = l
      most = ml
    }
  return best
}

/**
 * Pour `source` into `vessel`. Returns the new contents and the event the benches
 * animate, or why the pour was refused. Never mutates `contents`.
 */
export function pour(
  setup: LessonVirtual,
  contents: BenchContents,
  req: { source: string; vessel: string },
  capacityOf: CapacityOf,
): PourOutcome {
  const src = setup.sources[req.source]
  const vesselDef = setup.vessels[req.vessel]
  if (!vesselDef) return { ok: false, vessel: req.vessel, reason: 'unknown_vessel' }
  if (!src) return { ok: false, vessel: req.vessel, reason: 'unknown_source' }
  const before = contents[req.vessel] ?? { contents: {}, state: null, pours: 0 }
  // A vessel lying on its side holds nothing poured into it: stand it up first.
  if (before.tipped) return { ok: false, vessel: req.vessel, reason: 'tipped' }
  if (totalMl(before) + src.pourMl > capacityOf(vesselDef.item) + 1e-9)
    return { ok: false, vessel: req.vessel, reason: 'full' }

  const n = (before.pours ?? 0) + 1
  const after: VesselState = {
    contents: { ...before.contents, [src.liquid]: (before.contents[src.liquid] ?? 0) + src.pourMl },
    state: null,
    pours: n,
    lastAdded: { ...before.lastAdded, [src.liquid]: n },
    inflated: before.inflated,
  }
  const reaction = matchReaction(setup.reactions, after)
  after.state = reaction ? reaction.result : plainState(after)
  after.reaction = reaction?.id
  const isNew = !!reaction && reaction.id !== before.reaction
  const effects = isNew ? reaction.effects : []
  if (effects.includes('inflate') && vesselDef.balloon) after.inflated = true
  return {
    ok: true,
    contents: { ...contents, [req.vessel]: after },
    event: {
      vessel: req.vessel,
      source: req.source,
      addedMl: src.pourMl,
      state: after.state,
      volumeMl: totalMl(after),
      reaction: reaction?.id,
      effects,
      timing: isNew ? reaction.timing : POUR_TIMING,
      precipitate: isNew ? reaction.precipitate : undefined,
    },
  }
}

// ---------------------------------------------------------------- knocks (Job D)

/** What a knock did, for the benches to animate. */
export interface TipEvent {
  vessel: string
  dir: { x: number; z: number }
  spilledMl: number
  /** Total left in the vessel, mL. */
  volumeMl: number
}

/**
 * A vessel tips over (Job D): everything above what it keeps on its side spills. The
 * bench says which way and how much the vessel can keep (`retainedMl` from its shape,
 * features/bench/motion.ts); the engine alone changes the volume. The mixture keeps its
 * state while any is left. Never mutates `contents`.
 */
export function tip(
  contents: BenchContents,
  vessel: string,
  dir: { x: number; z: number },
  keepMl: (volumeMl: number) => number,
): { contents: BenchContents; event: TipEvent } | null {
  const before = contents[vessel]
  if (!before || before.tipped) return null
  const total = totalMl(before)
  const kept = Math.max(0, Math.min(total, keepMl(total)))
  const k = total > 0 ? kept / total : 0
  const left = Object.fromEntries(
    Object.entries(before.contents)
      .map(([l, ml]) => [l, ml * k] as const)
      .filter(([, ml]) => ml > 1e-6),
  )
  const after: VesselState = {
    ...before,
    contents: left,
    state: kept > 1e-6 ? before.state : null,
    reaction: kept > 1e-6 ? before.reaction : undefined,
    tipped: { dir, spilledMl: total - kept, before: { ...before } },
  }
  return {
    contents: { ...contents, [vessel]: after },
    event: { vessel, dir, spilledMl: total - kept, volumeMl: kept },
  }
}

/**
 * Stand a tipped vessel back up (Job D). The spill is wiped up and the vessel is set
 * back as it was before the knock, so a knock can never block a lesson (the step's
 * liquids may not be on the bench any more). Never mutates `contents`.
 */
export function standUp(contents: BenchContents, vessel: string): BenchContents {
  const v = contents[vessel]
  if (!v?.tipped) return contents
  return { ...contents, [vessel]: { ...v.tipped.before } }
}

// ---------------------------------------------------------------- derived setups

const INDICATOR = 'cabbage_extract'
const DERIVED_TIMING: ReactionTiming = { delayMs: 150, durationMs: 900, settleMs: 300 }
const DEFAULT_POUR_ML = 5
const INDICATOR_POUR_ML = 45

/**
 * The lesson's bench setup: its `virtual` block, or one derived from what the lesson
 * already says. Colour-guide regions become cups; poured materials become sources; for
 * an indicator lesson, each step's result ("cup A turns pink-red with calamansi")
 * becomes a reaction with the extract, and the extract alone shows the neutral band.
 */
export function virtualSetup(lesson: Lesson): LessonVirtual {
  if (lesson.virtual) return lesson.virtual
  const vessels: LessonVirtual['vessels'] = {}
  for (const r of lesson.colorGuide?.regions ?? []) vessels[r.id] = { item: 'cup' }
  const sources: LessonVirtual['sources'] = {}
  for (const m of lesson.materials) {
    const liquid = m.materialIds.map((id) => MATERIAL_LIQUIDS[id]).find(Boolean)
    if (liquid)
      sources[m.id] = {
        liquid,
        pourMl: liquid === INDICATOR ? INDICATOR_POUR_ML : DEFAULT_POUR_ML,
        item: liquid === INDICATOR ? 'jar' : 'bottle',
      }
  }
  const reactions: VirtualReaction[] = []
  const hasIndicator = Object.values(sources).some((s) => s.liquid === INDICATOR)
  if (hasIndicator && lesson.colorTable) {
    const neutral = lesson.colorTable.find((b) => b.class === 'neutral')
    if (neutral)
      reactions.push({
        id: 'indicator',
        needs: [],
        adds: INDICATOR,
        result: neutral.label,
        effects: [],
        timing: DERIVED_TIMING,
      })
    for (const step of lesson.stages.flatMap((s) => s.steps)) {
      const label = step.result?.regions ? Object.values(step.result.regions)[0] : undefined
      const src = step.materials?.find((m) => sources[m] && sources[m].liquid !== INDICATOR)
      if (!label || !src) continue
      const liquid = sources[src].liquid
      if (reactions.some((r) => r.adds === liquid && r.needs.length)) continue
      reactions.push({
        id: `${INDICATOR}+${liquid}`,
        needs: [INDICATOR],
        adds: liquid,
        result: label,
        effects: [],
        timing: DERIVED_TIMING,
      })
    }
  }
  return { vessels, sources, reactions }
}

/** Every liquid state the engine can return for a lesson (for the colour-table test). */
export function reachableStates(setup: LessonVirtual): Set<string> {
  const out = new Set<string>()
  for (const s of Object.values(setup.sources)) out.add(s.liquid)
  for (const v of Object.values(setup.vessels)) if (v.start) out.add(v.start.liquid)
  for (const r of setup.reactions) {
    out.add(r.result)
    if (r.precipitate) out.add(r.precipitate)
  }
  return out
}
