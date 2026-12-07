/**
 * Scan evaluation harness (docs/plans/scan-accuracy.md §9). Replays the shipped detectors'
 * raw boxes (written by ml/eval_dump.py) through the app's own TypeScript pipelines:
 *
 * - **before**: one threshold (0.35), the beaker-over-cup merge, the lab model every 3rd
 *   frame (its last boxes kept), 3-of-5 confirmation with the window's median count, and
 *   for a scan the highest count seen (the Finder before P8-90);
 * - **after**: per-class thresholds, cross-model fusion and the tracker in the set's mode.
 *
 * A still image is shown for 9 frames (a group holding the phone still); a video frame by
 * frame. Tiles are not replayed (they need the model on crops). Reports per class
 * precision, recall and false positives (IoU ≥ 0.5 against the labels) and count
 * accuracy: the share of images or videos whose count per class is exactly right.
 *
 * Usage (Node 22.6+):
 *   node --experimental-strip-types scripts/eval-scan.ts full_kit ../../ml/datasets/scan-eval/full-kit.jsonl [--md]
 *   node --experimental-strip-types scripts/eval-scan.ts improvised ../../ml/datasets/scan-eval/improvised.jsonl
 *   node --experimental-strip-types scripts/eval-scan.ts improvised ../../ml/datasets/scan-eval/pans-improvised.jsonl --video
 */
import { readFileSync } from 'node:fs'
import { FrameConfirmer } from '../src/features/detection/confirm.ts'
import type { Detection } from '../src/features/detection/decode.ts'
import { fuse, iouBox } from '../src/features/detection/fusion.ts'
import { mergeDetections } from '../src/features/detection/merge.ts'
import { trackerOptions, type ScanMode } from '../src/features/detection/scanContext.ts'
import { Thresholds } from '../src/features/detection/thresholds.ts'
import { Tracker } from '../src/features/detection/tracker.ts'
import materials from '../../../lessons/materials.json' with { type: 'json' }

type Raw = [number, number, number, number, number, string]
interface Frame {
  source: string
  frame: number
  width: number
  height: number
  coco: Raw[]
  lab: Raw[]
  truth: [number, number, number, number, string][]
  count?: Record<string, number>
}
interface Box {
  x1: number
  y1: number
  x2: number
  y2: number
  label: string
}

const [mode, file, ...flags] = process.argv.slice(2) as [ScanMode, string, ...string[]]
const VIDEO = flags.includes('--video')
const MD = flags.includes('--md')
const DETAIL = flags.includes('--detail')
// Nine frames: the old lab path confirms after 3 lab runs, one every 3rd frame (about 2–3 s).
const STILL_FRAMES = 9
const MATERIALS = materials.materials as { id: string; detectClasses: string[] }[]
const HAZARDS = new Set(
  (materials.forbidden as { detectClass: string }[]).map((f) => f.detectClass),
)
// --thresholds other.json tries other per-class thresholds (how thresholds.json was tuned).
const alt = flags.find((f) => f.startsWith('--thresholds='))?.slice('--thresholds='.length)
const altData = alt ? JSON.parse(readFileSync(alt, 'utf8')) : null
const thresholds = altData
  ? new Thresholds(altData.default, altData.classes, HAZARDS, altData.hazard)
  : new Thresholds(undefined, undefined, HAZARDS)

/** ChemEq25's names ("Porcelain_Mortar Pestle") as the lab model's labels. */
const labName = (n: string) =>
  n.startsWith('lab_') ? n : 'lab_' + n.toLowerCase().replace(/ /g, '_')

/**
 * What a count is about. Full Kit counts lab equipment by its own name (a COCO "cup" on a
 * beaker is wrong there); Improvised counts what the Finder shows: materials.
 */
function evalClass(label: string): string | null {
  if (mode === 'full_kit') return label.startsWith('lab_') ? label : null
  const m = MATERIALS.find((x) => x.detectClasses.includes(label))
  return m ? m.id : null
}

const det = (r: Raw): Detection => ({
  x1: r[0],
  y1: r[1],
  x2: r[2],
  y2: r[3],
  score: r[4],
  label: r[5],
  classId: -1,
})

/** The pipeline before P8-88..90 over a run of frames: the final boxes and the scan's counts. */
function before(frames: Frame[]): { boxes: Box[]; counts: Map<string, number> } {
  const confirmer = new FrameConfirmer()
  const labConfirmer = new FrameConfirmer()
  let lab: Detection[] = []
  const seen = new Map<string, number>()
  let last: Detection[] = []
  let confirmed = new Map<string, number>()
  frames.forEach((f, i) => {
    const id = i + 1
    const coco = f.coco.map(det).filter((d) => d.score >= 0.35)
    if (id % 3 === 1) {
      lab = f.lab.map(det).filter((d) => d.score >= 0.35)
      labConfirmer.push(lab)
    }
    const merged = mergeDetections([...coco, ...lab])
    confirmer.push(merged.filter((d) => !d.label.startsWith('lab_')))
    confirmed = new Map([...confirmer.confirmed(), ...labConfirmer.confirmed()])
    for (const [k, v] of confirmed) seen.set(k, Math.max(v, seen.get(k) ?? 0))
    last = merged
  })
  const boxes = last.filter((d) => confirmed.has(d.label) && d.score >= 0.5)
  return { boxes, counts: VIDEO ? seen : confirmed }
}

/** The pipeline after: thresholds, fusion and the tracker. */
function after(frames: Frame[]): { boxes: Box[]; counts: Map<string, number> } {
  const tracker = new Tracker(
    trackerOptions({ mode }, MATERIALS, (l) => thresholds.rule(l), HAZARDS),
  )
  let now = 0
  frames.forEach((f, i) => {
    const id = i + 1
    const coco = thresholds.filter(f.coco.map(det))
    // Full Kit on a capable device runs the lab model on every frame; elsewhere every 3rd.
    const runLab = mode === 'full_kit' || id % 3 === 1
    const lab = runLab ? thresholds.filter(f.lab.map(det)) : []
    tracker.update(
      fuse([...coco, ...lab]),
      (now += 150),
      { width: f.width, height: f.height },
      runLab,
    )
  })
  const boxes = tracker
    .all()
    .filter((t) => t.confirmed && !t.dropped && t.visible)
    .map((t) => ({ ...t.box, label: t.label }))
  return { boxes, counts: tracker.tally() }
}

/** Counts per evaluation class. */
function byClass(counts: ReadonlyMap<string, number>): Map<string, number> {
  const out = new Map<string, number>()
  for (const [label, n] of counts) {
    const c = evalClass(label)
    if (c) out.set(c, (out.get(c) ?? 0) + n)
  }
  return out
}

interface Tally {
  tp: number
  fp: number
  fn: number
}
type Result = {
  perClass: Map<string, Tally>
  exact: number
  units: number
  absError: number
  /** Items counted twice or that are not there, and items missed. */
  over: number
  under: number
}

function score(groups: Frame[][], run: typeof before): Result {
  const perClass = new Map<string, Tally>()
  const t = (c: string) => {
    let x = perClass.get(c)
    if (!x) perClass.set(c, (x = { tp: 0, fp: 0, fn: 0 }))
    return x
  }
  let exact = 0
  let absError = 0
  let over = 0
  let under = 0
  for (const frames of groups) {
    const { boxes, counts } = run(frames)
    const lastFrame = frames[frames.length - 1]
    // Truth: labelled boxes of a still image, or a video's known counts.
    const truthCounts = new Map<string, number>()
    if (VIDEO) {
      for (const [label, n] of Object.entries(lastFrame.count ?? {})) {
        const c = evalClass(mode === 'full_kit' ? labName(label) : label)
        if (c) truthCounts.set(c, (truthCounts.get(c) ?? 0) + n)
      }
    } else {
      const truth = lastFrame.truth
        .map(([x1, y1, x2, y2, l]) => ({
          x1,
          y1,
          x2,
          y2,
          label: evalClass(mode === 'full_kit' ? labName(l) : l),
        }))
        .filter((b): b is Box => !!b.label)
      for (const b of truth) truthCounts.set(b.label, (truthCounts.get(b.label) ?? 0) + 1)
      // Box matching (still images): greedy by IoU within an evaluation class.
      const preds = boxes
        .map((b) => ({ ...b, label: evalClass(b.label) }))
        .filter((b): b is Box => !!b.label)
      const used = new Set<number>()
      for (const p of preds) {
        let best = -1
        let bestIou = 0.5
        truth.forEach((g, i) => {
          if (used.has(i) || g.label !== p.label) return
          const o = iouBox(p, g)
          if (o >= bestIou) {
            bestIou = o
            best = i
          }
        })
        if (best >= 0) {
          used.add(best)
          t(p.label).tp++
        } else t(p.label).fp++
      }
      truth.forEach((g, i) => {
        if (!used.has(i)) t(g.label).fn++
      })
    }
    const got = byClass(counts)
    if (DETAIL)
      console.log(
        run.name,
        lastFrame.source.split('/').pop(),
        'truth',
        JSON.stringify(Object.fromEntries(truthCounts)),
        'got',
        JSON.stringify(Object.fromEntries(got)),
      )
    const classes = new Set([...got.keys(), ...truthCounts.keys()])
    let right = true
    for (const c of classes) {
      const diff = (got.get(c) ?? 0) - (truthCounts.get(c) ?? 0)
      const d = Math.abs(diff)
      absError += d
      if (diff > 0) over += diff
      else under -= diff
      if (d) right = false
    }
    if (right) exact++
  }
  return { perClass, exact, units: groups.length, absError, over, under }
}

const frames: Frame[] = readFileSync(file, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l))
const bySource = new Map<string, Frame[]>()
for (const f of frames) {
  const list = bySource.get(f.source) ?? []
  list.push(f)
  bySource.set(f.source, list)
}
// --every=N keeps every Nth video frame: what a slow phone processes while the camera pans.
const EVERY = Number(flags.find((f) => f.startsWith('--every='))?.slice(8) ?? 1)
const groups = [...bySource.values()].map((g) =>
  VIDEO
    ? g.sort((a, b) => a.frame - b.frame).filter((_, i) => i % EVERY === 0)
    : Array.from({ length: STILL_FRAMES }, () => g[0]),
)

const results = { before: score(groups, before), after: score(groups, after) }
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : '–')

const lines: string[] = []
const unit = VIDEO ? 'videos' : 'images'
lines.push(`Mode ${mode}, ${groups.length} ${unit} (${file.split('/').pop()})`)
lines.push('')
lines.push('| | Before | After |')
lines.push('|---|---|---|')
lines.push(
  `| Count exactly right | ${pct(results.before.exact, results.before.units)} | ${pct(results.after.exact, results.after.units)} |`,
)
lines.push(
  `| Mean count error per ${VIDEO ? 'video' : 'image'} | ${(results.before.absError / groups.length).toFixed(2)} | ${(results.after.absError / groups.length).toFixed(2)} |`,
)
lines.push(`| Items counted too many (total) | ${results.before.over} | ${results.after.over} |`)
lines.push(`| Items missed (total) | ${results.before.under} | ${results.after.under} |`)
if (!VIDEO) {
  const sum = (r: Result) =>
    [...r.perClass.values()].reduce(
      (a, x) => ({ tp: a.tp + x.tp, fp: a.fp + x.fp, fn: a.fn + x.fn }),
      {
        tp: 0,
        fp: 0,
        fn: 0,
      },
    )
  const b = sum(results.before)
  const a = sum(results.after)
  lines.push(`| Precision (all classes) | ${pct(b.tp, b.tp + b.fp)} | ${pct(a.tp, a.tp + a.fp)} |`)
  lines.push(`| Recall (all classes) | ${pct(b.tp, b.tp + b.fn)} | ${pct(a.tp, a.tp + a.fn)} |`)
  lines.push(`| False positives | ${b.fp} | ${a.fp} |`)
  lines.push('')
  lines.push(
    '| Class | Precision before | after | Recall before | after | FP before | after | In labels |',
  )
  lines.push('|---|---|---|---|---|---|---|---|')
  const classes = new Set([...results.before.perClass.keys(), ...results.after.perClass.keys()])
  for (const c of [...classes].sort()) {
    const x = results.before.perClass.get(c) ?? { tp: 0, fp: 0, fn: 0 }
    const y = results.after.perClass.get(c) ?? { tp: 0, fp: 0, fn: 0 }
    lines.push(
      `| ${c} | ${pct(x.tp, x.tp + x.fp)} | ${pct(y.tp, y.tp + y.fp)} | ${pct(x.tp, x.tp + x.fn)} | ${pct(y.tp, y.tp + y.fn)} | ${x.fp} | ${y.fp} | ${x.tp + x.fn} |`,
    )
  }
}
console.log(MD ? lines.join('\n') : lines.join('\n').replace(/\|/g, ' '))
