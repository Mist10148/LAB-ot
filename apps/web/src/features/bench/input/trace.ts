/**
 * Hand traces (P8-278, P8-279): what the recorder saves and the replay reads. A trace is
 * only the 21 landmarks per frame and a timestamp, never a picture. Scenario names say
 * what the person tried, so the replay knows what should have happened.
 */
import { POUR_TILT_DEG, type BenchIntent } from './intents'
import { HAND_TUNING, HandMachine, type HandTuning, type Landmarks, type Pt } from './hand'

export const SCENARIOS = [
  'pinch-carry-release',
  'slow-pour',
  'fast-pour',
  'fist',
  'hand-leaves',
  'low-light',
  'left-hand',
] as const
export type Scenario = (typeof SCENARIOS)[number]

export interface HandTrace {
  v: 1
  scenario: Scenario
  /** MediaPipe's handedness for the hand, as the camera saw it. */
  hand: 'Left' | 'Right' | 'Unknown'
  /** `synthetic` (made in code) or `recorded` (a real camera, approved before commit). */
  source: 'synthetic' | 'recorded'
  /** Camera picture size, px; the points are 0–1 of it. */
  w: number
  h: number
  /** Short note: device, light, which hand. No names. */
  note?: string
  frames: { t: number; lm: [number, number, number][] | null }[]
}

/** Is this a trace the replay can read (and nothing else rides along)? */
export function isTrace(x: unknown): x is HandTrace {
  const t = x as HandTrace
  return (
    !!t &&
    t.v === 1 &&
    (SCENARIOS as readonly string[]).includes(t.scenario) &&
    Array.isArray(t.frames) &&
    t.frames.every(
      (f) =>
        typeof f.t === 'number' &&
        (f.lm === null ||
          (Array.isArray(f.lm) && f.lm.length === 21 && f.lm.every((p) => p.length === 3))),
    )
  )
}

export const toLandmarks = (lm: [number, number, number][]): Landmarks =>
  lm.map(([x, y, z]) => ({ x, y, z }))

/** What the bench looks like in every replay: one bottle on the left, the cups on the right. */
export const REPLAY_PICK = (p: Pt) => (p.x < 0.5 ? 'bottle' : null)

export interface ReplayResult {
  intents: { t: number; intent: BenchIntent }[]
  /** Carries started. */
  carries: number
  /** Carries that ended before the scenario's own end (a flicker or a false fist). */
  midDrops: number
  /** Cancels (a fist, or the hand lost) the scenario did not ask for. */
  falseFists: number
  /** The highest tilt sent while carrying, degrees. */
  maxTilt: number
  /** The first carry reached the pour angle. */
  pouredFirstTry: boolean
  /** Cursor wobble: root-mean-square of its frame-to-frame change in velocity, px. */
  jitterPx: number
  /** How far the cursor trails the raw pinch point on average, px. */
  lagPx: number
  /** Time from the first frame to the first carry, ms (null: never). */
  firstCarryMs: number | null
  /** How each carry ended. */
  ends: ('release' | 'cancel')[]
}

/** What should happen in each scenario: one carry that ends this way, poured or not. */
export const EXPECT: Record<Scenario, { end: 'release' | 'cancel'; pour: boolean }> = {
  'pinch-carry-release': { end: 'release', pour: false },
  'slow-pour': { end: 'release', pour: true },
  'fast-pour': { end: 'release', pour: true },
  fist: { end: 'cancel', pour: false },
  'hand-leaves': { end: 'cancel', pour: false },
  'low-light': { end: 'release', pour: true },
  'left-hand': { end: 'release', pour: true },
}

/** Run a trace through `HandMachine` and measure it. */
export function replay(trace: HandTrace, tune: HandTuning = HAND_TUNING): ReplayResult {
  const m = new HandMachine({ pick: REPLAY_PICK, toBench: (p) => ({ x: p.x, z: p.y }) }, tune)
  const intents: ReplayResult['intents'] = []
  const ends: ReplayResult['ends'] = []
  let carries = 0
  let carrying = false
  let maxTilt = 0
  let firstMax = 0
  let firstCarryMs: number | null = null
  let sq = 0
  let lag = 0
  let n = 0
  let nLag = 0
  const prev: Pt[] = []
  const t0 = trace.frames[0]?.t ?? 0
  for (const f of trace.frames) {
    const lm = f.lm ? toLandmarks(f.lm) : null
    const { view, intents: out } = m.step(lm, f.t)
    if (lm && view.cursor) {
      const raw = { x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 }
      const c = { x: view.cursor.x * trace.w, y: view.cursor.y * trace.h }
      lag += Math.hypot(c.x - raw.x * trace.w, c.y - raw.y * trace.h)
      nLag++
      prev.push(c)
      if (prev.length > 3) prev.shift()
      if (prev.length === 3) {
        const [a, b, d] = prev
        sq += (d.x - 2 * b.x + a.x) ** 2 + (d.y - 2 * b.y + a.y) ** 2
        n++
      }
    } else prev.length = 0
    for (const intent of out) {
      intents.push({ t: f.t, intent })
      if (intent.type === 'carry') {
        carries++
        carrying = true
        firstCarryMs ??= f.t - t0
      } else if (intent.type === 'tilt' && carrying) {
        maxTilt = Math.max(maxTilt, intent.deg)
        if (carries === 1) firstMax = Math.max(firstMax, intent.deg)
      } else if ((intent.type === 'release' || intent.type === 'cancel') && carrying) {
        carrying = false
        ends.push(intent.type)
      }
    }
  }
  const want = EXPECT[trace.scenario]
  const cancels = ends.filter((e) => e === 'cancel').length
  return {
    intents,
    carries,
    midDrops: Math.max(0, ends.length - 1),
    falseFists: Math.max(0, cancels - (want.end === 'cancel' ? 1 : 0)),
    maxTilt,
    pouredFirstTry: firstMax >= POUR_TILT_DEG,
    jitterPx: n ? Math.sqrt(sq / n) : 0,
    lagPx: nLag ? lag / nLag : 0,
    firstCarryMs,
    ends,
  }
}

/** Did the trace do what its scenario says? */
export function passes(trace: HandTrace, r: ReplayResult): boolean {
  const want = EXPECT[trace.scenario]
  return (
    r.carries === 1 &&
    r.midDrops === 0 &&
    r.ends[0] === want.end &&
    (want.pour ? r.pouredFirstTry : r.maxTilt < POUR_TILT_DEG)
  )
}
