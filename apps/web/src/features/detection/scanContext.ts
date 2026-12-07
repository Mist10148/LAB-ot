/**
 * What a scan is for (docs/plans/scan-accuracy.md §4): Full Kit (lab glassware), Improvised
 * (household substitutes) or the sandbox, and in a lesson, which materials the lesson
 * needs. It turns that into the tracker's preferences: which model's label wins a tie,
 * what needs more evidence, what is worth asking about, and how often the lab model runs.
 * Pure, relative imports only.
 */
import { sourceOf } from './fusion.ts'
import type { ClassRule } from './thresholds.ts'
import type { TrackerOptions } from './tracker.ts'

/**
 * `full_kit` prefers lab labels, `improvised` household ones; the Experiment Finder and the
 * sandbox take whichever the models are surer of.
 */
export type ScanMode = 'full_kit' | 'improvised' | 'sandbox' | 'finder'

export interface ScanContext {
  mode: ScanMode
  /** In a lesson: the material ids it needs (expected items sort first). */
  expected?: readonly string[]
}

/** The slice of a material the scan needs. */
export interface ScanMaterial {
  id: string
  detectClasses: readonly string[]
}

/** How much more a preferred model's label counts in its family's vote. */
export const PREFER = 1.5

/**
 * Height over width of the look-alikes as the camera sees them (bench catalog sizes):
 * a 9 oz cup 73/95, a 250 mL beaker 95/70, a 500 mL bottle 205/65, a 250 mL conical flask
 * 140/85 (P8-134).
 */
export const ASPECT: Readonly<Record<string, number>> = {
  cup: 73 / 95,
  lab_beaker: 95 / 70,
  bottle: 205 / 65,
  lab_conical_flask: 140 / 85,
}

/**
 * How well a box's height over width fits a look-alike label: 1 at its usual shape,
 * falling off with the log of the ratio (σ = 0.35, about ±40%). Labels with no known
 * shape are not judged.
 */
export function shapeFit(label: string, aspect: number): number {
  const want = ASPECT[label]
  if (!want || !(aspect > 0)) return 1
  const d = Math.log(aspect / want) / 0.35
  return Math.max(0.2, Math.exp(-0.5 * d * d))
}

/** The tracker options for this scan. */
export function trackerOptions(
  ctx: ScanContext,
  materials: readonly ScanMaterial[],
  rule: (label: string) => ClassRule,
  hazards: ReadonlySet<string>,
): Partial<TrackerOptions> {
  const materialsOf = (label: string) =>
    materials.filter((m) => m.detectClasses.includes(label)).map((m) => m.id)
  const expected = ctx.expected ? new Set(ctx.expected) : null
  return {
    rule,
    hazard: (label) => hazards.has(label),
    weight: (label) => {
      const src = sourceOf(label)
      if (ctx.mode === 'full_kit') return src === 'lab' ? PREFER : 1
      if (ctx.mode === 'improvised') return src === 'coco' ? PREFER : 1
      return 1
    },
    // In a lesson, an item it does not need takes one more frame; a hazard never waits.
    extraNeed: (label) =>
      !expected || hazards.has(label) || materialsOf(label).some((m) => expected.has(m)) ? 0 : 1,
    askable: (a, b) => {
      const ma = materialsOf(a).join()
      const mb = materialsOf(b).join()
      if (ma !== mb) return true
      // Same material (a cup stands in for a beaker), but in Full Kit the real equipment
      // matters: "Is this a beaker or a cup?"
      return ctx.mode === 'full_kit' && sourceOf(a) !== sourceOf(b)
    },
  }
}

/**
 * Whether the lab model can run on every frame, where the device can afford it:
 * - Full Kit (lab equipment is the point): Auto tier High, or Medium with the last lab run
 *   under 120 ms;
 * - the Finder and the sandbox (lab and household items alike): Auto tier High only;
 * - Improvised: never (household items are the point).
 * Otherwise it runs every 3rd frame, as before. More lab frames also keep each item in view
 * frame after frame, which is what lets the tracker follow a panning camera.
 */
export function labEveryFrame(
  ctx: ScanContext,
  tier: 'low' | 'medium' | 'high',
  lastLabMs: number | null,
): boolean {
  if (ctx.mode === 'improvised') return false
  if (tier === 'high') return true
  return ctx.mode === 'full_kit' && tier === 'medium' && lastLabMs !== null && lastLabMs < 120
}

/** Expected materials first (in the lesson's order), then the rest as they were. */
export function expectedFirst<T>(
  items: readonly T[],
  idOf: (item: T) => string,
  expected: readonly string[] | undefined,
): T[] {
  if (!expected?.length) return [...items]
  const rank = new Map(expected.map((id, i) => [id, i]))
  return items
    .map((item, i) => ({ item, i, r: rank.get(idOf(item)) ?? Infinity }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.item)
}
