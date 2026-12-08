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
import { blend, similarity } from './appearance.ts'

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
  /** Times its shown label changed after it was confirmed (stable labels, P8-128). */
  flips?: number
  /** Its colour signature, a moving average of its boxes' (P8-127). */
  app?: number[]
  /** Merged into an older track that it turned out to be (re-identified). */
  merged?: boolean
  /** A label leading the shown one, and for how many updates in a row (P8-128). */
  challenger?: { label: string; n: number }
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
  /**
   * A hazard (bleach): reported from its first sighting at or above its class's lowest
   * threshold, before it is confirmed, because a hazard must never be missed (P8-135).
   */
  hazard: (label: string) => boolean
  /**
   * Look-alikes (P8-134): how well a box's height over width fits a label (1 fits, less
   * fits worse). Only boxes not cut by the frame's edge are judged. Undefined: off.
   */
  shape?: (label: string, aspect: number) => number
  /**
   * Time-based timing (P8-129): an item must be seen over this long, ms, rather than for a
   * fixed number of frames, so a phone that runs the detector three times less often
   * confirms an item about as soon as a fast one. 0 keeps the frame rule.
   */
  confirmMs: number
  /** Grow the matching reach with the time between frames (a slow phone's longer jumps). */
  reachByTime: boolean
  /** Predict where tracks are from the camera's last motion (constant velocity). */
  panVelocity: boolean
  /** Use the colour signature when matching (P8-127). */
  appearance: boolean
  /** A match by closeness alone needs at least this colour similarity. */
  appMin: number
  /** A track out of view is found again this much further away when it looks this alike. */
  appStrong: number
  lostReach: number
  /** Estimate the camera's pan from overlapping matches first (B-178). */
  panIouFirst: boolean
  /**
   * A new track about to be confirmed is first matched to a lost confirmed track of its
   * family near where that one should be now (and alike in colour): the same item seen
   * again after a gap, not one more.
   */
  reidentify: boolean
  /**
   * A lost confirmed track whose expected place lies on a confirmed item in view (IoU ≥
   * 0.5, same family) is that item: two ids took turns on one item. They are merged.
   */
  dedupe: boolean
  /** How near (as a share of its box diagonal) a lost track must be to be re-identified. */
  reidReach: number
  /**
   * Stable labels (P8-128): a confirmed track's label changes only when another leads it
   * by `labelMargin` for `switchAfter` updates in a row (hysteresis).
   */
  stableLabels: boolean
  labelMargin: number
  switchAfter: number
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
  hazard: () => false,
  // Measured on the pan sets (detection-accuracy.md): reach by time helps a slow phone
  // most; 250 ms balances exact counts against repeatability; velocity made it worse.
  confirmMs: 250,
  reachByTime: true,
  panVelocity: false,
  appearance: true,
  appMin: 0.6,
  appStrong: 0.85,
  lostReach: 1.5,
  panIouFirst: true,
  // Re-identifying at confirmation: on the pans, runs agreeing 85.8% → 90.0% (every frame)
  // and 82.5% → 85.0% (slow phone), exact counts unchanged; a reach of 1.5 hurt slow phones.
  reidentify: true,
  reidReach: 1,
  dedupe: true,
  stableLabels: true,
  labelMargin: 0.1,
  switchAfter: 2,
}

/** How fast a track's colour signature follows its new boxes (StrongSORT uses 0.1). */
const APP_RATE = 0.2

/** The frame gap the frame rules were tuned at (a fast phone), ms. */
const NOMINAL_GAP_MS = 100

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
  /** The camera's last pan per ms, and the time of the last frame. */
  private panRate = { x: 0, y: 0 }
  private lastNow = -1
  /** The frame being read is blurred (see `update`). */
  private soft = false
  /** Smoothed time between frames, ms. */
  private gap = NOMINAL_GAP_MS
  readonly opts: TrackerOptions

  constructor(opts: Partial<TrackerOptions> = {}) {
    this.opts = { ...DEFAULTS, ...opts }
  }

  /** Forget everything (a new scan or a new lesson step). */
  reset() {
    this.tracks = []
    this.pan = { x: 0, y: 0 }
    this.panRate = { x: 0, y: 0 }
    this.lastNow = -1
    this.gap = NOMINAL_GAP_MS
  }

  /** The smoothed time between frames, ms. */
  frameGap(): number {
    return this.gap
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
   * A `soft` frame (blurred by motion, P8-130) moves the tracks but neither confirms nor
   * misses anything: a blurred frame must not count items badly.
   */
  update(
    boxes: readonly Fused[],
    now: number,
    frame?: { width: number; height: number },
    labRan = true,
    soft = false,
  ): Track[] {
    this.soft = soft
    const o = this.opts
    const dt = this.lastNow < 0 ? NOMINAL_GAP_MS : Math.max(1, now - this.lastNow)
    if (this.lastNow >= 0) this.gap = this.gap * 0.5 + Math.min(2000, dt) * 0.5
    this.lastNow = now
    // Constant velocity: the camera keeps moving as it did on the last frame.
    const ahead = o.panVelocity
      ? { x: this.panRate.x * dt, y: this.panRate.y * dt }
      : { x: 0, y: 0 }
    const reachK = o.reachByTime ? Math.max(1, Math.sqrt(dt / NOMINAL_GAP_MS)) : 1
    const live = this.tracks.filter((t) => !t.dropped)
    const pred = new Map(live.map((t) => [t, shift(this.predicted(t), ahead.x, ahead.y)]))
    // Every possible pair in a family, best first: IoU, then closeness of centres.
    const pairs: { t: Track; b: number; key: number; iou: boolean }[] = []
    boxes.forEach((d, b) => {
      for (const t of live) {
        if (t.family !== d.family) continue
        const p = pred.get(t)!
        // Colour similarity (NaN when either has no signature: then it decides nothing).
        const sim = o.appearance ? similarity(t.app, d.app) : NaN
        const look = Number.isNaN(sim) ? 1 : sim
        const overlap = iouBox(p, d)
        if (overlap >= o.iou) {
          pairs.push({ t, b, key: 1 + overlap * (0.5 + 0.5 * look), iou: true })
          continue
        }
        // By closeness alone it must also look alike; out of view, alike enough reaches further.
        if (!Number.isNaN(sim) && sim < o.appMin) continue
        const far = !t.visible && !Number.isNaN(sim) && sim >= o.appStrong ? o.lostReach : 1
        const dist = Math.hypot(cx(p) - cx(d), cy(p) - cy(d))
        const reach = o.centre * diag(p) * reachK * far
        if (dist < reach) pairs.push({ t, b, key: (1 - dist / reach) * look, iou: false })
      }
    })
    pairs.sort((a, b) => b.key - a.key)
    const usedT = new Set<Track>()
    const usedB = new Set<number>()
    const matched: { t: Track; d: Fused; iou: boolean }[] = []
    for (const p of pairs) {
      if (usedT.has(p.t) || usedB.has(p.b)) continue
      usedT.add(p.t)
      usedB.add(p.b)
      matched.push({ t: p.t, d: boxes[p.b], iou: p.iou })
    }
    // The camera's pan this frame: the median shift of the items that were in view; from
    // the overlapping matches when there are any, so one far match cannot jump it (B-178).
    const inView = matched.filter((m) => m.t.visible)
    const sure = o.panIouFirst ? inView.filter((m) => m.iou) : []
    const moved = sure.length ? sure : inView
    if (moved.length) {
      const sx = median(moved.map((m) => cx(m.d) - cx(m.t.box)))
      const sy = median(moved.map((m) => cy(m.d) - cy(m.t.box)))
      this.pan.x += sx
      this.pan.y += sy
      this.panRate = { x: sx / dt, y: sy / dt }
    } else this.panRate = { x: 0, y: 0 }
    for (const t of live) {
      if (!usedT.has(t)) {
        if (t.visible) {
          t.visible = false
          t.panAtSeen = { ...this.pan }
        }
        // An item the lab model has named may be one only it can see, and it did not run on
        // this frame (every 3rd frame on a slower phone): that frame is no miss (B-167).
        if (!soft && (labRan || !namedByLab(t))) this.push(t, false)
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
    if (o.dedupe) this.mergeTwins(now)
    // Forget tentative tracks that went away; confirmed ones stay in the tally. Dropped
    // and merged tracks never count or match again, so they go too: a long scan no
    // longer keeps every one of them (P8-157).
    this.tracks = this.tracks.filter(
      (t) => (t.confirmed && !t.dropped) || now - t.lastSeen <= o.forgetMs,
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
    if (d.app) t.app = t.app ? blend(t.app, d.app, APP_RATE) : [...d.app]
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
    if (this.soft) return
    const rule = this.opts.rule(t.label)
    // A weak box keeps the track alive but does not count toward confirming it.
    this.push(t, d.score >= rule.confirmScore)
    const need = this.need(rule.need) + this.opts.extraNeed(t.label) + (t.cutOnly ? EDGE_NEED : 0)
    if (!t.confirmed && t.history.filter(Boolean).length >= need) {
      const same = this.opts.reidentify ? this.lostTwin(t) : null
      if (same) this.absorb(same, t, now)
      else t.confirmed = true
    }
  }

  /** Merges lost confirmed tracks into the confirmed item in view they turned out to be. */
  private mergeTwins(now: number) {
    const seen = this.tracks.filter((t) => t.confirmed && t.visible && !t.dropped)
    for (const lost of this.tracks) {
      if (!lost.confirmed || lost.visible || lost.dropped || lost.pinned) continue
      const p = this.predicted(lost)
      const twin = seen.find(
        (v) =>
          v.family === lost.family &&
          iouBox(p, v.box) >= 0.5 &&
          !(this.opts.appearance && similarity(v.app, lost.app) < this.opts.appMin),
      )
      if (!twin) continue
      // The older id stays (it was counted first).
      const [keep, gone] = lost.id < twin.id ? [lost, twin] : [twin, lost]
      if (keep === lost) this.absorb(lost, twin, now)
      else {
        gone.dropped = true
        gone.merged = true
      }
    }
  }

  /** A lost confirmed track this new one is most likely the same item as, or null. */
  private lostTwin(t: Track): Track | null {
    let best: Track | null = null
    let bestD = Infinity
    for (const o of this.tracks) {
      if (o === t || !o.confirmed || o.visible || o.dropped || o.family !== t.family) continue
      const p = this.predicted(o)
      const sim = this.opts.appearance ? similarity(o.app, t.app) : NaN
      if (!Number.isNaN(sim) && sim < this.opts.appMin) continue
      const d = Math.hypot(cx(p) - cx(t.box), cy(p) - cy(t.box))
      if (d < diag(p) * this.opts.reidReach && d < bestD) {
        best = o
        bestD = d
      }
    }
    return best
  }

  /** The lost track takes over the new one's place: one item, seen again. */
  private absorb(old: Track, fresh: Track, now: number) {
    old.box = fresh.box
    old.visible = true
    old.lastSeen = now
    old.panAtSeen = { ...this.pan }
    for (const [l, v] of Object.entries(fresh.votes)) {
      old.votes[l] = (old.votes[l] ?? 0) + v
      old.seen[l] = (old.seen[l] ?? 0) + (fresh.seen[l] ?? 0)
    }
    if (fresh.app) old.app = old.app ? blend(old.app, fresh.app, APP_RATE) : fresh.app
    fresh.dropped = true
    fresh.merged = true
  }

  /**
   * Hits a track needs: the class's rule at a fast phone's pace; with `confirmMs`, as many
   * frames as span that long at this phone's pace (at least 2, at most the rule's).
   */
  private need(rule: number): number {
    const ms = this.opts.confirmMs
    if (!ms) return rule
    return Math.max(2, Math.min(rule, Math.round(ms / this.gap) + 1))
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
    const shape = this.opts.shape
    const aspect = (t.box.y2 - t.box.y1) / Math.max(1, t.box.x2 - t.box.x1)
    const weight =
      shape && !t.cutOnly ? (l: string) => this.opts.weight(l) * shape(l, aspect) : this.opts.weight
    const ranked = topLabels(means, weight)
    const was = t.label
    let next = t.pinned ?? ranked[0]?.label ?? t.family
    // Hysteresis: once confirmed, a new leader must lead clearly, update after update.
    if (this.opts.stableLabels && t.confirmed && !t.pinned && was && next !== was) {
      const cur = ranked.find((r) => r.label === was)
      const lead = ranked[0]
      const clear = !cur || lead.score >= cur.score * (1 + this.opts.labelMargin)
      const n = clear && t.challenger?.label === next ? t.challenger.n + 1 : clear ? 1 : 0
      t.challenger = n ? { label: next, n } : undefined
      if (n < this.opts.switchAfter) next = was
    } else t.challenger = undefined
    if (t.confirmed && was && next !== was && !t.pinned) t.flips = (t.flips ?? 0) + 1
    t.label = next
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

  /** Counted: confirmed, or a hazard seen at all (it is never left out, P8-135). */
  private counts(t: Track): boolean {
    return !t.dropped && (t.confirmed || this.opts.hazard(t.label))
  }

  /** Confirmed items seen in the last `liveMs`, per label: what is on the table now. */
  live(now: number): Map<string, number> {
    return count(this.tracks.filter((t) => this.counts(t) && now - t.lastSeen <= this.opts.liveMs))
  }

  /** Every item confirmed during this scan, per label: the scan's inventory. */
  tally(): Map<string, number> {
    return count(this.tracks.filter((t) => this.counts(t)))
  }

  /** Hazards in view now, confirmed or not: the safety warning shows at once. */
  hazards(): Track[] {
    return this.tracks.filter((t) => t.visible && !t.dropped && this.opts.hazard(t.label))
  }

  /** Tracks waiting on the student's answer. */
  questions(): Track[] {
    return this.tracks.filter((t) => t.ask && !t.dropped && t.visible)
  }
}

/** The lab model has named this track at least once. */
const namedByLab = (t: Track) => Object.keys(t.votes).some((l) => l.startsWith('lab_'))

function count(tracks: readonly Track[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const t of tracks) out.set(t.label, (out.get(t.label) ?? 0) + 1)
  return out
}
