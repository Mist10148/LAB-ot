/**
 * Cross-model fusion (docs/plans/scan-accuracy.md §3): the COCO and lab models (and a
 * tile's boxes) can each see the same physical object, under the same or a related name.
 * Boxes of one family (`equivalence.json`) that overlap are fused into one box, weighted
 * by score (weighted boxes fusion, Solovyev et al. 2019), with a vote per label instead
 * of one label suppressing the other. Replaces merge.ts's beaker-over-cup rule.
 * Pure, relative imports only (the evaluation harness runs it in Node).
 */
import type { Detection } from './decode.ts'
import data from './equivalence.json' with { type: 'json' }

/** A box after fusion: one per physical object in this frame. */
export interface Fused {
  x1: number
  y1: number
  x2: number
  y2: number
  /** Combined confidence, 0–1. */
  score: number
  family: string
  /** Label → summed score of the boxes that called it that. */
  votes: Record<string, number>
  /** Colour signature, score-weighted over the cluster (appearance.ts, P8-127). */
  app?: number[]
}

const FAMILY = new Map<string, string>()
for (const [family, labels] of Object.entries(data.families))
  for (const l of labels) FAMILY.set(l, family)

/** The family a label belongs to: its own name when it has no equivalents. */
export const familyOf = (label: string): string => FAMILY.get(label) ?? label

/** The model a label comes from. */
export const sourceOf = (label: string): 'lab' | 'coco' =>
  label.startsWith('lab_') ? 'lab' : 'coco'

export function iouBox(
  a: { x1: number; y1: number; x2: number; y2: number },
  b: { x1: number; y1: number; x2: number; y2: number },
): number {
  const w = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)
  const h = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1)
  if (w <= 0 || h <= 0) return 0
  const inter = w * h
  const area = (r: typeof a) => (r.x2 - r.x1) * (r.y2 - r.y1)
  return inter / (area(a) + area(b) - inter)
}

/** Intersection over the smaller box: 1 when one box lies inside the other. */
export function iosBox(
  a: { x1: number; y1: number; x2: number; y2: number },
  b: { x1: number; y1: number; x2: number; y2: number },
): number {
  const w = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)
  const h = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1)
  if (w <= 0 || h <= 0) return 0
  const area = (r: typeof a) => (r.x2 - r.x1) * (r.y2 - r.y1)
  return (w * h) / Math.min(area(a), area(b))
}

/** A box almost wholly inside another of its family is the same object seen in part. */
export const INSIDE = 0.85

interface Cluster {
  box: Fused
  members: Detection[]
}

function refit(c: Cluster) {
  let w = 0
  let x1 = 0
  let y1 = 0
  let x2 = 0
  let y2 = 0
  const best = { lab: 0, coco: 0 }
  const votes: Record<string, number> = {}
  let app: number[] | undefined
  let appW = 0
  for (const d of c.members) {
    if (d.app) {
      app = app ? app.map((v, i) => v + d.app![i] * d.score) : d.app.map((v) => v * d.score)
      appW += d.score
    }
    w += d.score
    x1 += d.x1 * d.score
    y1 += d.y1 * d.score
    x2 += d.x2 * d.score
    y2 += d.y2 * d.score
    const src = sourceOf(d.label)
    best[src] = Math.max(best[src], d.score)
    votes[d.label] = (votes[d.label] ?? 0) + d.score
  }
  // One model: its best score. Both agreeing: either could be right (noisy-or), so
  // agreement raises the confidence a little and never lowers it.
  const score = 1 - (1 - best.lab) * (1 - best.coco)
  c.box = { x1: x1 / w, y1: y1 / w, x2: x2 / w, y2: y2 / w, score, family: c.box.family, votes }
  if (app && appW > 0) c.box.app = app.map((v) => v / appW)
}

/**
 * Fuses one frame's boxes from both models: within a family, a box overlapping a cluster
 * by `iou` or more joins it. Highest scores first, so a cluster grows around its best box.
 */
export function fuse(dets: readonly Detection[], iou = 0.55): Fused[] {
  const byFamily = new Map<string, Detection[]>()
  for (const d of dets) {
    const f = familyOf(d.label)
    const list = byFamily.get(f)
    if (list) list.push(d)
    else byFamily.set(f, [d])
  }
  const out: Fused[] = []
  for (const [family, list] of byFamily) {
    const clusters: Cluster[] = []
    for (const d of [...list].sort((a, b) => b.score - a.score)) {
      let home: Cluster | undefined
      let bestIou = iou
      for (const c of clusters) {
        // Overlapping enough, or (one model boxing only part of it) lying inside it.
        const o = Math.max(iouBox(c.box, d), iosBox(c.box, d) >= INSIDE ? iou : 0)
        if (o >= bestIou) {
          bestIou = o
          home = c
        }
      }
      if (home) {
        home.members.push(d)
        refit(home)
      } else {
        const c: Cluster = { box: { ...d, family, votes: {} }, members: [d] }
        refit(c)
        clusters.push(c)
      }
    }
    for (const c of clusters) out.push(c.box)
  }
  return out
}

/** The label with the most votes, after weighting each by `weight(label)`. */
export function topLabels(
  votes: Readonly<Record<string, number>>,
  weight: (label: string) => number = () => 1,
): { label: string; score: number }[] {
  return Object.entries(votes)
    .map(([label, v]) => ({ label, score: v * weight(label) }))
    .sort((a, b) => b.score - a.score || (a.label < b.label ? -1 : 1))
}
