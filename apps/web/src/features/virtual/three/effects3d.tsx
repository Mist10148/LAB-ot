/**
 * Effects the reaction engine asked for (P8-35, BENCH-ART §9): a pour stream that
 * narrows as it falls, bubbles that rise and pop, fizz at the surface, precipitate that
 * settles, and the balloon stretching as it fills. Each one runs on the event's own
 * timing and asks for frames only while it moves (`frameloop="demand"`). With reduced
 * motion or animations off, they jump to their end state.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  Color,
  CylinderGeometry,
  type Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Mesh,
} from 'three'
import type { ReactionEvent } from '@/features/rules/reactions'
import type { StreamLook } from '../bench-shared'
import { balloonGeometry, MM } from './geometry'

/** Seeded random, so the same pour always looks the same (screenshots stay stable). */
function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Where an event is in its timing: 0 before it starts, 1 once it has settled. */
export function eventPhase(e: Pick<ReactionEvent, 'timing'>, elapsedMs: number) {
  const { delayMs, durationMs, settleMs } = e.timing
  const t = elapsedMs - delayMs
  return {
    started: t >= 0,
    /** 0…1 through the main part (fade, fizz, filling). */
    main: durationMs > 0 ? Math.max(0, Math.min(1, t / durationMs)) : t >= 0 ? 1 : 0,
    /** 0…1 through the settling after it. */
    settle:
      settleMs > 0
        ? Math.max(0, Math.min(1, (t - durationMs) / settleMs))
        : t >= durationMs
          ? 1
          : 0,
    done: t >= durationMs + settleMs,
  }
}

/** A clock that restarts on each new event (`seq`) and keeps frames coming until done. */
export function useEventClock(seq: number | undefined, still: boolean, at?: number) {
  const start = useRef<number>(0)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    start.current = performance.now()
    invalidate()
  }, [seq, invalidate])
  // `at` freezes the effect at a moment (the developer gallery's screenshots).
  return () =>
    at !== undefined ? at : still ? Number.POSITIVE_INFINITY : performance.now() - start.current
}

// ---------------------------------------------------------------- pour stream

const streamGeometry = new CylinderGeometry(1, 0.45, 1, 10, 1, true)
streamGeometry.translate(0, -0.5, 0)
const UP = new Vector3(0, 1, 0)

/**
 * A stream from `from` down to `to` (metres), narrowing as it falls (3 mm → 1.4 mm),
 * in the poured liquid's colour.
 */
export function PourStream({
  from,
  to,
  color,
  opacity,
  look = 'stream',
  strength,
  prominent = false,
}: {
  from: Vector3
  to: Vector3
  color: Color
  opacity: number
  /** A stream, powder from a spoon (grains), or drops from a dropper. */
  look?: StreamLook
  /** Optional animated stream width, in the range 0–1. */
  strength?: () => number
  /** A slightly wider, more visible stream for a guided source pour. */
  prominent?: boolean
}) {
  const ref = useRef<Mesh>(null)
  const q = useMemo(() => new Quaternion(), [])
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const dir = to.clone().sub(from)
    const len = dir.length()
    q.setFromUnitVectors(UP, dir.clone().normalize().negate())
    m.position.copy(from)
    m.quaternion.copy(q)
    const width = Math.max(0, Math.min(1, strength?.() ?? 1))
    const radius = (prominent ? 2.6 : 1.5) * MM * width
    m.scale.set(radius, len, radius)
  })
  if (look !== 'stream') {
    // Grains or drops spaced along the fall.
    const n = look === 'drops' ? 4 : 9
    const r = (look === 'drops' ? 2.2 : 1.1) * MM
    return (
      <group>
        {Array.from({ length: n }, (_, i) => {
          const t = (i + 0.5) / n
          const p = from.clone().lerp(to, t)
          return (
            <mesh key={i} position={p} scale={[r, r, r]} geometry={bubbleGeometry} renderOrder={2}>
              <meshStandardMaterial
                color={color}
                transparent={look === 'drops'}
                opacity={look === 'drops' ? Math.max(0.75, opacity) : 1}
                roughness={look === 'drops' ? 0.1 : 0.9}
              />
            </mesh>
          )
        })}
      </group>
    )
  }
  return (
    <mesh ref={ref} geometry={streamGeometry} renderOrder={2}>
      <meshStandardMaterial
        color={color}
        transparent
        opacity={Math.max(prominent ? 0.9 : 0.55, opacity)}
        roughness={0.1}
        depthWrite={false}
      />
    </mesh>
  )
}

// ---------------------------------------------------------------- bubbles and fizz

const bubbleGeometry = new SphereGeometry(1, 8, 6)
// Bright, slightly reflective bubbles: they catch the studio lights even in a pale liquid.
const bubbleMaterial = new MeshStandardMaterial({
  color: '#ffffff',
  transparent: true,
  opacity: 0.85,
  roughness: 0.05,
  metalness: 0.35,
  depthWrite: false,
})
const m4 = new Matrix4()
const v = new Vector3()
const qi = new Quaternion()
const s3 = new Vector3()

/**
 * Bubbles rising through the liquid while the reaction runs (and thinning out as it
 * settles), and small bubbles popping at the surface (fizz).
 */
export function Bubbles({
  event,
  radius,
  floor,
  level,
  fizz,
  bubbles,
  still,
  at,
}: {
  event: ReactionEvent & { seq: number }
  /** Freeze at this many ms into the event (gallery). */
  at?: number
  /** Liquid radius, mm. */
  radius: number
  floor: number
  level: number
  fizz: boolean
  bubbles: boolean
  still: boolean
}) {
  const N = 26
  const ref = useRef<InstancedMesh>(null)
  const clock = useEventClock(event.seq, still, at)
  const seeds = useMemo(() => {
    const r = rng(event.seq * 97 + 13)
    return Array.from({ length: N }, () => ({
      a: r() * Math.PI * 2,
      d: Math.sqrt(r()) * 0.8,
      speed: 0.6 + r() * 0.8,
      offset: r(),
      size: 0.8 + r() * 1.4,
    }))
  }, [event.seq])
  useFrame((state) => {
    const mesh = ref.current
    if (!mesh) return
    const ms = clock()
    const p = eventPhase(event, ms)
    // Reduced motion: a still picture of a few bubbles instead of rising ones (B-127).
    const frozen = still && at === undefined
    const live = frozen ? 0.35 : p.started && !p.done ? 1 - p.settle : 0
    const t = frozen ? 0.5 : ms / 1000
    for (let i = 0; i < N; i++) {
      const sd = seeds[i]
      const visible = i < Math.round(N * live) && (i % 2 === 0 ? bubbles : fizz || bubbles)
      const rise = (sd.offset + t * sd.speed * 0.6) % 1
      const atSurface = i % 2 === 1 && fizz
      const y = atSurface ? level - 0.6 : floor + (level - floor) * rise
      const pop = atSurface ? Math.abs(Math.sin((t * 4 + sd.offset * 10) % Math.PI)) : 1
      v.set(Math.cos(sd.a) * radius * sd.d * MM, y * MM, Math.sin(sd.a) * radius * sd.d * MM)
      const size = visible ? sd.size * (atSurface ? pop : 0.6 + rise * 0.5) * MM : 0
      s3.setScalar(size)
      m4.compose(v, qi, s3)
      mesh.setMatrixAt(i, m4)
    }
    mesh.instanceMatrix.needsUpdate = true
    if (live > 0 && !frozen) state.invalidate()
  })
  return (
    <instancedMesh
      ref={ref}
      args={[bubbleGeometry, bubbleMaterial, N]}
      renderOrder={2}
      frustumCulled={false}
    />
  )
}

// ---------------------------------------------------------------- evaporating

/**
 * Faint wisps that rise from the dish while the sun dries it (P8-244), as the 2D bench
 * draws. Reduced motion keeps still wisps for the length of the event.
 */
export function Vapor3D({
  event,
  radius,
  level,
  still,
  at,
}: {
  event: ReactionEvent & { seq: number }
  at?: number
  /** Dish radius, mm. */
  radius: number
  level: number
  still: boolean
}) {
  const group = useRef<Group>(null)
  const clock = useEventClock(event.seq, still, at)
  const wisps = useMemo(
    () => [0, 1, 2, 3].map((i) => ({ a: i * 1.9, d: 0.25 + (i % 2) * 0.25 })),
    [],
  )
  useFrame((state) => {
    const g = group.current
    if (!g) return
    const ms = clock()
    const p = eventPhase(event, ms)
    const frozen = still && at === undefined
    const live = frozen || (p.started && !p.done)
    g.visible = live
    if (!live) return
    g.children.forEach((child, i) => {
      const w = wisps[i]
      const t = frozen ? 0.4 + i * 0.15 : ((ms / 1000) * 0.45 + i * 0.25) % 1
      child.position.set(
        Math.cos(w.a) * radius * w.d * MM,
        (level + 4 + t * 34) * MM,
        Math.sin(w.a) * radius * w.d * MM,
      )
      child.scale.setScalar((2.5 + t * 3) * MM)
      const m = (child as Mesh).material as MeshStandardMaterial
      m.opacity = frozen ? 0.25 : 0.32 * Math.sin(Math.PI * t)
    })
    if (!frozen) state.invalidate()
  })
  return (
    <group ref={group} visible={false}>
      {wisps.map((_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[1, 10, 8]} />
          <meshStandardMaterial color="#dbe7ee" transparent opacity={0.3} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------- stirring

/**
 * A spoon that circles in the cup while a stir event runs (P8-256). Reduced motion keeps
 * it standing still in the liquid for the length of the event.
 */
export function Stir3D({
  event,
  radius,
  floor,
  level,
  still,
  at,
}: {
  event: ReactionEvent & { seq: number }
  at?: number
  /** Liquid radius, mm. */
  radius: number
  floor: number
  level: number
  still: boolean
}) {
  const group = useRef<Group>(null)
  const clock = useEventClock(event.seq, still, at)
  const height = level + 38 - floor
  useFrame((state) => {
    const g = group.current
    if (!g) return
    const ms = clock()
    const p = eventPhase(event, ms)
    const frozen = still && at === undefined
    const live = frozen || (p.started && !p.done)
    g.visible = live
    if (!live) return
    const a = frozen ? 0 : (ms / 1000) * Math.PI * 2 * 1.4
    g.position.set(Math.cos(a) * radius * 0.45 * MM, 0, Math.sin(a) * radius * 0.45 * MM)
    if (!frozen) state.invalidate()
  })
  return (
    <group ref={group} visible={false}>
      <mesh position={[0, (floor + 2 + height / 2) * MM, 0]} rotation={[0, 0, -0.12]}>
        <cylinderGeometry args={[1.3 * MM, 1.3 * MM, height * MM, 8]} />
        <meshStandardMaterial color="#c4c9d0" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, (floor + 3) * MM, 0]} scale={[1, 0.35, 0.8]}>
        <sphereGeometry args={[5 * MM, 12, 8]} />
        <meshStandardMaterial color="#c4c9d0" metalness={0.5} roughness={0.35} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------- precipitate

/** Specks that drift down after the reaction and gather in a layer on the bottom. */
export function Precipitate({
  event,
  color,
  radius,
  floor,
  level,
  still,
  at,
}: {
  event: ReactionEvent & { seq: number }
  at?: number
  color: Color
  radius: number
  floor: number
  level: number
  still: boolean
}) {
  const N = 40
  const ref = useRef<InstancedMesh>(null)
  const layer = useRef<Mesh>(null)
  const clock = useEventClock(event.seq, still, at)
  const material = useMemo(() => new MeshStandardMaterial({ color, roughness: 0.9 }), [color])
  useEffect(() => () => material.dispose(), [material])
  const seeds = useMemo(() => {
    const r = rng(event.seq * 31 + 7)
    return Array.from({ length: N }, () => ({
      a: r() * Math.PI * 2,
      d: Math.sqrt(r()) * 0.85,
      delay: r() * 0.5,
      size: 0.5 + r() * 0.7,
    }))
  }, [event.seq])
  useFrame((state) => {
    const mesh = ref.current
    if (!mesh) return
    const p = eventPhase(event, clock())
    // Specks form during the reaction and fall while it settles.
    const fall = still && at === undefined ? 1 : p.settle
    for (let i = 0; i < N; i++) {
      const sd = seeds[i]
      const f = Math.max(0, Math.min(1, (fall - sd.delay * 0.5) / 0.6))
      const y = level - (level - floor - 0.8) * f
      v.set(Math.cos(sd.a) * radius * sd.d * MM, y * MM, Math.sin(sd.a) * radius * sd.d * MM)
      s3.setScalar(p.started ? sd.size * MM : 0)
      m4.compose(v, qi, s3)
      mesh.setMatrixAt(i, m4)
    }
    mesh.instanceMatrix.needsUpdate = true
    if (layer.current) layer.current.scale.y = Math.max(0.001, fall)
    if (!p.done && !still) state.invalidate()
  })
  return (
    <>
      <instancedMesh
        ref={ref}
        args={[bubbleGeometry, material, N]}
        renderOrder={2}
        frustumCulled={false}
      />
      <mesh ref={layer} position={[0, (floor + 1.5) * MM, 0]} material={material}>
        <cylinderGeometry args={[radius * 0.92 * MM, radius * 0.95 * MM, 3 * MM, 32]} />
      </mesh>
    </>
  )
}

// ---------------------------------------------------------------- balloon

const latex = new MeshStandardMaterial({ color: '#e94b3c', roughness: 0.35, metalness: 0 })

/**
 * The balloon on a bottle's mouth, stretching from flat to full over the reaction's
 * timing (BENCH-ART §7). `inflated` is the engine's final word; the event only times it.
 */
export function Balloon3D({
  inflated,
  event,
  topY,
  segments,
  still,
  fill: fixedFill,
}: {
  /** Show the balloon at this fill (gallery), ignoring the event. */
  fill?: number
  inflated: boolean
  event?: (ReactionEvent & { seq: number }) | null
  /** The bottle's rim height, mm. */
  topY: number
  segments: number
  still: boolean
}) {
  const ref = useRef<Mesh>(null)
  const clock = useEventClock(event?.seq, still)
  const shown = useRef(-1)
  const built = useRef<BufferGeometry | null>(null)
  useFrame((state) => {
    const mesh = ref.current
    if (!mesh) return
    let fill = fixedFill ?? (inflated ? 1 : 0)
    if (fixedFill === undefined && inflated && event?.effects.includes('inflate') && !still) {
      const p = eventPhase(event, clock())
      const k = p.main
      fill = 1 - (1 - k) ** 3 // eases out like a balloon slowing as it stretches
      if (!p.done) state.invalidate()
    }
    const q = Math.round(fill * 60) / 60
    if (q !== shown.current) {
      shown.current = q
      mesh.geometry.dispose()
      mesh.geometry = built.current = balloonGeometry(q, segments)
    }
  })
  const initial = useMemo(
    () => balloonGeometry(fixedFill ?? (inflated ? 1 : 0), segments),
    [segments], // eslint-disable-line react-hooks/exhaustive-deps
  )
  // A new segment count brings a new starting geometry: rebuild the current fill from it.
  // The last geometry is freed when the balloon goes (B-140).
  useEffect(() => {
    shown.current = -1
    return () => {
      initial.dispose()
      built.current?.dispose()
      built.current = null
    }
  }, [initial])
  return <mesh ref={ref} geometry={initial} material={latex} position={[0, (topY - 2) * MM, 0]} />
}
