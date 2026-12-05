/**
 * Interactive 2D bench (P8-14): a side view drawn in SVG, for devices without WebGL 2,
 * the compatibility preset, or anyone who prefers it. Same props and the same pours as
 * the 3D bench (`onPour` only), and no three.js import, so it never loads the 3D chunk.
 *
 * - Drag a bottle: it tilts as it moves, a cup under its mouth lights up as the target,
 *   and letting go over that cup pours (with a stream).
 * - Tap a bottle to choose it, then tap a cup (tap-to-pour).
 * - Keyboard and screen readers use the shared BenchControls below the drawing.
 * Spec: docs/plans/bench-modes-graphics-ar.md
 */
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { clamp, isTap } from '@/lib/gestures'
import { usePrefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { cssRgb } from '@/features/bench/liquids'
import { BenchControls } from './BenchControls'
import { useBenchPour, type BenchPour, type BenchProps } from './bench-shared'

export const VIEW_W = 360
export const VIEW_H = 220
const TABLE_Y = 196
const CUP_W = 38
const CUP_H = 48
const BOTTLE_W = 26
const BOTTLE_H = 56
const SHELF_Y = 18
/** How far (viewBox units) beside a cup the bottle's mouth may be and still pour into it. */
const DROP_SLOP = 16
/** Tilt of a bottle that is pouring, and the most a moving bottle leans. */
export const POUR_TILT = 105
const MAX_LEAN = 20

type Interaction = 'direct' | 'buttons' | 'view'

interface Drag {
  id: string
  pointerId: number
  startX: number
  startY: number
  /** Where the pointer went down on screen, for the tap-versus-drag slop (px). */
  clientX: number
  clientY: number
  /** Pointer offset from the bottle's centre when it was picked up. */
  grabX: number
  grabY: number
  x: number
  y: number
  moved: boolean
}

/** Where things sit in the drawing, from the number of cups and sources. */
export function layout(cupCount: number, sourceCount: number, balloon: boolean) {
  const targets = cupCount + (balloon ? 1 : 0)
  const span = VIEW_W - 120
  const cupX = (i: number) => (targets <= 1 ? VIEW_W / 2 + 40 : 80 + (i * span) / (targets - 1))
  const bottleX = (i: number) => 30 + i * (BOTTLE_W + 14)
  return {
    cups: Array.from({ length: cupCount }, (_, i) => cupX(i)),
    balloonX: balloon ? cupX(cupCount) : null,
    bottles: Array.from({ length: sourceCount }, (_, i) => bottleX(i)),
  }
}

/** Mouth of a bottle centred at (x, y) and tilted `deg` clockwise. */
export function mouthOf(x: number, y: number, deg: number) {
  const r = (deg * Math.PI) / 180
  const d = BOTTLE_H / 2
  return { x: x + Math.sin(r) * d, y: y - Math.cos(r) * d }
}

/**
 * The target under a bottle's mouth: a cup id, `null` for the balloon bottle, or
 * `undefined` for none. The mouth must be beside the opening and above the rim.
 */
export function targetAt(
  mouth: { x: number; y: number },
  cups: readonly { id: string; x: number }[],
  balloonX: number | null,
): string | null | undefined {
  const rim = TABLE_Y - CUP_H
  if (mouth.y > rim + 6) return undefined
  for (const c of cups) if (Math.abs(mouth.x - c.x) <= CUP_W / 2 + DROP_SLOP) return c.id
  if (balloonX !== null && Math.abs(mouth.x - balloonX) <= CUP_W / 2 + DROP_SLOP) return null
  return undefined
}

export function Bench2D({
  vessels,
  sources,
  onPour,
  stepId,
  pour: shared,
  interaction = 'direct',
  showControls = true,
}: BenchProps & {
  /** Pour state from a parent that switches between 2D and 3D (keeps the chosen source). */
  pour?: BenchPour
  interaction?: Interaction
  showControls?: boolean
}) {
  const { t } = useTranslation()
  const own = useBenchPour({ vessels, sources, onPour, stepId, t })
  // Vessels as the drawing's cups and balloon bottle (the drawing is rebuilt in P8-37).
  const cups = vessels
    .filter((v) => !v.balloon)
    .map((v) => ({
      id: v.id,
      label: v.label,
      color: v.liquid ? cssRgb(v.liquid.rgb) : 'rgb(226,232,240)',
      colorName: v.state,
    }))
  const balloonVessel = vessels.find((v) => v.balloon)
  const balloon = balloonVessel ? { inflated: !!balloonVessel.balloon?.inflated } : undefined

  const bench = shared ?? own
  const reduced = usePrefersReducedMotion()
  const svgRef = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const direct = interaction === 'direct' && bench.canPour
  const pointerOn = interaction !== 'view'

  const pos = layout(cups.length, sources.length, !!balloon)
  const cupSpots = cups.map((c, i) => ({ id: c.id, x: pos.cups[i] }))
  const homeY = SHELF_Y + BOTTLE_H / 2

  // Where the dragged bottle is, how much it leans and what it would pour into.
  let dragTarget: string | null | undefined
  let tilt = 0
  if (drag?.moved) {
    const lean = clamp((drag.x - drag.startX) * 0.2, -MAX_LEAN, MAX_LEAN)
    dragTarget = targetAt(mouthOf(drag.x, drag.y, POUR_TILT), cupSpots, pos.balloonX)
    tilt = dragTarget !== undefined ? POUR_TILT : lean
  }

  /**
   * Pointer position in viewBox units. The drawing keeps its aspect ratio inside the box
   * (letterboxed), so the screen-to-drawing matrix is used, not the box size (B-107).
   */
  function toView(e: { clientX: number; clientY: number }) {
    const ctm = svgRef.current?.getScreenCTM?.()
    if (ctm) {
      const inv = ctm.inverse()
      return {
        x: inv.a * e.clientX + inv.c * e.clientY + inv.e,
        y: inv.b * e.clientX + inv.d * e.clientY + inv.f,
      }
    }
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || !rect.width || !rect.height) return { x: e.clientX, y: e.clientY }
    const k = Math.min(rect.width / VIEW_W, rect.height / VIEW_H)
    return {
      x: (e.clientX - rect.left - (rect.width - VIEW_W * k) / 2) / k,
      y: (e.clientY - rect.top - (rect.height - VIEW_H * k) / 2) / k,
    }
  }

  function onBottleDown(e: ReactPointerEvent<SVGGElement>, id: string, x: number) {
    if (!pointerOn || !bench.canPour) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const p = toView(e)
    setDrag({
      id,
      pointerId: e.pointerId,
      startX: p.x,
      startY: p.y,
      clientX: e.clientX,
      clientY: e.clientY,
      grabX: p.x - x,
      grabY: p.y - homeY,
      x,
      y: homeY,
      moved: false,
    })
  }

  function onBottleMove(e: ReactPointerEvent<SVGGElement>) {
    if (!drag || e.pointerId !== drag.pointerId) return
    const p = toView(e)
    const moved = drag.moved || !isTap(e.clientX - drag.clientX, e.clientY - drag.clientY)
    // Buttons only: a bottle can be chosen by tapping but not dragged.
    if (!direct) return
    setDrag({
      ...drag,
      moved,
      x: clamp(p.x - drag.grabX, BOTTLE_W / 2, VIEW_W - BOTTLE_W / 2),
      y: clamp(p.y - drag.grabY, BOTTLE_H / 2, TABLE_Y - BOTTLE_H / 2),
    })
  }

  function onBottleUp(e: ReactPointerEvent<SVGGElement>) {
    if (!drag || e.pointerId !== drag.pointerId) return
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    if (!drag.moved) bench.setSource(drag.id)
    else if (dragTarget !== undefined) bench.pour(dragTarget, drag.id, 'drag')
    setDrag(null)
  }

  // Tapping a cup pours only in Direct mode, as in 3D: Buttons only means the buttons
  // below are the way to pour (B-118).
  function onTargetTap(cupId: string | null) {
    if (direct && !drag) bench.pour(cupId, undefined, 'tap')
  }

  const fade = reduced ? undefined : 'fill 700ms ease, transform 700ms ease'

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-2xl bg-gradient-to-b from-sky-100 to-slate-200 text-slate-700 dark:from-slate-800 dark:to-slate-900 dark:text-slate-200">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          role="img"
          aria-label={t('player.bench2dLabel')}
          className="block h-64 w-full select-none"
          data-testid="bench-2d"
        >
          {/* Shelf and table */}
          <line
            x1="10"
            x2={VIEW_W - 10}
            y1={SHELF_Y + BOTTLE_H + 2}
            y2={SHELF_Y + BOTTLE_H + 2}
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.35"
          />
          <rect
            x="0"
            y={TABLE_Y}
            width={VIEW_W}
            height={VIEW_H - TABLE_Y}
            fill="var(--color-sun-200, #fde68a)"
            opacity="0.55"
          />
          <line
            x1="0"
            x2={VIEW_W}
            y1={TABLE_Y}
            y2={TABLE_Y}
            stroke="currentColor"
            strokeWidth="3"
          />

          {/* Cups (pour targets) */}
          {cups.map((c, i) => {
            const x = pos.cups[i]
            const hot = drag?.moved && dragTarget === c.id
            const last = bench.lastCup === c.id
            const top = TABLE_Y - CUP_H
            const glass = `M ${x - CUP_W / 2} ${top} L ${x - CUP_W / 2 + 5} ${TABLE_Y} L ${x + CUP_W / 2 - 5} ${TABLE_Y} L ${x + CUP_W / 2} ${top}`
            return (
              <g
                key={c.id}
                data-testid={`cup-${c.id}`}
                data-target={hot ? 'true' : undefined}
                onClick={() => onTargetTap(c.id)}
                className={cn(pointerOn && bench.canPour && 'cursor-pointer')}
              >
                <rect
                  x={x - CUP_W / 2 - 6}
                  y={top - 30}
                  width={CUP_W + 12}
                  height={CUP_H + 30}
                  fill="transparent"
                />
                {c.colorName && (
                  <path
                    d={`M ${x - CUP_W / 2 + 3} ${top + 14} L ${x - CUP_W / 2 + 6} ${TABLE_Y - 2} L ${x + CUP_W / 2 - 6} ${TABLE_Y - 2} L ${x + CUP_W / 2 - 3} ${top + 14} Z`}
                    style={{ fill: c.color, transition: fade }}
                    opacity="0.9"
                  />
                )}
                <path
                  d={glass}
                  fill="var(--surface, #fff)"
                  fillOpacity="0.25"
                  stroke={hot ? 'var(--color-sun-500, #f59e0b)' : 'currentColor'}
                  strokeWidth={hot ? 5 : last ? 3.5 : 2.5}
                  strokeLinejoin="round"
                />
                {/* Label above the cup */}
                <rect
                  x={x - 16}
                  y={top - 24}
                  width="32"
                  height="16"
                  rx="5"
                  fill={hot || last ? 'var(--color-sun-300, #fcd34d)' : 'var(--surface, #fff)'}
                  stroke="currentColor"
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={top - 12}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="800"
                  fill="currentColor"
                >
                  {c.label.length <= 3 ? c.label : c.label.slice(0, 3)}
                </text>
              </g>
            )
          })}

          {/* Balloon bottle (pour target for the balloon lesson) */}
          {balloon && pos.balloonX !== null && (
            <g
              data-testid="balloon-bottle"
              data-target={drag?.moved && dragTarget === null ? 'true' : undefined}
              onClick={() => onTargetTap(null)}
              className={cn(pointerOn && bench.canPour && 'cursor-pointer')}
            >
              <rect
                x={pos.balloonX - 30}
                y={TABLE_Y - 130}
                width="60"
                height="130"
                fill="transparent"
              />
              <path
                d={`M ${pos.balloonX - 16} ${TABLE_Y} L ${pos.balloonX - 16} ${TABLE_Y - 40} Q ${pos.balloonX - 16} ${TABLE_Y - 52} ${pos.balloonX - 7} ${TABLE_Y - 58} L ${pos.balloonX - 7} ${TABLE_Y - 68} L ${pos.balloonX + 7} ${TABLE_Y - 68} L ${pos.balloonX + 7} ${TABLE_Y - 58} Q ${pos.balloonX + 16} ${TABLE_Y - 52} ${pos.balloonX + 16} ${TABLE_Y - 40} L ${pos.balloonX + 16} ${TABLE_Y} Z`}
                fill="var(--color-brand-300, #7dd3fc)"
                fillOpacity="0.35"
                stroke={
                  drag?.moved && dragTarget === null
                    ? 'var(--color-sun-500, #f59e0b)'
                    : 'currentColor'
                }
                strokeWidth={drag?.moved && dragTarget === null ? 5 : 2.5}
                strokeLinejoin="round"
              />
              <g
                data-testid="balloon"
                data-inflated={balloon.inflated ? 'true' : 'false'}
                style={{
                  transform: `translate(${pos.balloonX}px, ${TABLE_Y - 68}px) scale(${balloon.inflated ? 1 : 0.35})`,
                  transformBox: 'view-box',
                  transformOrigin: '0 0',
                  transition: fade,
                }}
              >
                <ellipse
                  cx="0"
                  cy="-30"
                  rx="24"
                  ry="30"
                  fill="#ef4444"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              </g>
            </g>
          )}

          {/* Pour stream while a bottle is tilted over a target */}
          {drag?.moved &&
            dragTarget !== undefined &&
            (() => {
              const m = mouthOf(drag.x, drag.y, POUR_TILT)
              const tx =
                dragTarget === null
                  ? (pos.balloonX ?? m.x)
                  : (cupSpots.find((c) => c.id === dragTarget)?.x ?? m.x)
              return (
                <path
                  data-testid="pour-stream"
                  d={`M ${m.x} ${m.y} Q ${m.x + 4} ${m.y + 20} ${tx} ${TABLE_Y - CUP_H + 16}`}
                  fill="none"
                  stroke="var(--color-brand-400, #38bdf8)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  opacity="0.8"
                />
              )
            })()}

          {/* Source bottles: drag to pour, tap to choose */}
          {sources.map((s, i) => {
            const homeX = pos.bottles[i]
            const dragging = drag?.id === s.id && drag.moved
            const x = dragging ? drag.x : homeX
            const y = dragging ? drag.y : homeY
            const rot = dragging ? tilt : 0
            const chosen = bench.source === s.id
            return (
              <g
                key={s.id}
                data-testid={`bottle-${s.id}`}
                data-chosen={chosen ? 'true' : undefined}
                onPointerDown={(e) => onBottleDown(e, s.id, homeX)}
                onPointerMove={onBottleMove}
                onPointerUp={onBottleUp}
                onPointerCancel={() => setDrag(null)}
                style={{
                  transform: `translate(${x}px, ${y}px) rotate(${rot}deg)`,
                  transformBox: 'view-box',
                  transformOrigin: '0 0',
                  transition: dragging || reduced ? undefined : 'transform 250ms ease',
                  touchAction: 'none',
                }}
                className={cn(
                  pointerOn && bench.canPour && (direct ? 'cursor-grab' : 'cursor-pointer'),
                  dragging && 'cursor-grabbing',
                )}
              >
                <rect
                  x={-BOTTLE_W / 2 - 6}
                  y={-BOTTLE_H / 2 - 6}
                  width={BOTTLE_W + 12}
                  height={BOTTLE_H + 12}
                  fill="transparent"
                />
                <path
                  d={`M ${-BOTTLE_W / 2} ${BOTTLE_H / 2} L ${-BOTTLE_W / 2} ${-BOTTLE_H / 2 + 22} Q ${-BOTTLE_W / 2} ${-BOTTLE_H / 2 + 12} -5 ${-BOTTLE_H / 2 + 8} L -5 ${-BOTTLE_H / 2} L 5 ${-BOTTLE_H / 2} L 5 ${-BOTTLE_H / 2 + 8} Q ${BOTTLE_W / 2} ${-BOTTLE_H / 2 + 12} ${BOTTLE_W / 2} ${-BOTTLE_H / 2 + 22} L ${BOTTLE_W / 2} ${BOTTLE_H / 2} Z`}
                  fill={chosen ? 'var(--color-sun-200, #fef08a)' : 'var(--surface, #fff)'}
                  stroke={chosen ? 'var(--color-brand-700, #b53418)' : 'currentColor'}
                  strokeWidth={chosen ? 3.5 : 2.5}
                  strokeLinejoin="round"
                />
                <text y="10" textAnchor="middle" fontSize="14" aria-hidden>
                  {s.icon ?? '🧴'}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
      {showControls && (
        <BenchControls
          vessels={vessels}
          sources={sources}
          pour={bench}
          showPour={interaction !== 'view'}
        />
      )}
    </div>
  )
}
