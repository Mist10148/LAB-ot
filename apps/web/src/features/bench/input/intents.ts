/**
 * One set of bench intents for every way of working the bench (P8-175). Touch & mouse,
 * Buttons, the keyboard and Hand all turn what the person did into a `BenchIntent`, and
 * `dispatchIntent` turns it into a call on the same two things the benches already use:
 * `useBenchPour` (pour, knock, stand up, choose a source) and `PourDrag` (carry, tilt,
 * release). So a pour is scored, logged and shared the same way whatever the mode, and
 * the Shared AR room's rules (who may pour) still sit in front of `pour`.
 *
 * Pure apart from the calls it is given: no React, no DOM.
 */
import type { ArInteraction } from '@/lib/settings'
import type { PourVia } from '@/features/bench/interaction'
import type { Dir, Knock } from '@/features/bench/motion'

export type BenchIntent =
  /** Choose the source to pour from (tap, arrow keys, hand hover then pinch). */
  | { type: 'select'; sourceId: string }
  /** Pick a source up at a bench point (mm) and carry it. */
  | { type: 'carry'; sourceId: string; at: { x: number; z: number } }
  /** Move the carried source to a bench point (mm). */
  | { type: 'move'; at: { x: number; z: number }; now?: number }
  /** Tip the carried source on purpose (wrist roll, degrees from upright). */
  | { type: 'tilt'; deg: number }
  /** Put the carried source down (a near miss over a cup still pours, as on touch). */
  | { type: 'release' }
  /** Drop the carry without pouring (pointer cancelled, hand lost, Esc). */
  | { type: 'cancel' }
  /** Pour into a vessel (`null`: the one with the balloon). */
  | { type: 'pour'; vesselId: string | null; from?: string; via?: PourVia }
  | { type: 'knock'; vesselId: string; kind: Exclude<Knock, 'none'>; dir: Dir }
  | { type: 'standUp'; vesselId: string }
  /** Zoom the 3D view by a factor (>1 nearer). */
  | { type: 'zoom'; factor: number }
  /** Turn the 3D view, in screen pixels. */
  | { type: 'orbit'; dx: number; dy: number }

export type IntentType = BenchIntent['type']

/** Looking only: what every mode may do, View only included. */
const LOOK: readonly IntentType[] = ['zoom', 'orbit']
/** Buttons and the keyboard: choose, pour and stand up, but nothing is carried. */
const BUTTONS: readonly IntentType[] = [...LOOK, 'select', 'pour', 'standUp']
/** Touch & mouse and Hand: everything. */
const ALL: readonly IntentType[] = [
  ...BUTTONS,
  'carry',
  'move',
  'tilt',
  'release',
  'cancel',
  'knock',
]

const ALLOWED: Record<ArInteraction, ReadonlySet<IntentType>> = {
  view: new Set(LOOK),
  buttons: new Set(BUTTONS),
  touch: new Set(ALL),
  hand: new Set(ALL),
}

/** May this mode do this? Benches use it instead of comparing mode names. */
export function intentAllowed(mode: ArInteraction, type: IntentType): boolean {
  return ALLOWED[mode].has(type)
}

/**
 * The pour angle, the same for a tipped source and a rolled wrist (P8-202): a `tilt`
 * intent carries the source's tilt, which in Hand mode is the wrist's roll.
 */
export { POUR_TILT_DEG } from '@/lib/gestures'

/** What `dispatchIntent` calls. Only the parts a bench has are needed. */
export interface IntentTargets {
  bench: {
    canPour: boolean
    setSource: (id: string) => void
    pour: (vesselId: string | null, from?: string, via?: PourVia) => void
    knock: (vesselId: string, kind: Exclude<Knock, 'none'>, dir: Dir) => void
    standUp: (vesselId: string) => void
  }
  drag?: {
    readonly source: string | null
    readonly target: string | null
    begin: (sourceId: string, at: { x: number; z: number }) => void
    move: (at: { x: number; z: number }, now?: number) => void
    setTilt: (deg: number, now?: number) => void
    end: () => void
    cancel: () => void
  }
  view?: { zoom: (factor: number) => void; orbit: (dx: number, dy: number) => void }
  /** Redraw after a carry changed (benches keep the drag outside React state). */
  changed?: () => void
}

/**
 * Carry out one intent for this mode. Returns false when the mode does not allow it or the
 * bench cannot do it now (nothing to pour in this step, nothing carried), so an input can
 * tell the person why.
 */
export function dispatchIntent(
  mode: ArInteraction,
  intent: BenchIntent,
  t: IntentTargets,
): boolean {
  if (!intentAllowed(mode, intent.type)) return false
  const { bench, drag, view } = t
  const done = () => {
    t.changed?.()
    return true
  }
  switch (intent.type) {
    case 'zoom':
      if (!view || !(intent.factor > 0)) return false
      view.zoom(intent.factor)
      return true
    case 'orbit':
      if (!view) return false
      view.orbit(intent.dx, intent.dy)
      return true
    case 'select':
      bench.setSource(intent.sourceId)
      return true
    case 'pour':
      if (!bench.canPour) return false
      bench.pour(intent.vesselId, intent.from, intent.via ?? 'button')
      return true
    case 'standUp':
      bench.standUp(intent.vesselId)
      return true
    case 'knock':
      bench.knock(intent.vesselId, intent.kind, intent.dir)
      return true
    case 'carry':
      if (!drag || !bench.canPour) return false
      bench.setSource(intent.sourceId)
      drag.begin(intent.sourceId, intent.at)
      return done()
    case 'move':
      if (!drag?.source) return false
      drag.move(intent.at, intent.now)
      return done()
    case 'tilt':
      // The wrist tips the held source; PourDrag pours while its stream rests in a mouth.
      if (!drag?.source) return false
      drag.setTilt(intent.deg)
      return done()
    case 'release':
      if (!drag?.source) return false
      drag.end()
      return done()
    case 'cancel':
      if (!drag?.source) return false
      drag.cancel()
      return done()
  }
}
