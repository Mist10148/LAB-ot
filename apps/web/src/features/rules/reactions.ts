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
  SourceAction,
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
  /** A balloon has been put on this vessel's mouth (a source with `attach`). */
  balloonOn?: boolean
  /** Used up: its contents went elsewhere and it left the table (the filled balloon). */
  gone?: boolean
  /** Stirred since the last thing went in (a `stir` source, P8-256). */
  stirred?: boolean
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
  /** How it went in, so the bench animates the right action (default `pour`). */
  action?: SourceAction
  /** The liquid (or mixture) state that went in, for the stream's colour. */
  liquid?: string | null
  /** The vessel it came from, when a source moves a vessel's contents. */
  from?: string
  state: string | null
  /** Total in the vessel after the pour, mL. */
  volumeMl: number
  reaction?: string
  effects: ReactionEffect[]
  timing: ReactionTiming
  precipitate?: string
}

/**
 * Why a pour was refused: the vessel is full or lies on its side, this source does not
 * go into this vessel (`wrong_vessel`), there is nothing left to move (`empty`), or
 * leaving it in the sun would change nothing (`nothing`).
 */
export type PourRefusalReason =
  'full' | 'tipped' | 'unknown_source' | 'unknown_vessel' | 'wrong_vessel' | 'empty' | 'nothing'

export type PourOutcome =
  | { ok: true; contents: BenchContents; event: ReactionEvent }
  | { ok: false; vessel: string; reason: PourRefusalReason }

/** A plain pour with no reaction: the liquid's colour settles into the vessel. */
export const POUR_TIMING: ReactionTiming = { delayMs: 0, durationMs: 700, settleMs: 0 }
/** Stirring turns for this long (P8-256). */
export const STIR_TIMING: ReactionTiming = { delayMs: 0, durationMs: 2500, settleMs: 0 }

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

/**
 * Whether a step puts the balloon on (a source with `attach`). Otherwise a balloon
 * vessel has its balloon from the start, as before (the sandbox, older setups).
 */
export const attachesLater = (setup: Partial<Pick<LessonVirtual, 'sources'>>) =>
  Object.values(setup.sources ?? {}).some((s) => s.action === 'attach')

/** Is the balloon on this vessel's mouth? */
export const balloonOn = (
  setup: Partial<Pick<LessonVirtual, 'sources'>>,
  v: Pick<VesselState, 'balloonOn' | 'inflated'> | undefined,
) => !attachesLater(setup) || !!v?.balloonOn || !!v?.inflated

/** The state a mixture shows: its reaction's result, or the liquid there is most of. */
function stateOf(
  reactions: readonly VirtualReaction[],
  v: VesselState,
): { state: string | null; reaction?: VirtualReaction } {
  const reaction = matchReaction(reactions, v)
  return { state: reaction ? reaction.result : plainState(v), reaction }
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
 *
 * A source with `from` moves another vessel's contents (pouring Cup A through a cloth
 * into Cup B), leaving its `keep` liquids behind; `attach` puts the balloon on the
 * mouth and tips in what it holds; `sun` adds nothing and only runs a reaction that the
 * sun starts (evaporation), refusing when there is nothing it would change.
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
  const refuse = (reason: PourRefusalReason): PourOutcome => ({
    ok: false,
    vessel: req.vessel,
    reason,
  })
  if (src.into && !src.into.includes(req.vessel)) return refuse('wrong_vessel')
  const before = contents[req.vessel] ?? { contents: {}, state: null, pours: 0 }
  // A vessel lying on its side holds nothing poured into it: stand it up first.
  if (before.tipped) return refuse('tipped')
  const action = src.action ?? 'pour'
  const n = (before.pours ?? 0) + 1

  if (action === 'sun') {
    // The sun adds nothing: only a reaction it starts changes the vessel.
    const probe: VesselState = { ...before, contents: { ...before.contents, [src.liquid]: 1 } }
    const reaction = matchReaction(
      setup.reactions.filter((r) => r.adds === src.liquid),
      probe,
    )
    if (!reaction || reaction.id === before.reaction) return refuse('nothing')
    const after: VesselState = {
      ...before,
      contents: reaction.leaves
        ? { [reaction.leaves.liquid]: reaction.leaves.ml }
        : { ...before.contents },
      state: reaction.result,
      reaction: reaction.id,
      pours: n,
    }
    return {
      ok: true,
      contents: { ...contents, [req.vessel]: after },
      event: {
        vessel: req.vessel,
        source: req.source,
        addedMl: 0,
        action,
        liquid: null,
        state: after.state,
        volumeMl: totalMl(after),
        reaction: reaction.id,
        effects: reaction.effects,
        timing: reaction.timing,
      },
    }
  }

  if (action === 'stir') {
    // Stirring changes no amount: it only marks a vessel that holds something as stirred,
    // until more goes in (a new pour starts a fresh state without the mark).
    if (totalMl(before) <= 1e-6) return refuse('nothing')
    const after: VesselState = { ...before, stirred: true, pours: n }
    return {
      ok: true,
      contents: { ...contents, [req.vessel]: after },
      event: {
        vessel: req.vessel,
        source: req.source,
        addedMl: 0,
        action,
        liquid: null,
        state: after.state,
        volumeMl: totalMl(after),
        reaction: before.reaction,
        effects: ['stir'],
        timing: STIR_TIMING,
      },
    }
  }

  // What goes in: the source's own liquid, or part of another vessel's contents.
  let added: Record<string, number>
  let fromAfter: VesselState | undefined
  let liquid: string | null = src.liquid
  if (src.from) {
    const from = contents[src.from]
    if (!from || from.gone || from.tipped) return refuse('empty')
    const keep = new Set(action === 'attach' ? [] : (src.keep ?? []))
    const movable = Object.entries(from.contents).filter(([l, ml]) => !keep.has(l) && ml > 1e-6)
    const available = movable.reduce((a, [, ml]) => a + ml, 0)
    if (available <= 1e-6) return refuse('empty')
    const amount = action === 'attach' ? available : Math.min(src.pourMl, available)
    const k = amount / available
    added = Object.fromEntries(movable.map(([l, ml]) => [l, ml * k]))
    const left = Object.fromEntries(
      Object.entries(from.contents)
        .map(([l, ml]) => [l, ml - (added[l] ?? 0)] as const)
        .filter(([, ml]) => ml > 1e-6),
    )
    if (action === 'attach')
      fromAfter = { contents: {}, state: null, pours: from.pours, gone: true }
    else {
      const rest: VesselState = { ...from, contents: left }
      const st = stateOf(setup.reactions, rest)
      fromAfter = { ...rest, state: st.state, reaction: st.reaction?.id }
    }
    liquid = stateOf(setup.reactions, { contents: added, state: null }).state
  } else added = { [src.liquid]: src.pourMl }

  const addedMl = Object.values(added).reduce((a, b) => a + b, 0)
  if (totalMl(before) + addedMl > capacityOf(vesselDef.item) + 1e-9) return refuse('full')

  const merged = { ...before.contents }
  const lastAdded = { ...before.lastAdded }
  for (const [l, ml] of Object.entries(added)) {
    merged[l] = (merged[l] ?? 0) + ml
    lastAdded[l] = n
  }
  const after: VesselState = {
    contents: merged,
    state: null,
    pours: n,
    lastAdded,
    inflated: before.inflated,
    balloonOn: (action === 'attach' && !!vesselDef.balloon) || before.balloonOn || undefined,
  }
  const { state, reaction } = stateOf(setup.reactions, after)
  after.state = state
  after.reaction = reaction?.id
  const isNew = !!reaction && reaction.id !== before.reaction
  const effects = isNew ? reaction.effects : []
  if (effects.includes('inflate') && vesselDef.balloon && balloonOn(setup, after))
    after.inflated = true
  if (isNew && reaction.leaves) after.contents = { [reaction.leaves.liquid]: reaction.leaves.ml }
  const next = { ...contents, [req.vessel]: after }
  if (src.from && fromAfter) next[src.from] = fromAfter
  return {
    ok: true,
    contents: next,
    event: {
      vessel: req.vessel,
      source: req.source,
      addedMl,
      action,
      liquid,
      from: src.from,
      state: after.state,
      volumeMl: totalMl(after),
      reaction: reaction?.id,
      effects,
      timing: isNew ? reaction.timing : POUR_TIMING,
      precipitate: isNew ? reaction.precipitate : undefined,
    },
  }
}

// ---------------------------------------------------------------- misses (P8-199)

/** A hand-poured stream lets out one pour's worth in this long, ms. */
export const PUDDLE_FILL_MS = 600

/**
 * What a stream that missed every mouth leaves on the tray (P8-199): a puddle of what
 * flowed while it was off target, never more than one pour. Nothing else changes: no
 * vessel, no event, no score. Null when nothing falls (a balloon put on, the sun) or the
 * stream was too short to leave any.
 */
export function trayPuddle(
  src: { pourMl?: number; action?: SourceAction },
  offTargetMs: number,
): { ml: number } | null {
  if (src.action === 'attach' || src.action === 'sun' || src.action === 'stir') return null
  const pour = src.pourMl ?? DEFAULT_POUR_ML
  const ml = Math.min(pour, (pour * Math.max(0, offTargetMs)) / PUDDLE_FILL_MS)
  return ml >= 0.05 ? { ml } : null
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
  // The sun pours nothing: its trigger is never a state.
  for (const s of Object.values(setup.sources)) if (s.action !== 'sun') out.add(s.liquid)
  for (const v of Object.values(setup.vessels)) if (v.start) out.add(v.start.liquid)
  for (const r of setup.reactions) {
    out.add(r.result)
    if (r.precipitate) out.add(r.precipitate)
    if (r.leaves) out.add(r.leaves.liquid)
  }
  return out
}
