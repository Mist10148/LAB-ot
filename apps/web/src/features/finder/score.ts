/**
 * Experiment Finder scoring — explainable, rule-based.
 * Spec: docs/EXPERIMENT-FINDER.md §4
 */
import type { CatalogEntry, Material, SafetyLevel } from '@/content/types'

export type Tier = 'ready' | 'almost' | 'virtual' | 'hidden'

export type HowAvailable = 'have' | 'substitute' | 'virtual' | 'missing'

export interface Availability {
  materialId: string
  /** a(m) in [0, 1] */
  a: number
  how: HowAvailable
  /** Substitute material id used (how === 'substitute'). */
  via?: string
  /** Cheapest suggested substitute the group could get (for missing/virtual items). */
  suggestion?: string
}

export interface Suggestion {
  entry: CatalogEntry
  tier: Tier
  score: number
  coverage: number
  fit: number
  required: Availability[]
  /** Required items not physically available (virtual or missing). */
  missing: Availability[]
  optionalHave: string[]
}

export interface FinderOptions {
  /** Learner grade, when known (class or self-selected). */
  grade?: number
  /** Hide experiments outside grade ± 1 (hard filter). */
  strictGrade?: boolean
  /** Highest allowed safety level. S2 needs teacher supervision. */
  maxSafety?: SafetyLevel
}

export const VIRTUAL_AVAILABILITY = 0.3
const W_COVERAGE = 0.6
const W_FIT = 0.3
const W_OPTIONAL = 0.1
const MISSING_PENALTY = 0.15

const TIER_ORDER: Record<Tier, number> = { ready: 0, almost: 1, virtual: 2, hidden: 3 }

/** Availability of one material given the set of material ids the group has. */
export function availability(
  materialId: string,
  have: ReadonlySet<string>,
  materials: ReadonlyMap<string, Material>,
): Availability {
  if (have.has(materialId)) return { materialId, a: 1, how: 'have' }
  const m = materials.get(materialId)
  const subs = [...(m?.substitutes ?? [])].sort((x, y) => y.quality - x.quality)
  const owned = subs.find((s) => have.has(s.id))
  if (owned) return { materialId, a: owned.quality, how: 'substitute', via: owned.id }
  const suggestion = cheapestSubstitute(
    subs.map((s) => s.id),
    materials,
  )
  if (m?.virtual) return { materialId, a: VIRTUAL_AVAILABILITY, how: 'virtual', suggestion }
  return { materialId, a: 0, how: 'missing', suggestion }
}

function cheapestSubstitute(ids: string[], materials: ReadonlyMap<string, Material>) {
  let best: string | undefined
  let bestCost = Infinity
  for (const id of ids) {
    const cost = materials.get(id)?.estimatedCostPHP ?? 999
    if (cost < bestCost) {
      bestCost = cost
      best = id
    }
  }
  return best
}

/** Grade fit: 1 same grade · 0.4 one grade away · 0.1 otherwise · 0.7 when grade unknown. */
export function gradeFit(grades: readonly number[], grade?: number): number {
  if (grade === undefined) return 0.7
  if (grades.includes(grade)) return 1
  if (grades.some((g) => Math.abs(g - grade) === 1)) return 0.4
  return 0.1
}

export function scoreExperiment(
  entry: CatalogEntry,
  have: ReadonlySet<string>,
  materials: ReadonlyMap<string, Material>,
  opts: FinderOptions = {},
): Suggestion {
  const required = entry.required.map((id) => availability(id, have, materials))
  const missing = required.filter((r) => r.how === 'virtual' || r.how === 'missing')
  const coverage = required.length ? required.reduce((s, r) => s + r.a, 0) / required.length : 1
  const optionalHave = entry.optional.filter((id) => availability(id, have, materials).a >= 0.5)
  const optFrac = entry.optional.length ? optionalHave.length / entry.optional.length : 0
  const fit = gradeFit(entry.grades, opts.grade)
  const score =
    W_COVERAGE * coverage + W_FIT * fit + W_OPTIONAL * optFrac - MISSING_PENALTY * missing.length

  let tier: Tier
  if (missing.length === 0) tier = 'ready'
  else if (missing.length <= 2) tier = 'almost'
  else if (missing.every((m) => m.how === 'virtual')) tier = 'virtual'
  else tier = 'hidden'

  // Hard filters
  const maxSafety = opts.maxSafety ?? 'S2'
  if (entry.safety === 'S2' && maxSafety === 'S1') tier = 'hidden'
  if (opts.strictGrade && opts.grade !== undefined && fit < 0.4) tier = 'hidden'

  return { entry, tier, score, coverage, fit, required, missing, optionalHave }
}

/** Score and rank the whole catalog. Hidden experiments are dropped unless `includeHidden`. */
export function findExperiments(
  catalog: readonly CatalogEntry[],
  have: ReadonlySet<string>,
  materials: ReadonlyMap<string, Material>,
  opts: FinderOptions & { includeHidden?: boolean } = {},
): Suggestion[] {
  return catalog
    .map((e) => scoreExperiment(e, have, materials, opts))
    .filter((s) => opts.includeHidden || s.tier !== 'hidden')
    .sort(
      (a, b) =>
        TIER_ORDER[a.tier] - TIER_ORDER[b.tier] ||
        // Experiments with a full guided lesson come first on (near) ties.
        Math.round((b.score - a.score) * 100) / 100 +
          (Number(b.entry.hasLesson) - Number(a.entry.hasLesson)) * 0.02 ||
        a.missing.length - b.missing.length ||
        a.entry.safety.localeCompare(b.entry.safety),
    )
}
