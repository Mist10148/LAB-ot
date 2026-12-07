/**
 * The sandbox reaction table (P8-64, docs/plans/sandbox-mode.md §3). Free play has no
 * lesson, so this builds one `LessonVirtual` for the rules engine from the lessons that
 * already define a `virtual` block: the union of their reactions, a source for every
 * liquid they pour or start with, and every lesson's colour table. The engine stays the
 * only source of truth: a mix no lesson defines changes nothing, and the bench says
 * "Nothing visible happens" instead of inventing a result.
 */
import type { Hazard, Lesson, LessonVirtual, VirtualReaction, VirtualVessel } from '@/content/types'
import type { ItemId } from '@/features/bench/catalog'
import {
  liquidTable,
  bandLiquid,
  MATERIAL_LIQUIDS,
  type LiquidState,
} from '@/features/bench/liquids'
import type { VesselState } from '@/features/rules/reactions'

/** A pourable thing on the sandbox shelf, keyed by its liquid id. */
export interface SandboxSource {
  /** The liquid state it pours (also its source id on the bench). */
  liquid: string
  /** The material it is (materials.json), for cards and safety; hazards have `hazardId`. */
  materialId?: string
  hazardId?: string
  pourMl: number
  item: ItemId
  /** Lessons that pour it or start a cup with it. */
  lessonIds: string[]
}

export interface SandboxReaction extends VirtualReaction {
  /** The lesson whose data defines it. */
  lessonId: string
}

export interface SandboxTable {
  sources: Record<string, SandboxSource>
  reactions: SandboxReaction[]
  liquids: Map<string, LiquidState>
}

/** Liquids that are a material in a form `MATERIAL_LIQUIDS` doesn't name. */
const EXTRA_LIQUID_MATERIAL: Readonly<Record<string, string>> = {
  baking_soda_powder: 'baking_soda',
  sugar_water: 'sugar',
}

/** Hazard id → its liquid state id on the bench (display only, never in a reaction). */
export const hazardLiquid = (hazardId: string) => `hazard_${hazardId}`

/** How a household chemical looks in a cup: pale and clear; only its label tells it apart. */
const HAZARD_RGB: Readonly<Record<string, [number, number, number]>> = {
  bleach: [236, 240, 214],
  drain_cleaner: [232, 232, 226],
}

/** The material a liquid is, if any. */
export function materialOfLiquid(liquid: string): string | undefined {
  const extra = EXTRA_LIQUID_MATERIAL[liquid]
  if (extra) return extra
  return Object.entries(MATERIAL_LIQUIDS).find(([, l]) => l === liquid)?.[0]
}

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((x) => b.includes(x))

/**
 * Pairs of lesson reactions that start from the same liquids but end differently: the
 * lessons would disagree about a mix, so the data must be fixed (a unit test asserts none).
 */
export function reactionConflicts(lessons: readonly Pick<Lesson, 'id' | 'virtual'>[]): string[] {
  const all = lessons.flatMap((l) =>
    (l.virtual?.reactions ?? []).map((r) => ({ ...r, lessonId: l.id })),
  )
  const out: string[] = []
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i]
      const b = all[j]
      if (a.lessonId === b.lessonId || a.adds !== b.adds || !sameSet(a.needs, b.needs)) continue
      if (a.result !== b.result || !sameSet(a.effects, b.effects))
        out.push(`${a.lessonId}:${a.id} vs ${b.lessonId}:${b.id}`)
    }
  return out
}

/** Builds the table from the bundled lessons and the household hazards. */
export function buildSandboxTable(
  lessons: readonly Pick<Lesson, 'id' | 'virtual' | 'colorTable' | 'materials'>[],
  hazards: readonly Pick<Hazard, 'id' | 'name'>[],
): SandboxTable {
  const sources: Record<string, SandboxSource> = {}
  const reactions: SandboxReaction[] = []
  const liquids = liquidTable()
  const add = (liquid: string, lessonId: string, pourMl: number, item: ItemId) => {
    const prev = sources[liquid]
    if (prev) {
      // The smallest pour any lesson uses keeps every lesson's mix reachable.
      prev.pourMl = Math.min(prev.pourMl, pourMl)
      if (!prev.lessonIds.includes(lessonId)) prev.lessonIds.push(lessonId)
      return
    }
    sources[liquid] = {
      liquid,
      materialId: materialOfLiquid(liquid),
      pourMl,
      item,
      lessonIds: [lessonId],
    }
  }
  for (const lesson of lessons) {
    const v = lesson.virtual
    if (!v) continue
    for (const band of lesson.colorTable ?? []) liquids.set(band.label, bandLiquid(band))
    // Reactions only the sun starts (evaporation) never happen on the shelf.
    const sun = new Set(
      Object.values(v.sources)
        .filter((s) => s.action === 'sun')
        .map((s) => s.liquid),
    )
    for (const r of v.reactions)
      if (!sun.has(r.adds))
        reactions.push({ ...r, id: `${lesson.id}/${r.id}`, lessonId: lesson.id })
    for (const s of Object.values(v.sources)) {
      // The sun is not something to pour (it only starts evaporation in a lesson).
      if (s.action === 'sun') continue
      // A powder tipped from a balloon in the lesson comes off a spoon on the shelf.
      const item = (s.item === 'balloon' ? 'spoon' : s.item) as ItemId
      add(s.liquid, lesson.id, s.pourMl, item)
    }
    for (const vessel of Object.values(v.vessels) as VirtualVessel[])
      if (vessel.start) add(vessel.start.liquid, lesson.id, 10, 'bottle')
  }
  for (const h of hazards) {
    const id = hazardLiquid(h.id)
    const rgb = HAZARD_RGB[h.id] ?? [228, 234, 238]
    liquids.set(id, {
      id,
      name: h.name,
      rgb,
      opacity: 0.35,
      turbidity: 0,
      source: 'lessons/hazards.json (shown only; never part of a reaction)',
    })
    sources[id] = { liquid: id, hazardId: h.id, pourMl: 5, item: 'bottle', lessonIds: [] }
  }
  return { sources, reactions, liquids }
}

/**
 * The engine's setup for the bench as it stands: the student's vessels and the sources
 * on the bench, with every sandbox reaction.
 */
export function sandboxSetup(
  table: SandboxTable,
  vessels: Record<string, VirtualVessel>,
  sourceIds: readonly string[],
): LessonVirtual {
  return {
    vessels,
    sources: Object.fromEntries(
      sourceIds
        .filter((id) => table.sources[id])
        .map((id) => {
          const s = table.sources[id]
          return [id, { liquid: s.liquid, pourMl: s.pourMl, item: s.item }]
        }),
    ),
    reactions: table.reactions,
  }
}

/**
 * True when a pour brought a new liquid into a vessel that already held something and
 * no lesson reaction started: the bench then says "Nothing visible happens" (never an
 * invented reaction). Topping up a liquid that is already there is not a new mix.
 */
export function nothingVisible(
  before: VesselState | undefined,
  after: VesselState,
  liquid: string,
): boolean {
  const had = Object.entries(before?.contents ?? {})
    .filter(([, ml]) => ml > 0)
    .map(([l]) => l)
  if (!had.length || had.includes(liquid)) return false
  return (after.reaction ?? null) === (before?.reaction ?? null)
}
