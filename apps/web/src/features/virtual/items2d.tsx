/**
 * Catalog items in the 2D bench (P8-37, P8-38): each one is drawn from the same layers
 * as the documentation's example drawings (`features/bench/draw2d.ts`) and animated
 * from the engine's events: the level rises with a pour, the colour fades, bubbles rise
 * and fizz, precipitate settles and the balloon stretches, each on the event's timing.
 * Vector only; respects reduced motion. No three.js.
 */
import type { StreamLook } from './bench-shared'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { drawItem, type Drawing, type Layer } from '@/features/bench/draw2d'
import type { LiquidState } from '@/features/bench/liquids'
import { cssRgb, shade } from '@/features/bench/liquids'
import { levelForVolume, outerRadiusAt, rimY } from '@/features/bench/profile'
import type { ReactionTiming } from '@/content/types'

/** Eases a number to its target over `ms` (instantly when `still`). */
export function useEased(target: number, ms: number, still: boolean, delayMs = 0): number {
  const [value, setValue] = useState(target)
  const from = useRef(target)
  const shown = useRef(target)
  useEffect(() => {
    if (still || ms <= 0) {
      shown.current = target
      setValue(target)
      return
    }
    from.current = shown.current
    const start = performance.now() + delayMs
    let raf = 0
    const tick = () => {
      const t = Math.max(0, Math.min(1, (performance.now() - start) / ms))
      const k = t * t * (3 - 2 * t)
      shown.current = from.current + (target - from.current) * k
      setValue(shown.current)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms, still, delayMs])
  return value
}

/** Whether an event's effects are running, from its timing (for bubbles and fizz). */
export function useRunning(
  seq: number | undefined,
  timing: ReactionTiming | undefined,
  still: boolean,
) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (seq === undefined || !timing || still) {
      setOn(false)
      return
    }
    const a = window.setTimeout(() => setOn(true), timing.delayMs)
    const b = window.setTimeout(
      () => setOn(false),
      timing.delayMs + timing.durationMs + timing.settleMs,
    )
    return () => {
      window.clearTimeout(a)
      window.clearTimeout(b)
    }
  }, [seq, timing, still])
  return on
}

/** Renders a drawing's layers (gradients and radial fades scoped to it). */
export function DrawingLayers({ d, only }: { d: Drawing; only?: (l: Layer) => boolean }) {
  const layers = only ? d.layers.filter(only) : d.layers
  return (
    <>
      <defs>
        {d.gradients.map((g) => (
          <linearGradient key={g.id} id={g.id} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2}>
            {g.stops.map((s, i) => (
              <stop
                key={i}
                offset={s.offset}
                stopColor={s.color}
                stopOpacity={s.opacity}
                // Liquid colours fade with the reaction (BENCH-ART §9).
                style={{
                  transition:
                    'stop-color var(--bench-fade, 0ms) ease var(--bench-fade-delay, 0ms), stop-opacity var(--bench-fade, 0ms) ease var(--bench-fade-delay, 0ms)',
                }}
              />
            ))}
          </linearGradient>
        ))}
        {d.radials.map((r) => (
          <radialGradient key={r.id} id={r.id}>
            {r.stops.map((s, i) => (
              <stop key={i} offset={s.offset} stopColor={r.color} stopOpacity={s.opacity} />
            ))}
          </radialGradient>
        ))}
      </defs>
      {layers.map((l, i) => {
        const common = {
          fill: l.fill ?? 'none',
          fillOpacity: l.fillOpacity,
          stroke: l.stroke,
          strokeWidth: l.strokeWidth,
          strokeLinecap: l.stroke ? ('round' as const) : undefined,
          strokeLinejoin: l.stroke ? ('round' as const) : undefined,
          opacity: l.opacity,
          'data-role': l.role,
        }
        return l.ellipse ? (
          <ellipse
            key={i}
            cx={l.ellipse.cx}
            cy={l.ellipse.cy}
            rx={l.ellipse.rx}
            ry={l.ellipse.ry}
            {...common}
          />
        ) : (
          <path key={i} d={l.d} {...common} />
        )
      })}
    </>
  )
}

/** Seeded positions so the same pour always looks the same. */
function seeded(seed: number, n: number) {
  let s = (seed * 2654435761) >>> 0 || 1
  const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
  return Array.from({ length: n }, () => ({
    x: r() * 2 - 1,
    d: 0.6 + r() * 1.2,
    dur: 0.9 + r() * 0.9,
    size: 0.7 + r(),
  }))
}

/**
 * One item at its place: the drawing, plus bubbles, fizz and precipitate while the
 * engine says they happen. `scale` is px per mm.
 */
export function Item2D({
  item,
  scale,
  liquid,
  volumeMl,
  fill,
  highlight,
  effects,
  timing,
  seq,
  precipitate,
  still,
  frozen,
  detail,
  lean,
}: {
  /** The item leans this many degrees (+: its +x side down): a level liquid (B-173). */
  lean?: number
  /** Model detail (P8-57); Low-poly is the drawing as it always was. */
  detail?: 'low' | 'mid' | 'high'
  /** Show bubbles and fizz as a still frame (the gallery's screenshots). */
  frozen?: boolean
  item: ItemId
  scale: number
  liquid: LiquidState | null
  volumeMl: number
  fill?: number
  highlight?: 'target' | 'chosen' | null
  effects?: readonly string[]
  timing?: ReactionTiming
  seq?: number
  precipitate?: LiquidState | null
  still: boolean
}) {
  const id = useId().replace(/:/g, '')
  const spec = CATALOG[item]
  const running = useRunning(seq, timing, still) || !!frozen
  // Half degrees: a fall redraws the liquid a few dozen times, not every frame.
  const leanQ = lean === undefined ? undefined : Math.round(lean * 2) / 2
  const d = useMemo(
    () =>
      drawItem(spec, {
        scale,
        id: `b${id}`,
        liquid: liquid ? { state: liquid, volumeMl } : null,
        fill,
        highlight,
        stroke: 1.6,
        detail,
        lean: leanQ,
        precipitate:
          precipitate && effects?.includes('precipitate')
            ? { rgb: precipitate.rgb, amount: running && !frozen ? 0.08 : 0.2 }
            : null,
      }),
    [
      spec,
      scale,
      id,
      liquid,
      volumeMl,
      fill,
      highlight,
      precipitate,
      effects,
      running,
      frozen,
      detail,
      leanQ,
    ],
  )
  const level = levelForVolume(spec, volumeMl)
  const r = Math.max(0, outerRadiusAt(spec, level) - spec.wall - 1.5) * scale
  const dots = useMemo(() => seeded(seq ?? 1, 10), [seq])
  const fizzy = !!(effects?.includes('bubbles') || effects?.includes('fizz'))
  // Reduced motion: no rising bubbles, a still picture of a few instead (B-127).
  const frozenFizz = still && seq !== undefined && fizzy && !!liquid
  const showBubbles = (running && liquid && fizzy) || frozenFizz
  // Evaporating (the sun on the dish): three faint wisps rise from the rim. Reduced motion
  // keeps a still picture of them while the event lasts (P7-29).
  const evaporating = !!effects?.includes('evaporate')
  const showVapor = evaporating && (running || (still && seq !== undefined))
  const vaporStill = showVapor && (still || !!frozen)
  // Stirring (a `stir` source): a spoon sweeps across the cup while the event lasts;
  // reduced motion keeps it as a still spoon, standing in the liquid (P8-256).
  const stirring = !!effects?.includes('stir')
  const showStir = stirring && (running || (still && seq !== undefined))
  const stirStill = showStir && (still || !!frozen)
  return (
    <g
      data-item={item}
      style={{
        ['--bench-fade' as string]: still ? '0ms' : `${timing?.durationMs ?? 600}ms`,
        // The colour starts changing after the reaction's delay, as in 3D (B-125).
        ['--bench-fade-delay' as string]: still ? '0ms' : `${timing?.delayMs ?? 0}ms`,
      }}
    >
      <DrawingLayers d={d} />
      {showStir && (
        <g
          aria-hidden
          data-testid={stirStill ? 'stir-still' : 'stir'}
          style={
            stirStill
              ? undefined
              : {
                  animation: 'bench-stir 0.6s ease-in-out 4',
                  ['--sweep' as string]: `${r * 0.45}px`,
                }
          }
        >
          <line
            x1={r * 0.1}
            y1={-(spec.base + 3) * scale}
            x2={r * 0.55}
            y2={-rimY(spec) * scale - scale * 10}
            stroke="#9aa0a8"
            strokeWidth={Math.max(1.5, scale * 1.2)}
            strokeLinecap="round"
          />
          <ellipse
            cx={r * 0.08}
            cy={-(spec.base + 3) * scale}
            rx={Math.max(2, scale * 2.2)}
            ry={Math.max(1.2, scale * 1.2)}
            fill="#c4c9d0"
            stroke="#8a8f98"
            strokeWidth={0.6}
          />
        </g>
      )}
      {showVapor && (
        <g
          aria-hidden
          className={vaporStill ? undefined : 'bench-vapor'}
          data-testid={vaporStill ? 'vapor-still' : 'vapor'}
          fill="none"
          stroke="#8aa4b5"
          strokeOpacity={0.6}
          strokeWidth={Math.max(1, scale * 0.6)}
          strokeLinecap="round"
        >
          {[-0.5, 0, 0.5].map((k, i) => {
            const x = k * r
            const y = -rimY(spec) * scale - 2
            const h = scale * 9
            return (
              <path
                key={i}
                d={`M ${x} ${y} q ${scale * 1.6} ${-h * 0.3} 0 ${-h * 0.5} t 0 ${-h * 0.5}`}
                style={
                  vaporStill
                    ? undefined
                    : {
                        animation: `bench-vapor 2.4s ${i * 0.5}s ease-out infinite`,
                        ['--rise' as string]: `${-scale * 6}px`,
                      }
                }
              />
            )
          })}
        </g>
      )}
      {showBubbles && (
        <g
          aria-hidden
          className={frozenFizz ? undefined : 'bench-bubbles'}
          data-testid={frozenFizz ? 'bubbles-still' : undefined}
        >
          {dots.map((b, i) => (
            <circle
              key={i}
              cx={b.x * r}
              cy={-(spec.base + 1) * scale}
              r={Math.max(0.6, b.size * scale * 1.1)}
              fill="#ffffff"
              fillOpacity={0.8}
              stroke={liquid ? cssRgb(shade(liquid.rgb, 0.4)) : '#88aaaa'}
              strokeOpacity={0.55}
              strokeWidth={0.4}
              transform={
                frozen || frozenFizz
                  ? `translate(0 ${-((i + 1) / 11) * (level - spec.base - 2) * scale})`
                  : undefined
              }
              style={
                frozen
                  ? undefined
                  : {
                      animation: `bench-rise ${b.dur}s ${b.d * 0.4}s ease-in infinite`,
                      ['--rise' as string]: `${-(level - spec.base - 2) * scale}px`,
                    }
              }
            />
          ))}
          {effects?.includes('fizz') &&
            dots.slice(0, 6).map((b, i) => (
              <circle
                key={`f${i}`}
                cx={b.x * r * 0.9}
                cy={-level * scale}
                r={Math.max(0.5, b.size * scale * 0.8)}
                fill="#ffffff"
                stroke={liquid ? cssRgb(shade(liquid.rgb, 0.4)) : '#88aaaa'}
                strokeOpacity={0.5}
                strokeWidth={0.35}
                style={
                  frozen
                    ? undefined
                    : {
                        animation: `bench-pop ${0.5 + b.dur * 0.3}s ${b.d * 0.3}s ease-out infinite`,
                      }
                }
              />
            ))}
        </g>
      )}
    </g>
  )
}

/** The rim (top centre) of an item in its local px coordinates. */
export const rimOf = (item: ItemId, scale: number) => -rimY(CATALOG[item]) * scale

/** A stream from a spout down into a mouth, narrowing as it falls (px). */
export function Stream2D({
  from,
  to,
  liquid,
  width = 3,
  look = 'stream',
}: {
  from: { x: number; y: number }
  to: { x: number; y: number }
  liquid: LiquidState | null
  width?: number
  /** A stream, powder from a spoon (grains), or drops from a dropper. */
  look?: StreamLook
}) {
  const w0 = width
  const w1 = width * 0.45
  const mx = (from.x + to.x) / 2
  const fill = liquid ? cssRgb(liquid.rgb) : '#cfe8ff'
  if (look !== 'stream') {
    // Grains or drops along the same arc, spaced out like falling powder or drips.
    const n = look === 'drops' ? 4 : 9
    const r = look === 'drops' ? Math.max(1.6, width * 0.55) : Math.max(0.9, width * 0.3)
    const dots = Array.from({ length: n }, (_, i) => {
      const t = (i + 0.5) / n
      // Quadratic Bezier with the control point level with the spout, as the stream.
      const x = (1 - t) * (1 - t) * from.x + 2 * (1 - t) * t * mx + t * t * to.x
      const y = (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * from.y + t * t * to.y
      return <circle key={i} cx={x} cy={y} r={r} />
    })
    return (
      <g
        data-testid="pour-stream"
        data-look={look}
        fill={fill}
        fillOpacity={look === 'drops' ? Math.max(0.75, liquid?.opacity ?? 0.75) : 0.95}
        stroke={look === 'powder' ? 'rgba(0,0,0,0.25)' : undefined}
        strokeWidth={look === 'powder' ? 0.3 : undefined}
      >
        {dots}
      </g>
    )
  }
  // A gentle arc: leaves the spout sideways, falls straight into the mouth.
  const d = `M ${from.x - w0 / 2} ${from.y} Q ${mx} ${from.y} ${to.x - w1 / 2} ${to.y} L ${to.x + w1 / 2} ${to.y} Q ${mx + w0} ${from.y + w0} ${from.x + w0 / 2} ${from.y} Z`
  return (
    <path
      data-testid="pour-stream"
      data-look={look}
      d={d}
      fill={fill}
      fillOpacity={Math.max(0.6, liquid?.opacity ?? 0.6)}
    />
  )
}
