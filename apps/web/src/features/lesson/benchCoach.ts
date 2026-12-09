/**
 * What is wrong on the bench right now, from the step's own bench checks and the vessels
 * (P8-245 to P8-247). Deterministic and local: it reads `BenchContents` only, never gives
 * away an answer, and says nothing about a step that has not asked for a liquid yet.
 *
 * - `tipped`: a vessel lies on its side. Standing it back up puts it as it was.
 * - `too_much`: a vessel holds more of a liquid than the step's bench check allows (its
 *   `max`). That cannot be undone on the bench, so the step offers to start again.
 * Spills on the tray are shown by the benches themselves (`usePuddles`) and wiped there.
 */
import type { Check } from '@/content/types'
import type { BenchContents } from '@/features/rules/reactions'

export type BenchProblem =
  | { kind: 'tipped'; vessel: string }
  | { kind: 'too_much'; vessel: string; liquid: string; ml: number; max: number }

export function benchProblems(
  checks: readonly Check[],
  bench: BenchContents | undefined,
): BenchProblem[] {
  if (!bench) return []
  const out: BenchProblem[] = []
  for (const [vessel, v] of Object.entries(bench))
    if (v.tipped && !v.gone) out.push({ kind: 'tipped', vessel })
  for (const c of checks) {
    if (c.type !== 'bench' || c.max === undefined) continue
    const ml = bench[c.vessel]?.contents[c.liquid] ?? 0
    if (ml > c.max + 1e-6)
      out.push({ kind: 'too_much', vessel: c.vessel, liquid: c.liquid, ml, max: c.max })
  }
  return out
}

/** A mistake that cannot be undone on the bench: only starting the step again fixes it. */
export const needsRestart = (problems: readonly BenchProblem[]) =>
  problems.some((p) => p.kind === 'too_much')

/**
 * Can the mixture be stirred yet? Only once every amount the step asks for is right
 * (P8-256): each bench check that does not itself ask for stirring passes, and nothing is
 * tipped or over its limit. Until then the stir button stays grey.
 */
export function readyToStir(checks: readonly Check[], bench: BenchContents): boolean {
  if (benchProblems(checks, bench).length > 0) return false
  return checks.every((c) => {
    if (c.type !== 'bench' || c.stirred) return true
    const ml = bench[c.vessel]?.contents[c.liquid] ?? 0
    const least = c.min ?? (c.max === undefined ? 1e-6 : 0)
    return ml >= least && (c.max === undefined || ml <= c.max + 1e-6)
  })
}
