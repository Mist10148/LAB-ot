/**
 * A light object tracker for scans (docs/plans/scan-accuracy.md §2): each physical item
 * on the table gets an id that lasts across frames and camera pans, so counts come from
 * tracked items, not from one frame's boxes. Panning across a table adds new items but
 * never counts the same cup twice.
 *
 * SORT-style (Bewley et al. 2016) without a Kalman filter: greedy matching by IoU, then
 * by centre distance, within a family of look-alike labels (`fusion.ts`). The camera's
 * pan is the median shift of the matched tracks; a track that leaves the view keeps its
 * place on the "table" (frame coordinates plus the summed pan) for `forgetMs`, so it is
 * matched again when the camera comes back.
 *
 * Pure, relative imports only (the evaluation harness runs it in Node). Pixels of the
 * source frame, milliseconds.
 */
import type { Fused } from './fusion.ts'
import { iouBox, topLabels } from './fusion.ts'
import type { ClassRule } from './thresholds.ts'

export interface Box {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface Track {
  id: number
  family: string
  /** Last box in this frame's coordinates (predicted from the pan while out of view). */
  box: Box
  /** Summed score per label over the track's life, and how many frames named it. */
  votes: Record<string, number>
  seen: Record<string, number>
  /** The label shown (after the scan's preference) unless the student pinned one. */
  label: string
  /** The label the student chose for it ("Is this a beaker or a cup?"). */
  pinned?: string
  /** Hit (true) or miss per frame for the last `window` frames, newest last. */
  history: boolean[]
  hits: number
  /** Best and mean score of its boxes. */
  best: number
  meanScore: number
  firstSeen: number
  lastSeen: number
  confirmed: boolean
  /** Seen in the latest frame. */
  visible: boolean
  /** Summed pan when it was last seen (to predict where it went). */
  panAtSeen: { x: number; y: number }
  /** A question for the student when two look-alike labels are close, else null. */
  ask: [string, string] | null
  /** Dropped by the student ("Neither" / "that's not right"). */
  dropped?: boolean
  /** Seen so far only cut by the frame's edge: needs `EDGE_NEED` more frames to count. */
  cutOnly?: boolean
}

export interface TrackerOptions {
  /** IoU for a match. */
  iou: number
  /** Centre distance for a match, as a share of the track's box diagonal. */
  centre: number
  /** Unconfirmed tracks not seen for this long are forgotten, ms. */
  forgetMs: number
  /** Confirmed tracks seen within this long count in `live()`, ms. */
  liveMs: number
  /** Two look-alike labels within this share of each other's votes: ask. */
  askMargin: number
  /** The confirm rule for a label. */
  rule: (label: string) => ClassRule
  /** Weight of a label's votes (the scan mode's preference). */
  weight: (label: string) => number
  /** Extra hits a track needs when none of its labels is expected (lesson context). */
  extraNeed: (label: string) => number
  /** Whether two labels are worth a question (they mean different things). */
  askable: (a: string, b: string) => boolean
}

const DEFAULTS: TrackerOptions = {
  iou: 0.3,
  centre: 0.5,
  forgetMs: 10_000,
  liveMs: 1500,
  askMargin: 0.15,
  rule: () => ({ minScore: 0.35, confirmScore: 0.5, need: 3, window: 5 }),
  weight: () => 1,
  extraNeed: () => 0,
  askable: () => true,
}

/** A box this close to the frame's edge (share of its longer side) is cut by it. */
const EDGE_SHARE = 0.01
/** Extra frames an item seen only cut by the edge needs to count. */
const EDGE_NEED = 2

const cx = (b: Box) => (b.x1 + b.x2) / 2
const cy = (b: Box) => (b.y1 + b.y2) / 2
const diag = (b: Box) => Math.hypot(b.x2 - b.x1, b.y2 - b.y1)
const shift = (b: Box, dx: number, dy: number): Box => ({
  x1: b.x1 + dx,
  y1: b.y1 + dy,
  x2: b.x2 + dx,
  y2: b.y2 + dy,
})

function median(v: number[]): number {
  if (!v.length) return 0
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export class Tracker {
  private tracks: Track[] = []
  private nextId = 1
  private pan = { x: 0, y: 0 }
  readonly opts: TrackerOptions

  constructor(opts: Partial<TrackerOptions> = {}) {
    this.opts = { ...DEFAULTS, ...opts }
  }

  /** Forget everything (a new scan or a new lesson step). */
  reset() {
    this.tracks = []
    this.pan = { x: 0, y: 0 }
  }

  /** Where a track is expected now: its last box moved by the pan since it was seen. */
  private predicted(t: Track): Box {
    return t.visible ? t.box : shift(t.box, this.pan.x - t.panAtSeen.x, this.pan.y - t.panAtSeen.y)
  }

  /**
   * One frame of fused boxes at time `now`. Returns the tracks seen in it. With the frame's
   * size, an item first seen cut by the frame's edge (only partly in view) needs `EDGE_NEED`
   * more frames to count, until it is seen whole: a still photo of it still counts, but a
   * half-seen item at the edge of a panning camera does not become a second item.
   * `labRan` says whether the lab model ran on this frame (it may run every 3rd frame).
   */
  update(
    boxes: readonly Fused[],
    now: number,
    frame?: { width: number; height: number },
    labRan = true,
  ): Track[] {
    const o = this.opts
    const live = this.tracks.filter((t) => !t.dropped)
    const pred = new Map(live.map((t) => [t, this.predicted(t)]))
    // Every possible pair in a family, best first: IoU, then closeness of centres.
    const pairs: { t: Track; b: number; key: number }[] = []
    boxes.forEach((d, b) => {
      for (const t of live) {
        if (t.family !== d.family) continue
        const p = pred.get(t)!
        const overlap = iouBox(p, d)
        if (overlap >= o.iou) {
          pairs.push({ t, b, key: 1 + overlap })
          continue
        }
        const dist = Math.hypot(cx(p) - cx(d), cy(p) - cy(d))
        const reach = o.centre * diag(p)
        if (dist < reach) pairs.push({ t, b, key: 1 - dist / reach })
      }
    })
    pairs.sort((a, b) => b.key - a.key)
    const usedT = new Set<Track>()
    const usedB = new Set<number>()
    const matched: { t: Track; d: Fused }[] = []
    for (const p of pairs) {
      if (usedT.has(p.t) || usedB.has(p.b)) continue
      usedT.add(p.t)
      usedB.add(p.b)
      matched.push({ t: p.t, d: boxes[p.b] })
    }
    // The camera's pan this frame: the median shift of the items that were in view.
    const moved = matched.filter((m) => m.t.visible)
    if (moved.length) {
      this.pan.x += median(moved.map((m) => cx(m.d) - cx(m.t.box)))
      this.pan.y += median(moved.map((m) => cy(m.d) - cy(m.t.box)))
    }
    for (const t of live) {
      if (!usedT.has(t)) {
        if (t.visible) {
          t.visible = false
          t.panAtSeen = { ...this.pan }
        }
        // An item only the lab model has named can't be seen on a frame it did not run on
        // (every 3rd frame on a slower phone): that frame is no miss (B-167).
        if (labRan || !labOnly(t)) this.push(t, false)
      }
    }
    const edge = frame ? EDGE_SHARE * Math.max(frame.width, frame.height) : -1
    const cut = (d: Fused) =>
      !!frame &&
      (d.x1 <= edge || d.y1 <= edge || d.x2 >= frame.width - edge || d.y2 >= frame.height - edge)
    for (const { t, d } of matched) if (!cut(d)) t.cutOnly = false
    for (const { t, d } of matched) this.hit(t, d, now)
    boxes.forEach((d, b) => {
      if (!usedB.has(b)) this.spawn(d, now, cut(d))
    })
    // Forget tentative tracks that went away; confirmed ones stay in the tally.
    this.tracks = this.tracks.filter(
      (t) => t.confirmed || t.dropped || now - t.lastSeen <= o.forgetMs,
    )
    return this.tracks.filter((t) => t.visible && !t.dropped)
  }

  private push(t: Track, hit: boolean) {
    const w = this.opts.rule(t.label).window
    t.history.push(hit)
    while (t.history.length > w) t.history.shift()
  }

  private spawn(d: Fused, now: number, cutOnly = false) {
    const t: Track = {
      id: this.nextId++,
      family: d.family,
      box: { x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 },
      votes: {},
      seen: {},
      label: '',
      history: [],
      hits: 0,
      best: 0,
      meanScore: 0,
      firstSeen: now,
      lastSeen: now,
      confirmed: false,
      visible: true,
      panAtSeen: { ...this.pan },
      ask: null,
      cutOnly,
    }
    this.tracks.push(t)
    this.hit(t, d, now)
  }

  private hit(t: Track, d: Fused, now: number) {
    t.box = { x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 }
    t.visible = true
    t.lastSeen = now
    t.panAtSeen = { ...this.pan }
    for (const [l, v] of Object.entries(d.votes)) {
      t.votes[l] = (t.votes[l] ?? 0) + v
      t.seen[l] = (t.seen[l] ?? 0) + 1
    }
    t.meanScore = (t.meanScore * t.hits + d.score) / (t.hits + 1)
    t.hits++
    t.best = Math.max(t.best, d.score)
    this.relabel(t)
    const rule = this.opts.rule(t.label)
    // A weak box keeps the track alive but does not count toward confirming it.
    this.push(t, d.score >= rule.confirmScore)
    const need = rule.need + this.opts.extraNeed(t.label) + (t.cutOnly ? EDGE_NEED : 0)
    if (!t.confirmed && t.history.filter(Boolean).length >= need) t.confirmed = true
  }

  /**
   * Labels ranked by their mean score (times the mode's weight), not their sum: the lab
   * model may run only every 3rd frame and must not lose to COCO for running less. A
   * label needs two sightings to lead unless it is the only one.
   */
  private relabel(t: Track) {
    const most = Math.max(...Object.values(t.seen))
    const means: Record<string, number> = {}
    for (const [l, v] of Object.entries(t.votes))
      if (t.seen[l] >= Math.min(2, most)) means[l] = v / t.seen[l]
    const ranked = topLabels(means, this.opts.weight)
    t.label = t.pinned ?? ranked[0]?.label ?? t.family
    t.ask = null
    if (t.pinned || ranked.length < 2) return
    const [a, b] = ranked
    if ((a.score - b.score) / a.score < this.opts.askMargin && this.opts.askable(a.label, b.label))
      t.ask = [a.label, b.label]
  }

  /** The student answered "Is this a beaker or a cup?": `label`, or null for neither. */
  answer(id: number, label: string | null) {
    const t = this.tracks.find((x) => x.id === id)
    if (!t) return
    if (label === null) {
      t.dropped = true
      return
    }
    t.pinned = label
    t.confirmed = true
    this.relabel(t)
  }

  /** Every track, for drawing and tests. */
  all(): readonly Track[] {
    return this.tracks
  }

  /** Confirmed items seen in the last `liveMs`, per label: what is on the table now. */
  live(now: number): Map<string, number> {
    return count(
      this.tracks.filter((t) => t.confirmed && !t.dropped && now - t.lastSeen <= this.opts.liveMs),
    )
  }

  /** Every item confirmed during this scan, per label: the scan's inventory. */
  tally(): Map<string, number> {
    return count(this.tracks.filter((t) => t.confirmed && !t.dropped))
  }

  /** Tracks waiting on the student's answer. */
  questions(): Track[] {
    return this.tracks.filter((t) => t.ask && !t.dropped && t.visible)
  }
}

/** Every name this track was given came from the lab model. */
const labOnly = (t: Track) => {
  const labels = Object.keys(t.votes)
  return labels.length > 0 && labels.every((l) => l.startsWith('lab_'))
}

function count(tracks: readonly Track[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const t of tracks) out.set(t.label, (out.get(t.label) ?? 0) + 1)
  return out
}
