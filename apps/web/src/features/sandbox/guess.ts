/**
 * What is the student trying to do? (P8-71, docs/plans/sandbox-mode.md §5). A pure,
 * on-device matcher from the sandbox's action log to the known experiments: the catalog's
 * 27 entries, with the reactions of the guided lessons among them. It stays quiet until
 * the evidence is clear: confidence ≥ 0.6, a lead of ≥ 0.15 over the next candidate, and
 * at least two pours. Free play is noisy (detours, repeats, mistakes), so it never
 * guesses from a single action.
 */
import type { CatalogEntry, Lesson } from '@/content/types'
import { MATERIAL_ITEMS } from '@/features/bench/catalog'
import type { SandboxAction } from './bench'
import { materialOfLiquid, type SandboxTable } from './table'

export const MIN_CONFIDENCE = 0.6
export const MIN_LEAD = 0.15
export const MIN_POURS = 2
/** Containers the shelf offers (SANDBOX_VESSELS). */
const SHELF_ITEMS = new Set(['cup', 'beaker', 'jar', 'testTube', 'flask', 'bottle'])
/** This many different lesson reactions seen is full evidence (or all, if fewer). */
const FULL_REACTIONS = 3

export interface Candidate {
  id: string
  required: readonly string[]
  /** `lessonId/reactionId` of a guided lesson's reactions (none for catalog-only). */
  reactions: readonly string[]
  /** The guided lesson's id, when there is one. */
  lessonId?: string
}

export type NextStep =
  /** Pour `adds` into a cup that holds `needs` (a reaction of the lesson not seen yet). */
  | { kind: 'reaction'; adds: string; needs: string[] }
  /** Put this material on the bench (a required one not touched yet). */
  | { kind: 'material'; materialId: string }
  /** Everything the data knows was seen: the guided lesson is the next step. */
  | { kind: 'done' }

export interface Guess {
  experimentId: string
  lessonId?: string
  confidence: number
  nextStep: NextStep
}

/** Candidates from the catalog, with the reactions of the bundled lessons they have. */
export function buildCandidates(
  catalog: readonly CatalogEntry[],
  lessons: readonly Pick<Lesson, 'id' | 'virtual'>[],
): Candidate[] {
  return catalog.map((e) => {
    const lesson = e.hasLesson ? lessons.find((l) => l.id === e.id) : undefined
    return {
      id: e.id,
      required: e.required,
      reactions: (lesson?.virtual?.reactions ?? []).map((r) => `${lesson!.id}/${r.id}`),
      lessonId: lesson?.id,
    }
  })
}

/** Item → the material ids it stands for (a cup is `container_clear`, `cup`, `glass`). */
const ITEM_MATERIALS = Object.entries(MATERIAL_ITEMS).reduce<Record<string, string[]>>(
  (acc, [mat, item]) => ({ ...acc, [item]: [...(acc[item] ?? []), mat] }),
  {},
)

/** Material ids the student touched: liquids poured or placed, containers, scanned items. */
export function touchedMaterials(actions: readonly SandboxAction[]): Set<string> {
  const out = new Set<string>()
  for (const a of actions) {
    if (a.kind === 'remove' || a.kind === 'blocked') continue
    if (a.liquid) {
      const m = materialOfLiquid(a.liquid)
      if (m) out.add(m)
    }
    if (a.id) {
      out.add(a.id)
      for (const m of ITEM_MATERIALS[a.id] ?? []) out.add(m)
    }
    if (a.kind === 'add' && a.balloon) out.add('balloon')
  }
  return out
}

function score(c: Candidate, touched: Set<string>, fired: Set<string>, pours: number): number {
  const req = c.required.length ? c.required : []
  const coverage = req.length ? req.filter((m) => touched.has(m)).length / req.length : 0
  const depth = Math.min(1, pours / 3)
  if (!c.reactions.length) {
    // A catalog-only experiment has no reactions to see: it needs most of its materials.
    const hits = req.filter((m) => touched.has(m)).length
    return hits >= 3 ? 0.75 * coverage + 0.25 * depth : 0.5 * coverage
  }
  const seen = c.reactions.filter((r) => fired.has(r)).length
  const reactionHit = Math.min(1, seen / Math.min(FULL_REACTIONS, c.reactions.length))
  return 0.55 * reactionHit + 0.35 * coverage + 0.1 * depth
}

function nextStepFor(
  c: Candidate,
  touched: Set<string>,
  fired: Set<string>,
  lessons: readonly Pick<Lesson, 'id' | 'virtual'>[],
  table: Pick<SandboxTable, 'sources'>,
): NextStep {
  const lesson = c.lessonId ? lessons.find((l) => l.id === c.lessonId) : undefined
  for (const r of lesson?.virtual?.reactions ?? []) {
    const id = `${lesson!.id}/${r.id}`
    if (fired.has(id)) continue
    // Only suggest what the shelf can actually give.
    if ([r.adds, ...r.needs].every((l) => table.sources[l]))
      return { kind: 'reaction', adds: r.adds, needs: r.needs }
  }
  // Only a material the shelf offers: a liquid or a container (never a spoon it can't give).
  const offered = (m: string) =>
    Object.values(table.sources).some((s) => s.materialId === m) ||
    m === 'balloon' ||
    SHELF_ITEMS.has(MATERIAL_ITEMS[m] ?? '')
  const missing = c.required.find((m) => !touched.has(m) && offered(m))
  if (missing) return { kind: 'material', materialId: missing }
  return { kind: 'done' }
}

/** Every candidate with its score, best first (for the guess and for tests). */
export function rankExperiments(
  actions: readonly SandboxAction[],
  candidates: readonly Candidate[],
): { c: Candidate; s: number }[] {
  const pours = actions.filter((a) => a.kind === 'pour' || a.kind === 'report').length
  const touched = touchedMaterials(actions)
  const fired = new Set(
    actions
      .filter((a) => (a.kind === 'pour' || a.kind === 'report') && a.reaction)
      .map((a) => a.reaction!),
  )
  return candidates
    .map((c) => ({ c, s: score(c, touched, fired, pours) }))
    .sort((a, b) => b.s - a.s || a.c.id.localeCompare(b.c.id))
}

/**
 * The experiment the log points to, or null while it is unclear. The same log always
 * gives the same answer.
 */
export function guessExperiment(
  actions: readonly SandboxAction[],
  candidates: readonly Candidate[],
  lessons: readonly Pick<Lesson, 'id' | 'virtual'>[],
  table: Pick<SandboxTable, 'sources'>,
): Guess | null {
  const pours = actions.filter((a) => a.kind === 'pour' || a.kind === 'report').length
  if (pours < MIN_POURS) return null
  const touched = touchedMaterials(actions)
  const fired = new Set(
    actions
      .filter((a) => (a.kind === 'pour' || a.kind === 'report') && a.reaction)
      .map((a) => a.reaction!),
  )
  const ranked = rankExperiments(actions, candidates)
  const [best, second] = ranked
  if (!best || best.s < MIN_CONFIDENCE) return null
  if (second && best.s - second.s < MIN_LEAD) return null
  return {
    experimentId: best.c.id,
    lessonId: best.c.lessonId,
    confidence: Math.round(best.s * 100) / 100,
    nextStep: nextStepFor(best.c, touched, fired, lessons, table),
  }
}
