/**
 * Runs a bench's physics backend (P8-53, P8-55, P8-59). Both benches use it; it imports
 * no engine itself (they load lazily, physics/load.ts) and no three.js.
 * - Starts on the simple backend (Quirky) and switches to the engine once it has loaded.
 * - A switch keeps every item where it is and keeps the tipped state (snapshot/restore),
 *   whichever way it goes, so the frame-rate monitor can step down mid-lesson.
 * - `frame(dt)` steps the world and passes what happened to the bench: a tip goes the
 *   usual way, `bench.knock(id, 'tip', dir)` → the rules engine's `tip()`.
 * - With reduced motion the world is fast-forwarded to rest, so poses snap to their end.
 * Spec: docs/plans/bench-physics.md §1, §7
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import type { HeldPose } from '@/features/bench/interaction'
import { SOURCE_FILL, STEP_S } from '@/features/bench/physics/model'
import { SimpleBackend } from '@/features/bench/physics/simple'
import type { BodyPose, BodySpec, PhysicsBackend } from '@/features/bench/physics/types'
import type { BenchBackend } from '@/lib/graphics'
import type { BenchPour, BenchSource, BenchVessel } from './bench-shared'

export interface PhysicsHost {
  /** The engine in use; 'simple' draws as before (Quirky). */
  kind: BenchBackend
  /** True when a real engine moves the items: draw them from `pose()`. */
  realistic: boolean
  pose: (id: string) => BodyPose | null
  /** Rest offset of a vessel on the simple backend (after a switch from Realistic), mm. */
  offset: (id: string) => { dx: number; dz: number }
  /** The held source and its pose; null lets go. */
  hold: (id: string | null, pose?: HeldPose | null, item?: ItemId) => void
  standUp: (id: string) => void
  /** Steps the world by `dtMs` and reports what happened; true while anything moves. */
  frame: (dtMs: number) => boolean
}

/** The bodies a bench has: its vessels and sources at their layout spots. */
export function benchBodies(
  vessels: readonly BenchVessel[],
  sources: readonly BenchSource[],
  place: ReadonlyMap<string, { x: number; z: number }>,
): BodySpec[] {
  const out: BodySpec[] = []
  for (const v of vessels) {
    const p = place.get(v.id)
    if (!p || v.balloon) continue
    out.push({
      id: v.id,
      item: v.item,
      kind: 'vessel',
      x: p.x,
      z: p.z,
      volumeMl: v.volumeMl,
      tipped: v.tipped?.dir ?? null,
    })
  }
  for (const s of sources) {
    const p = place.get(s.id)
    if (!p) continue
    const item = s.item ?? 'bottle'
    out.push({
      id: s.id,
      item,
      kind: 'source',
      x: p.x,
      z: p.z,
      // A source never runs dry, so the hand holds it half full (B-161: it used to be 0,
      // which skipped the engines' `?? capacity × SOURCE_FILL` and made it weigh nothing).
      volumeMl: CATALOG[item].capacityMl * SOURCE_FILL,
      tipped: null,
    })
  }
  return out
}

/** Most steps run in one frame when reduced motion fast-forwards the world to rest. */
const SNAP_STEPS = 180

export function useBenchPhysics({
  kind,
  bodies,
  tray,
  bench,
  still,
  onChange,
  load,
}: {
  kind: BenchBackend
  bodies: readonly BodySpec[]
  tray: { width: number; depth: number }
  bench: BenchPour
  /** Reduced motion or animations off: snap to the end pose. */
  still: boolean
  /** The world changed outside a frame (an engine loaded, a body was added): redraw. */
  onChange?: () => void
  /** For tests: builds a backend without the lazy chunk. */
  load?: (kind: BenchBackend, tray: { width: number; depth: number }) => Promise<PhysicsBackend>
}): PhysicsHost {
  const ref = useRef<PhysicsBackend>(new SimpleBackend())
  const holding = useRef(false)
  const [, setVersion] = useState(0)
  const latest = useRef({ bodies, bench, still, onChange })
  latest.current = { bodies, bench, still, onChange }
  const trayKey = `${tray.width}x${tray.depth}`
  /** The tray the current engine's walls were built for (engines build their walls once). */
  const builtFor = useRef('')

  // Load the chosen engine; swap without losing positions or the tipped state.
  useEffect(() => {
    let cancelled = false
    const swap = (next: PhysicsBackend) => {
      if (cancelled) {
        next.dispose()
        return
      }
      const old = ref.current
      next.sync(latest.current.bodies)
      next.restore(old.snapshot())
      old.dispose()
      ref.current = next
      builtFor.current = trayKey
      setVersion((n) => n + 1)
      latest.current.onChange?.()
    }
    // Same engine for the same tray: nothing to do. A wider tray (a step with more
    // sources) needs an engine with new walls, or items land outside them (B-149).
    if (kind === ref.current.kind && (kind === 'simple' || builtFor.current === trayKey)) return
    if (kind === 'simple') swap(new SimpleBackend())
    else {
      const loader =
        load ?? ((k, t) => import('@/features/bench/physics/load').then((m) => m.loadBackend(k, t)))
      loader(kind, tray).then(swap, () => {
        // The engine would not load (offline before it was cached): stay Quirky.
      })
    }
    return () => {
      cancelled = true
    }
    // `tray` is read through `trayKey`; positions carry over through snapshot/restore.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, trayKey])

  useEffect(
    () => () => {
      ref.current.dispose()
    },
    [],
  )

  // The lesson changed the bench (a pour, a tip, a new step): update the world.
  useEffect(() => {
    ref.current.sync(bodies)
    if (ref.current.awake()) latest.current.onChange?.()
  }, [bodies])

  return useMemo<PhysicsHost>(
    () => ({
      get kind() {
        return ref.current.kind
      },
      get realistic() {
        return ref.current.kind !== 'simple'
      },
      pose: (id) => ref.current.pose(id),
      offset: (id) => {
        const b = ref.current
        return b instanceof SimpleBackend ? b.offset(id) : { dx: 0, dz: 0 }
      },
      hold: (id, pose, item) => {
        holding.current = !!id
        ref.current.hold(id, pose, item)
      },
      standUp: (id) => ref.current.standUp(id),
      frame: (dtMs) => {
        const b = ref.current
        const { bench, still } = latest.current
        const events = [...b.step(dtMs)]
        // Reduced motion: run the world to rest now, so poses snap to the end (not while
        // an item is held: the hand moves it as the pointer does).
        if (still && !holding.current)
          for (let i = 0; i < SNAP_STEPS && b.awake(); i++) events.push(...b.step(STEP_S * 1000))
        for (const e of events)
          if (e.type === 'tipped' || e.type === 'wobble')
            bench.knock(e.id, e.type === 'tipped' ? 'tip' : 'wobble', e.dir)
        return b.awake()
      },
    }),
    [],
  )
}
