/**
 * Per-class thresholds and confirm rules for the detector (docs/plans/scan-accuracy.md §5),
 * from `thresholds.json`. Look-alikes (cup, beaker, bottle, flask) are stricter; hazards
 * (`bleach_bottle` and every `forbidden` class of materials.json) are looser, so a hazard
 * is never missed. Pure, relative imports only (the evaluation harness runs it in Node).
 */
import data from './thresholds.json' with { type: 'json' }

export interface ClassRule {
  /** A box below this score is dropped. */
  minScore: number
  /** A box counts toward confirming its track only at or above this score. */
  confirmScore: number
  /** A track is confirmed after `need` hits in the last `window` frames. */
  need: number
  window: number
}

type Partial4 = Partial<ClassRule>

export class Thresholds {
  readonly default: ClassRule
  private readonly rules = new Map<string, ClassRule>()

  constructor(
    def: ClassRule = data.default,
    classes: Readonly<Record<string, Partial4>> = data.classes,
    hazards: Iterable<string> = [],
    hazard: Partial4 = data.hazard,
  ) {
    this.default = def
    for (const h of hazards) this.rules.set(h, { ...def, ...hazard })
    for (const [k, v] of Object.entries(classes)) this.rules.set(k, { ...def, ...v })
  }

  /** The rule for a class: its own, or the default. */
  rule(label: string): ClassRule {
    return this.rules.get(label) ?? this.default
  }

  /** The lowest minScore of any class: what the decoder must keep. */
  floor(): number {
    let low = this.default.minScore
    for (const r of this.rules.values()) low = Math.min(low, r.minScore)
    return low
  }

  /** Keeps only boxes at or above their own class's minScore. */
  filter<T extends { label: string; score: number }>(dets: readonly T[]): T[] {
    return dets.filter((d) => d.score >= this.rule(d.label).minScore)
  }
}
