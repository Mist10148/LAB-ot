/**
 * The sandbox's hazard gate (P8-65, docs/plans/sandbox-mode.md §4). Before two liquids
 * meet, the same check the Finder's safety card uses (`checkCombos` over
 * lessons/hazards.json) looks at what would be in the cup. A dangerous pair is blocked
 * in the Virtual sandbox and gets a stop warning in the Real lab; the app can't stop
 * real hands, so there it only warns, with the reason.
 */
import { checkCombos, type ComboWarning } from '@/features/rules/hazards'
import { materialOfLiquid } from './table'

const HAZARD_PREFIX = 'hazard_'

/** The hazard or material id a bench liquid stands for. */
export function idOfLiquid(liquid: string): string | undefined {
  if (liquid.startsWith(HAZARD_PREFIX)) return liquid.slice(HAZARD_PREFIX.length)
  return materialOfLiquid(liquid)
}

/** True for a household chemical (never part of an experiment). */
export const isHazardLiquid = (liquid: string) => liquid.startsWith(HAZARD_PREFIX)

/**
 * The dangerous pair a pour would bring together, or null. `contents` is what the cup
 * holds now (mL by liquid); only liquids actually in it count.
 */
export function checkPour(
  contents: Readonly<Record<string, number>>,
  incoming: string,
): ComboWarning | null {
  const there = Object.entries(contents)
    .filter(([, ml]) => ml > 0)
    .map(([l]) => idOfLiquid(l))
    .filter((id): id is string => !!id)
  const next = idOfLiquid(incoming)
  if (!next || !there.length) return null
  // Only a pair that includes the incoming liquid is new: anything else was already there.
  const found = checkCombos([...there, next]).pairs.find((w) => w.a === next || w.b === next)
  return found ?? null
}

/**
 * Real lab: every dangerous pair among the things on the table (scanned or reported),
 * or between them and a planned pour. The group gets a stop warning for each.
 */
export function checkTable(ids: Iterable<string>): ComboWarning[] {
  return checkCombos(ids).pairs
}

export type SandboxPourCheck =
  | { ok: true }
  /** A pair from hazards.json would meet: stop, with its reason. */
  | { ok: false; reason: 'never_mix'; warning: ComboWarning }
  /** A household chemical stays alone in its own cup: looked at and labelled, never mixed. */
  | { ok: false; reason: 'keep_alone' }

/**
 * The Virtual sandbox's rule for one pour. A dangerous pair is named first (it says why);
 * otherwise a household chemical may go only into an empty cup, and nothing may be added
 * to a cup that holds one, except more of the same.
 */
export function checkSandboxPour(
  contents: Readonly<Record<string, number>>,
  incoming: string,
): SandboxPourCheck {
  const warning = checkPour(contents, incoming)
  if (warning) return { ok: false, reason: 'never_mix', warning }
  const there = Object.entries(contents)
    .filter(([, ml]) => ml > 0)
    .map(([l]) => l)
  const others = there.filter((l) => l !== incoming)
  if (others.length && (isHazardLiquid(incoming) || others.some(isHazardLiquid)))
    return { ok: false, reason: 'keep_alone' }
  return { ok: true }
}
