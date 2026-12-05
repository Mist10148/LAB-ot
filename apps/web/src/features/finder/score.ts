/**
 * Experiment Finder scoring: explainable and rule-based (no AI needed).
 * "Show us what you have" -> which experiments can the group do now, almost, or only
 * virtually, and which single item would unlock the most.
 * Spec: docs/EXPERIMENT-FINDER.md §4
 */
import type { CatalogEntry, Material, SafetyLevel, Substitute } from '@/content/types'

export type Tier = 'ready' | 'almost' | 'virtual' | 'hidden'

export type HowAvailable = 'have' | 'partial' | 'substitute' | 'virtual' | 'missing'

export interface Availability {
  materialId: string
  /** a(m) in [0, 1] */
  a: number
  how: HowAvailable
  /** Substitute material id used (how === 'substitute'). */
  via?: string
  /** Substitute quality (how === 'substitute'). */
  quality?: number
  /** How many the experiment needs, and how many the group has (for 'partial'). */
  need?: number
  count?: number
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
  /** Required items that are not fully covered by what the group has. */
  missing: Availability[]
  optionalHave: string[]
}

export interface FinderOptions {
  /** Learner grade, when known (class or self-selected). */
  grade?: number
  /** Hide experiments outside the grade band ± 1 (hard filter, used when a class is set). */
  strictGrade?: boolean
  /** Highest allowed safety level. S2 needs teacher supervision. */
  maxSafety?: SafetyLevel
}

/** What the group has: material ids, or material id -> count. */
export type Have = ReadonlySet<string> | ReadonlyMap<string, number>

export const VIRTUAL_AVAILABILITY = 0.3
/** A substitute at least this good counts as "ready" (below it the result may differ). */
export const GOOD_SUBSTITUTE = 0.7
const W_COVERAGE = 0.6
const W_FIT = 0.3
const W_OPTIONAL = 0.1
const MISSING_PENALTY = 0.15

const TIER_ORDER: Record<Tier, number> = { ready: 0, almost: 1, virtual: 2, hidden: 3 }

/** Normalise `have` to counts (a plain set means one of each). */
export function toCounts(have: Have): Map<string, number> {
  if (have instanceof Map) return new Map(have)
  return new Map([...(have as ReadonlySet<string>)].map((id) => [id, 1]))
}

/** Substitutes for a material in this experiment: the entry's own list wins. */
function substitutesFor(
  materialId: string,
  materials: ReadonlyMap<string, Material>,
  entry?: CatalogEntry,
): Substitute[] {
  const own = entry?.substitutes?.[materialId]
  return [...(own ?? materials.get(materialId)?.substitutes ?? [])].sort(
    (x, y) => y.quality - x.quality,
  )
}

/**
 * Availability of one material. `left` holds what is still unused: an item used for one
 * role is taken out, so one bottle can't be both the container and the funnel.
 */
export function availability(
  materialId: string,
  have: Have,
  materials: ReadonlyMap<string, Material>,
  opts: { need?: number; entry?: CatalogEntry; left?: Map<string, number> } = {},
): Availability {
  const left = opts.left ?? toCounts(have)
  const need = Math.max(1, opts.need ?? 1)
  const own = left.get(materialId) ?? 0
  if (own >= need) {
    left.set(materialId, own - need)
    return { materialId, a: 1, how: 'have', need }
  }
  const subs = substitutesFor(materialId, materials, opts.entry)
  // A substitute covers the role only if there is enough of it (B-92): one bottle is not five cups.
  const owned = subs.find((s) => (left.get(s.id) ?? 0) >= need)
  const some = subs.find((s) => (left.get(s.id) ?? 0) > 0)
  const m = materials.get(materialId)
  const suggestion = cheapestSubstitute(
    subs.map((s) => s.id),
    materials,
  )
  if (own > 0) {
    // Some, not enough (e.g. 3 of 5 cups): the rest can be added virtually or found.
    left.set(materialId, 0)
    return { materialId, a: own / need, how: 'partial', need, count: own, suggestion }
  }
  if (owned) {
    left.set(owned.id, (left.get(owned.id) ?? need) - need)
    return {
      materialId,
      a: owned.quality,
      how: 'substitute',
      via: owned.id,
      quality: owned.quality,
    }
  }
  if (some) {
    // Some of a substitute, not enough (1 bottle for 5 cups): partial, weighted by its quality.
    const count = left.get(some.id) ?? 0
    left.set(some.id, 0)
    return {
      materialId,
      a: (some.quality * count) / need,
      how: 'partial',
      need,
      count,
      via: some.id,
      quality: some.quality,
      suggestion,
    }
  }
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

/**
 * Grade fit: 1 listed grade · 0.7 inside the band (e.g. grade 8 for an experiment for
 * grades 7 and 10) or unknown grade · 0.4 one grade outside · 0.1 otherwise.
 */
export function gradeFit(grades: readonly number[], grade?: number): number {
  if (grade === undefined) return 0.7
  if (grades.includes(grade)) return 1
  const lo = Math.min(...grades)
  const hi = Math.max(...grades)
  if (grade > lo && grade < hi) return 0.7
  if (grade === lo - 1 || grade === hi + 1) return 0.4
  return 0.1
}

/** A required item that is really covered (have, or a good-enough substitute). */
const covered = (r: Availability) =>
  r.how === 'have' || (r.how === 'substitute' && (r.quality ?? 0) >= GOOD_SUBSTITUTE)
/** The group holds something physical for this role. */
const physical = (r: Availability) =>
  r.how === 'have' || r.how === 'partial' || r.how === 'substitute'

export function scoreExperiment(
  entry: CatalogEntry,
  have: Have,
  materials: ReadonlyMap<string, Material>,
  opts: FinderOptions = {},
): Suggestion {
  const left = toCounts(have)
  const required = entry.required.map((id) =>
    availability(id, have, materials, { need: entry.quantities?.[id], entry, left }),
  )
  const missing = required.filter((r) => !covered(r))
  const coverage = required.length ? required.reduce((s, r) => s + r.a, 0) / required.length : 1
  const optionalHave = entry.optional.filter(
    (id) => availability(id, have, materials, { entry, left: new Map(left) }).a >= 0.5,
  )
  const optFrac = entry.optional.length ? optionalHave.length / entry.optional.length : 0
  const fit = gradeFit(entry.grades, opts.grade)
  const score =
    W_COVERAGE * coverage + W_FIT * fit + W_OPTIONAL * optFrac - MISSING_PENALTY * missing.length

  let tier: Tier
  const holdsSomething = required.some(physical)
  if (missing.length === 0) tier = 'ready'
  // "Almost" needs something real on the table: an empty table is never "almost ready".
  else if (missing.length <= 2 && holdsSomething) tier = 'almost'
  else if (missing.every((m) => m.how === 'virtual' || m.how === 'partial')) tier = 'virtual'
  else tier = 'hidden'

  // Hard filters
  const maxSafety = opts.maxSafety ?? 'S2'
  if (entry.safety === 'S2' && maxSafety === 'S1') tier = 'hidden'
  if (opts.strictGrade && opts.grade !== undefined && fit < 0.4) tier = 'hidden'

  return { entry, tier, score, coverage, fit, required, missing, optionalHave }
}

/**
 * Ranking: tier, then score (rounded so near-ties are equal), then experiments with a
 * guided lesson, fewer gaps, lower safety level, and id. Every step is a plain
 * comparison, so the order is consistent (transitive).
 */
export function compareSuggestions(a: Suggestion, b: Suggestion): number {
  const r = (x: number) => Math.round(x * 100)
  return (
    TIER_ORDER[a.tier] - TIER_ORDER[b.tier] ||
    r(b.score) - r(a.score) ||
    Number(b.entry.hasLesson) - Number(a.entry.hasLesson) ||
    a.missing.length - b.missing.length ||
    a.entry.safety.localeCompare(b.entry.safety) ||
    a.entry.id.localeCompare(b.entry.id)
  )
}

/** Score and rank the whole catalog. Hidden experiments are dropped unless `includeHidden`. */
export function findExperiments(
  catalog: readonly CatalogEntry[],
  have: Have,
  materials: ReadonlyMap<string, Material>,
  opts: FinderOptions & { includeHidden?: boolean } = {},
): Suggestion[] {
  return catalog
    .map((e) => scoreExperiment(e, have, materials, opts))
    .filter((s) => opts.includeHidden || s.tier !== 'hidden')
    .sort(compareSuggestions)
}

export interface Unlock {
  materialId: string
  /** Experiments that become ready with this one item. */
  ready: string[]
  /** Experiments that move up a tier (but are not ready yet). */
  closer: string[]
  costPHP?: number
}

/**
 * "Get one more thing": for each item the group lacks, how many experiments it would
 * make ready (or bring closer). Ranked by ready count, then closer count, then price.
 */
export function unlockSuggestions(
  catalog: readonly CatalogEntry[],
  have: Have,
  materials: ReadonlyMap<string, Material>,
  opts: FinderOptions = {},
  limit = 3,
): Unlock[] {
  const counts = toCounts(have)
  const now = new Map(
    catalog.map((e) => [e.id, scoreExperiment(e, counts, materials, opts).tier] as const),
  )
  const candidates = new Set<string>()
  for (const e of catalog)
    for (const id of e.required) if ((counts.get(id) ?? 0) === 0) candidates.add(id)
  const out: Unlock[] = []
  for (const id of candidates) {
    const plus = new Map(counts)
    // Enough of it for any experiment (e.g. a pack of cups).
    plus.set(id, Math.max(...catalog.map((e) => e.quantities?.[id] ?? 1)))
    const ready: string[] = []
    const closer: string[] = []
    for (const e of catalog) {
      const before = now.get(e.id)!
      if (before === 'ready') continue
      const after = scoreExperiment(e, plus, materials, opts).tier
      if (after === 'ready') ready.push(e.id)
      else if (TIER_ORDER[after] < TIER_ORDER[before]) closer.push(e.id)
    }
    if (ready.length || closer.length)
      out.push({ materialId: id, ready, closer, costPHP: materials.get(id)?.estimatedCostPHP })
  }
  return out
    .sort(
      (a, b) =>
        b.ready.length - a.ready.length ||
        b.closer.length - a.closer.length ||
        (a.costPHP ?? 999) - (b.costPHP ?? 999) ||
        a.materialId.localeCompare(b.materialId),
    )
    .slice(0, limit)
}
