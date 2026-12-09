// Replay hand traces through HandMachine (P8-279 to P8-281). The synthetic traces are made
// in code (trace.fixture.ts); recorded ones are read from traces/*.json once approved.
// HAND_REPORT=1 prints the before (P8-178) / after (P8-281) table for docs/plans/hand-mode.md.
import { describe, expect, it } from 'vitest'
import { HAND_TUNING, LEGACY_TUNING } from './hand'
import { isTrace, passes, replay, SCENARIOS, type HandTrace } from './trace'
import { syntheticTrace } from './trace.fixture'

/** HAND_REPORT / HAND_SWEEP come from the shell (vitest runs in Node). */
const env =
  (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}

const recorded = Object.values(
  import.meta.glob<HandTrace>('./traces/*.json', { eager: true, import: 'default' }),
)
const synthetic = SCENARIOS.map(syntheticTrace)
const traces = [...synthetic, ...recorded]

describe('hand traces', () => {
  it('every committed trace is only points and times', () => {
    for (const t of traces) expect(isTrace(t)).toBe(true)
  })

  it.each(traces.map((t) => [`${t.source} ${t.scenario}`, t] as const))(
    '%s does what the scenario says with the tuned values',
    (_name, trace) => {
      const r = replay(trace, HAND_TUNING)
      expect(passes(trace, r), JSON.stringify({ ...r, intents: undefined })).toBe(true)
    },
  )

  it('the tuned cursor wobbles less than the old one and does not trail further', () => {
    const avg = (tune: typeof HAND_TUNING, k: 'jitterPx' | 'lagPx') =>
      synthetic.reduce((a, t) => a + replay(t, tune)[k], 0) / synthetic.length
    expect(avg(HAND_TUNING, 'jitterPx')).toBeLessThan(avg(LEGACY_TUNING, 'jitterPx'))
    expect(avg(HAND_TUNING, 'lagPx')).toBeLessThanOrEqual(avg(LEGACY_TUNING, 'lagPx') * 1.1)
  })

  it.runIf(env.HAND_SWEEP)('sweeps the One-Euro values', () => {
    const out: string[] = []
    for (const minCutoff of [0.5, 0.8, 1, 1.5, 2])
      for (const beta of [0.005, 0.02, 0.05, 0.1, 0.3]) {
        const tune = { ...HAND_TUNING, minCutoff, beta }
        const j = synthetic.reduce((a, t) => a + replay(t, tune).jitterPx, 0) / synthetic.length
        const l = synthetic.reduce((a, t) => a + replay(t, tune).lagPx, 0) / synthetic.length
        out.push(`${minCutoff} ${beta} jitter ${j.toFixed(2)} lag ${l.toFixed(1)}`)
      }
    console.log(out.join(' | '))
  })

  it.runIf(env.HAND_REPORT)('prints the before/after table', () => {
    const rows = traces.map((t) => {
      const b = replay(t, LEGACY_TUNING)
      const a = replay(t, HAND_TUNING)
      const cell = (r: typeof a) =>
        `${passes(t, r) ? 'pass' : 'FAIL'} · ${r.carries} carry · ${r.midDrops} drop · ${r.falseFists} false cancel · tilt ${Math.round(r.maxTilt)}° · jitter ${r.jitterPx.toFixed(2)} px · lag ${r.lagPx.toFixed(1)} px`
      return `| ${t.source} | ${t.scenario} | ${cell(b)} | ${cell(a)} |`
    })
    console.log(
      [
        '| Source | Scenario | Before (P8-178) | After (P8-281) |',
        '|---|---|---|---|',
        ...rows,
      ].join('\n'),
    )
  })
})
