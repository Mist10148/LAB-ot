/**
 * What the 2D and 3D benches share: props, the pour state and the labels (P8-13,
 * P8-30). Kept free of three.js so the 2D bench and the controls never load the 3D
 * chunk. The benches only show what the reaction engine returned (BENCH-ART §1).
 * Spec: docs/plans/bench-art-step1.md
 */
import type { LabelCard } from '@/features/ar-labels/labelContent'
import type { ColorGuide, SourceAction } from '@/content/types'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import type { TFunction } from 'i18next'
import type { ItemId } from '@/features/bench/catalog'
import type { PourVia } from '@/features/bench/interaction'
import { lyingShift, type Dir, type Knock, type MotionState } from '@/features/bench/motion'
import { restTilt } from '@/features/bench/restPose'
import { pourLoop, playSfx, pourSfx } from '@/lib/sfx'
import { POUR_FLOW_MS, POUR_LIFT_MS } from './three/pourTiming'
import { CATALOG } from '@/features/bench/catalog'
import { SOURCE_FILL } from '@/features/bench/physics/model'
import type { LiquidState } from '@/features/bench/liquids'
import { trayPuddle, type PourRefusalReason, type ReactionEvent } from '@/features/rules/reactions'

/** A pour target, as the engine left it. */
export interface BenchVessel {
  id: string
  label: string
  item: ItemId
  volumeMl: number
  capacityMl: number
  /** Engine state (colour-table label or liquid id); null when empty. */
  state: string | null
  /** The state's colour and look from the shared table; null when empty. */
  liquid: LiquidState | null
  /** Knocked over (Job D): which way it lies and what spilled (from the engine). */
  tipped?: { dir: Dir; spilledMl: number; spill: LiquidState | null } | null
  /** The state's name in the current language ("Pink-red"), never colour alone. */
  stateName: string | null
  /** A balloon sits on this vessel. */
  balloon?: { inflated: boolean }
  /** A cloth stretched over the mouth (a filter). */
  cover?: 'cloth'
  /** A solid that has sunk under the liquid (sand under salt water), and how much. */
  sediment?: { liquid: LiquidState; ml: number } | null
}

/** Something that can be poured in this step. */
export interface BenchSource {
  id: string
  label: string
  icon?: string
  item?: ItemId
  liquid?: LiquidState | null
  /** How it goes in (default `pour`): the bench animates that action. */
  action?: SourceAction
  /**
   * The bench vessel it moves contents from. Such a source (and `sun`) is not drawn as
   * an item of its own: the vessel on the bench is what pours, or what goes in the sun.
   */
  from?: string
  /** Only these vessels take it: the other "Pour into" buttons are not offered. */
  into?: string[]
  /** How much one pour adds, mL: a missed stream's puddle is never more (P8-199). */
  pourMl?: number
}

/**
 * What each source has given so far, mL, from the engine's events (sources never run out
 * in the engine): its drawn liquid drops by this, in step with the receiving cup.
 */
export function usePoured(event: BenchEvent | null | undefined) {
  const [poured, setPoured] = useState<ReadonlyMap<string, number>>(new Map())
  const counted = useRef(-1)
  useEffect(() => {
    if (!event || counted.current === event.seq) return
    counted.current = event.seq
    setPoured((m) =>
      new Map(m).set(event.source, (m.get(event.source) ?? 0) + Math.max(0, event.addedMl)),
    )
  }, [event])
  return poured
}

/** The liquid drawn in a source: what it starts with, less what it gave, never empty. */
export const sourceVolume = (item: ItemId, pouredMl = 0) =>
  Math.max(CATALOG[item].capacityMl * 0.15, CATALOG[item].capacityMl * SOURCE_FILL - pouredMl)

/** A puddle a missed stream left on the tray (P8-199): tray mm, mL, colour. */
export interface TrayPuddle {
  key: number
  x: number
  z: number
  ml: number
  rgb: readonly number[]
}
/** At most this many puddles stay on the tray; the oldest dries first. */
export const MAX_PUDDLES = 6

/**
 * How many spills lie on the tray this step, so the lesson can say so and offer to wipe
 * them (P8-245). The benches write it; nothing is saved. `wipe` bumps `wipeSeq`, which
 * both benches watch to dry their tray.
 */
export const useSpills = create<{
  spills: number
  wipeSeq: number
  /** Where the pointer is over a blotch (for the "Click to wipe" tip), or null. */
  hover: { x: number; y: number } | null
  setHover: (at: { x: number; y: number } | null) => void
  add: () => void
  wipe: () => void
  reset: () => void
}>((set) => ({
  spills: 0,
  wipeSeq: 0,
  hover: null,
  setHover: (hover) => set({ hover }),
  add: () => set((s) => ({ spills: s.spills + 1 })),
  wipe: () => set((s) => ({ spills: 0, hover: null, wipeSeq: s.wipeSeq + 1 })),
  reset: () => set({ spills: 0, hover: null }),
}))

/**
 * What the bench's own hint line says right now: the sentence for the newest mistake, or
 * null for the usual how-to-pour hint (P8-252). The player sets it; the bench shows it.
 */
export const useBenchNote = create<{ note: string | null; set: (n: string | null) => void }>(
  (set) => ({ note: null, set: (note) => set({ note }) }),
)

/**
 * The puddles on the tray for this step: `add` is the PourDrag's `onMiss`. The engine
 * says how much (`trayPuddle`); nothing is recorded. A new step starts with a dry tray.
 */
export function usePuddles(stepId: string | undefined, sources: readonly BenchSource[]) {
  const [puddles, setPuddles] = useState<TrayPuddle[]>([])
  const seq = useRef(0)
  const latest = useRef(sources)
  latest.current = sources
  const wipeSeq = useSpills((s) => s.wipeSeq)
  useEffect(() => {
    setPuddles([])
    useSpills.getState().reset()
  }, [stepId])
  // "Wipe it up" (the coach's button) dries the tray.
  useEffect(() => setPuddles([]), [wipeSeq])
  const add = useCallback((sourceId: string, ms: number, at: { x: number; z: number }) => {
    const src = latest.current.find((s) => s.id === sourceId)
    const p = src && trayPuddle(src, ms)
    if (!src || !p) return
    playSfx('splash')
    useSpills.getState().add()
    const rgb = src.liquid?.rgb ?? [207, 232, 255]
    setPuddles((l) =>
      [...l, { key: ++seq.current, x: at.x, z: at.z, ml: p.ml, rgb }].slice(-MAX_PUDDLES),
    )
  }, [])
  return [puddles, add] as const
}

/** How something falls into a vessel: a stream, powder from a spoon, or drops. */
export type StreamLook = 'stream' | 'powder' | 'drops'

export const streamLook = (action?: SourceAction): StreamLook =>
  action === 'spoon' ? 'powder' : action === 'drop' ? 'drops' : 'stream'

/** Does anything fall into the vessel? Not for a balloon put on, or a dish in the sun. */
export const fallsIn = (action?: SourceAction) =>
  action !== 'attach' && action !== 'sun' && action !== 'stir'

/** A source drawn as an item the group can pick up (not a vessel's contents or the sun). */
export const isHeldSource = (s: Pick<BenchSource, 'from' | 'action'>) =>
  !s.from && s.action !== 'sun' && s.action !== 'stir'

/** Why a pour did not happen (BENCH-ART §9). */
/** `blocked`: the sandbox's hazard gate stopped it and shows its own stop card. */
export type PourRefusal = PourRefusalReason | 'blocked'
export type PourResult = { ok: true } | { ok: false; reason: PourRefusal }

/**
 * The last thing the engine did, for the benches to animate. `seq` changes every pour;
 * `via` says how it was asked: a hands-on pour (`tilt`, `drag`) was already shown by the
 * student's own hand, so only a tap or button plays the scripted lift-and-pour (P8-198).
 */
export type BenchEvent = ReactionEvent & { seq: number; via?: PourVia }

/** Every bench (2D or 3D) takes exactly these, so the lesson logic never changes. */
export interface BenchProps {
  vessels: BenchVessel[]
  sources: BenchSource[]
  /** The only way a pour reaches the lesson (BENCH-ART §1). */
  onPour: (sourceId: string, vesselId: string, via: PourVia) => PourResult | void
  /** The engine's last result. */
  event?: BenchEvent | null
  stepId: string
  /**
   * A fast drag hit a vessel (Job D). A tip goes to the rules engine, which spills; a
   * wobble changes nothing there but is passed on so both benches report the same.
   */
  onKnock?: (vesselId: string, kind: Exclude<Knock, 'none'>, dir: Dir) => void
  /** Stand a tipped vessel back up (the engine sets it back as it was). */
  onStandUp?: (vesselId: string) => void
  /**
   * For standing the bench on the printed mat (Job A): the lesson's colour guide (its
   * regions are the printed cup circles) and every source of the lesson, so the drawing
   * scale stays the same from step to step.
   */
  mat?: { guide?: ColorGuide; sources: readonly { id: string; item?: ItemId }[] }
  /** Drawn over the bench's upper corners (the player's restart icon and mistake phrase). */
  overlay?: ReactNode
  /** Actionable lesson feedback inside the full-screen camera controls. */
  stageFeedback?: ReactNode
  stageHasProblems?: boolean
  /** The step has a stir button and its amounts are right, so it can be used (P8-256). */
  stirReady?: boolean
  /** Label cards for this step's parts (P8-291), in builds with the full-screen camera flag. */
  labels?: { cards: LabelCard[]; readAloud: boolean }
}

/** The pour state a bench needs: chosen source, last target, and `pour()`. */
export interface BenchPour {
  /** Chosen source, always one of this step's sources (or null when there are none). */
  source: string | null
  setSource: (id: string) => void
  /** Vessel poured into last in this step (highlighted). */
  lastCup: string | null
  canPour: boolean
  /** Announced after a refused pour ("Cup A is full"); cleared by the next pour. */
  notice: string | null
  /**
   * Pour from `from` (default: the chosen source) into a vessel. `null` means the vessel
   * with the balloon. False when nothing was poured (refused, or no source or vessel).
   */
  pour: (vesselId: string | null, from?: string, via?: PourVia) => boolean
  /** A fast drag knocked a vessel (Job D). */
  knock: (vesselId: string, kind: Exclude<Knock, 'none'>, dir: Dir) => void
  standUp: (vesselId: string) => void
  /** How a vessel is moving (both benches draw its pose from this, motion.ts). */
  motion: (vesselId: string) => MotionState
}

/** What a refused pour says (BENCH-ART §9); the others say nothing. */
const REFUSAL_NOTICE: Partial<Record<PourRefusal, string>> = {
  full: 'player.vesselFull',
  tipped: 'player.vesselTipped',
  wrong_vessel: 'player.vesselWrong',
  empty: 'player.vesselEmpty',
  nothing: 'player.sunNothing',
}

export function useBenchPour({
  vessels,
  sources,
  onPour,
  stepId,
  onKnock,
  onStandUp,
  t,
}: Pick<BenchProps, 'vessels' | 'sources' | 'onPour' | 'stepId' | 'onKnock' | 'onStandUp'> & {
  t?: TFunction
}): BenchPour {
  const [picked, setPicked] = useState<string | null>(sources[0]?.id ?? null)
  const [lastCup, setLastCup] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // A refusal ("Cup A is full") describes the bench as it was: once the amounts change by
  // other means (start again, stand up, wipe) it is stale and goes (P8-252).
  const volumeSig = vessels.map((v) => `${Math.round(v.volumeMl)}${v.tipped ? 't' : ''}`).join()
  useEffect(() => setNotice(null), [volumeSig, stepId])
  const latest = useRef({ vessels, t })
  latest.current = { vessels, t }
  // When each vessel last wobbled or tipped: the benches draw the motion from these.
  const moves = useRef(new Map<string, { kind: 'wobble' | 'tipped'; dir: Dir; start: number }>())
  useEffect(() => {
    setLastCup(null)
    setNotice(null)
    // A wobble from the last step is not carried over; a tipped vessel still lies down
    // (the engine says so), just without replaying its fall (B-143).
    moves.current.clear()
  }, [stepId])
  // Only keep a choice that still exists in this step's sources.
  const source = sources.some((s) => s.id === picked) ? picked : (sources[0]?.id ?? null)
  const canPour = sources.length > 0
  return {
    source,
    setSource: setPicked,
    lastCup,
    canPour,
    notice,
    pour: (vesselId, from, via = 'button') => {
      if (!canPour) return false
      const target = vesselId ?? latest.current.vessels.find((v) => v.balloon)?.id
      if (!target) return false
      const src = from && sources.some((s) => s.id === from) ? from : source
      if (!src) return false
      // The sun and the stir button have their own widgets: using one never changes which
      // bottle is picked.
      const used = sources.find((s) => s.id === src)
      const widget = used?.action === 'sun' || used?.action === 'stir'
      if (from && src !== source && !widget) setPicked(src)
      const result = onPour(src, target, via)
      // A tap or button pour is scripted (lift, then flow): its sound follows the stream.
      if (result && !result.ok) playSfx('error')
      else if (via === 'tap' || via === 'button') {
        // The sound follows what is poured: grains from a spoon, running liquid otherwise,
        // none for the sun (P8-255).
        const action = used?.action
        if (action === 'stir') playSfx('bubble')
        else if (action !== 'sun')
          playSfx(pourSfx(action), { delay: POUR_LIFT_MS / 1000, seconds: POUR_FLOW_MS / 1000 })
      } else playSfx('bubble')
      // A refused pour (full or tipped) is not "the cup poured into last" (B-144).
      if (!result || result.ok) setLastCup(target)
      const tr = latest.current.t
      const v = latest.current.vessels.find((x) => x.id === target)
      const say = result && !result.ok ? REFUSAL_NOTICE[result.reason] : undefined
      if (say && tr) setNotice(tr(say, { target: cupName(tr, v?.label ?? target) }))
      else setNotice(null)
      return !result || result.ok
    },
    knock: (vesselId, kind, dir) => {
      const v = latest.current.vessels.find((x) => x.id === vesselId)
      if (!v || v.tipped) return
      moves.current.set(vesselId, {
        kind: kind === 'tip' ? 'tipped' : 'wobble',
        dir,
        start: Date.now(),
      })
      onKnock?.(vesselId, kind, dir)
    },
    standUp: (vesselId) => {
      moves.current.delete(vesselId)
      setNotice(null)
      onStandUp?.(vesselId)
    },
    motion: (vesselId) => {
      const v = latest.current.vessels.find((x) => x.id === vesselId)
      const m = moves.current.get(vesselId)
      // A vessel the engine says is tipped lies on its side; if it tipped before this
      // page (a saved session), it is simply lying there already.
      // It lies at its real angle (a flared cup with its mouth raised, a flask with its neck
      // low), lifted so nothing passes through the tray (B-170).
      if (v?.tipped)
        return {
          kind: 'tipped',
          dir: v.tipped.dir,
          start: m?.kind === 'tipped' ? m.start : -Infinity,
          item: v.item,
          restDeg: restTilt(v.item, v.volumeMl),
        }
      if (m?.kind === 'wobble') return { kind: 'wobble', dir: m.dir, start: m.start, item: v?.item }
      return { kind: 'still' }
    },
  }
}

/**
 * Where a vessel stands on the tray, shifted for a tipped one so its lying body stays on
 * the tray and off its neighbours (Job D). Both benches place vessels with this.
 */
export function vesselSpot(
  v: BenchVessel,
  place: ReadonlyMap<string, { x: number; z: number }>,
  vessels: readonly BenchVessel[],
  tray: { width: number; depth: number },
): { x: number; z: number } {
  const p = place.get(v.id) ?? { x: 0, z: 0 }
  if (!v.tipped) return p
  const others = vessels
    .filter((o) => o.id !== v.id)
    .map((o) => ({
      id: o.id,
      ...(place.get(o.id) ?? { x: 0, z: 0 }),
      r: CATALOG[o.item].footprint,
    }))
  const r = CATALOG[v.item].footprint
  const s = lyingShift({ id: v.id, item: v.item, x: p.x, z: p.z, r }, v.tipped.dir, others, tray)
  return { x: p.x + s.x, z: p.z + s.z }
}

/** "Cup A" for a bare letter, else the label itself ("Pour into Cup A" / "Pour into Bottle"). */
export function cupName(t: TFunction, label: string): string {
  return label.length <= 2 ? `${t('player.cup')} ${label}` : label
}

/** "Cup A: pink-red, 45 mL · Cup B: purple, 45 mL", for the aria-live summary. Empty when nothing is in. */
export function colorSummary(t: TFunction, vessels: readonly BenchVessel[]): string {
  return vessels
    .filter((v) => v.stateName || v.tipped)
    .map((v) =>
      v.tipped
        ? `${cupName(t, v.label)}: ${t('player.tippedState')}`
        : `${cupName(t, v.label)}: ${withAmount(v.stateName!.toLowerCase(), v.volumeMl)}${v.balloon?.inflated ? ` (${t('player.balloonFull')})` : ''}`,
    )
    .join(' · ')
}

/** A vessel's label: "A", or "A · pink-red" once there is a liquid (BENCH-ART §6). */
export const labelText = (label: string, state?: string | null) =>
  state ? `${label} · ${state.toLowerCase()}` : label

/**
 * The volume a sand layer is drawn with: at least this much, so a teaspoon of sand (5 mL)
 * still reads as a layer on the cup floor and not a thin line (P8-232).
 */
export const sedimentDrawMl = (ml: number) => Math.max(ml, 14)

/** A liquid's name with how much is in the vessel: "Salt water, 120 mL" (P8-233). */
export const withAmount = (state: string | null | undefined, ml: number) =>
  state && ml >= 1 ? `${state}, ${Math.round(ml)} mL` : (state ?? null)

/** The hand-poured stream's sound follows the stream; it stops when the bench goes away. */
export function usePourSound(streaming: boolean, action?: SourceAction) {
  useEffect(() => pourLoop(streaming, pourSfx(action)), [streaming, action])
  useEffect(() => () => pourLoop(false), [])
}
