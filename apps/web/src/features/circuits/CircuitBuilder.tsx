import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { goalMet, solve, type CircuitGoal, type Part, type PartKind } from './mna'

/**
 * Offline circuit builder (docs/modules/simple-circuits.md §6, step 7): tap a part, then
 * tap a gap between two dots to place it. The DC solver lights the bulbs (brightness ∝
 * power) and LEDs (one way round, about 2 V) and explains open and short circuits. Every gap is a keyboard button.
 */
const COLS = 4
const ROWS = 3
const NODES = COLS * ROWS
const GAP = 100
const PAD = 30
const TOOLS: (PartKind | 'remove')[] = [
  'wire',
  'cell',
  'bulb',
  'led',
  'switch',
  'coin',
  'plastic',
  'remove',
]

interface Edge {
  key: string
  a: number
  b: number
}
const EDGES: Edge[] = []
for (let r = 0; r < ROWS; r++)
  for (let c = 0; c < COLS; c++) {
    const n = r * COLS + c
    if (c < COLS - 1) EDGES.push({ key: `${n}-${n + 1}`, a: n, b: n + 1 })
    if (r < ROWS - 1) EDGES.push({ key: `${n}-${n + COLS}`, a: n, b: n + COLS })
  }
const pos = (n: number) => ({ x: PAD + (n % COLS) * GAP, y: PAD + Math.floor(n / COLS) * GAP })

/** Circuits survive moving between steps of the same session. */
const saved = new Map<string, Record<string, Part>>()

export function CircuitBuilder({
  storeKey,
  goal,
  onGoal,
}: {
  storeKey: string
  goal?: CircuitGoal
  onGoal?: () => void
}) {
  const { t } = useTranslation()
  const [tool, setTool] = useState<PartKind | 'remove'>('wire')
  const [parts, setParts] = useState<Record<string, Part>>(() => saved.get(storeKey) ?? {})
  const list = useMemo(() => Object.values(parts), [parts])
  const sol = useMemo(() => solve(NODES, list), [list])
  const met = goal ? goalMet(goal, NODES, list) : false
  const told = useRef(false)

  useEffect(() => {
    saved.set(storeKey, parts)
  }, [storeKey, parts])
  useEffect(() => {
    if (met && !told.current) {
      told.current = true
      onGoal?.()
    }
  }, [met, onGoal])

  function tap(e: Edge) {
    setParts((cur) => {
      const next = { ...cur }
      const here = cur[e.key]
      if (tool === 'remove') delete next[e.key]
      else if (here?.kind === 'switch' && tool === 'switch')
        next[e.key] = { ...here, closed: !here.closed } // tap a switch again to flip it
      else if (here?.kind === tool && (tool === 'cell' || tool === 'led'))
        next[e.key] = { ...here, a: here.b, b: here.a } // tap a cell or LED again to turn it around
      else if (here?.kind === tool) delete next[e.key]
      else
        next[e.key] = {
          id: e.key,
          kind: tool,
          a: e.a,
          b: e.b,
          closed: tool === 'switch' ? false : undefined,
        }
      return next
    })
  }

  const bulbOf = new Map(sol.bulbs.map((b) => [b.id, b]))
  const ledOf = new Map(sol.leds.map((l) => [l.id, l]))
  const lit = sol.bulbs.filter((b) => b.lit).length + sol.leds.filter((l) => l.lit).length
  // LED hints (P7-06): backwards, too little voltage, or too much current.
  const ledNote = sol.leds.some((l) => l.reversed)
    ? t('circuit.ledBackwards')
    : sol.leds.some((l) => l.overdriven)
      ? t('circuit.ledTooMuch')
      : sol.leds.length && !sol.leds.some((l) => l.lit) && list.some((p) => p.kind === 'cell')
        ? t('circuit.ledNeedsMore')
        : null
  const status = sol.short
    ? t('circuit.short')
    : met
      ? t(`circuit.goal_${goal}`)
      : ledNote && !lit
        ? ledNote
        : lit
          ? t('circuit.lit', { n: lit }) + (ledNote ? ` ${ledNote}` : '')
          : list.some((p) => p.kind === 'cell')
            ? t('circuit.open')
            : t('circuit.start')

  const label = (e: Edge) => {
    const p = parts[e.key]
    const where = t('circuit.gap', {
      from: `${Math.floor(e.a / COLS) + 1}.${(e.a % COLS) + 1}`,
      to: `${Math.floor(e.b / COLS) + 1}.${(e.b % COLS) + 1}`,
    })
    if (!p) return `${where}: ${t('circuit.empty')}`
    const extra =
      p.kind === 'switch'
        ? `, ${t(p.closed ? 'circuit.closed' : 'circuit.opened')}`
        : p.kind === 'bulb'
          ? `, ${t(bulbOf.get(p.id)?.lit ? 'circuit.bulbOn' : 'circuit.bulbOff')}`
          : p.kind === 'led'
            ? `, ${t(ledOf.get(p.id)?.lit ? 'circuit.ledOn' : 'circuit.ledOff')}`
            : ''
    return `${where}: ${t(`circuit.part_${p.kind}`)}${extra}`
  }

  return (
    <div className="space-y-3 rounded-3xl bg-surface-2 p-3">
      <div role="radiogroup" aria-label={t('circuit.tools')} className="flex flex-wrap gap-2">
        {TOOLS.map((k) => (
          <button
            key={k}
            role="radio"
            aria-checked={tool === k}
            onClick={() => setTool(k)}
            className={cn(
              'min-h-11 rounded-xl border-2 px-3 text-sm font-semibold',
              tool === k
                ? 'border-sun-500 bg-sun-100 dark:bg-sun-950/50'
                : 'border-line bg-surface',
            )}
          >
            {t(`circuit.part_${k}`)}
          </button>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${PAD * 2 + GAP * (COLS - 1)} ${PAD * 2 + GAP * (ROWS - 1)}`}
        className="w-full touch-manipulation select-none"
        role="group"
        aria-label={t('circuit.board')}
      >
        {EDGES.map((e) => {
          const A = pos(e.a)
          const B = pos(e.b)
          const mx = (A.x + B.x) / 2
          const my = (A.y + B.y) / 2
          const vertical = A.x === B.x
          const p = parts[e.key]
          const flowing = p && Math.abs(sol.amps[p.id] ?? 0) > 1e-3
          const stroke = sol.short && flowing ? '#dc2626' : flowing ? '#f59e0b' : '#64748b'
          return (
            <g
              key={e.key}
              role="button"
              tabIndex={0}
              aria-label={label(e)}
              onClick={() => tap(e)}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault()
                  tap(e)
                }
              }}
              className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-sun-500"
            >
              <rect
                x={vertical ? A.x - 18 : A.x + 8}
                y={vertical ? A.y + 8 : A.y - 18}
                width={vertical ? 36 : GAP - 16}
                height={vertical ? GAP - 16 : 36}
                rx={8}
                fill="transparent"
                stroke="transparent"
                strokeWidth={3}
              />
              {!p && (
                <line
                  x1={A.x}
                  y1={A.y}
                  x2={B.x}
                  y2={B.y}
                  stroke="#94a3b8"
                  strokeWidth={2}
                  strokeDasharray="4 6"
                />
              )}
              {p && (
                <g transform={`translate(${mx} ${my}) rotate(${vertical ? 90 : 0})`}>
                  <PartSymbol
                    part={p}
                    stroke={stroke}
                    glow={
                      p.kind === 'led'
                        ? ledOf.get(p.id)?.lit
                          ? 1
                          : 0
                        : (bulbOf.get(p.id)?.brightness ?? 0)
                    }
                    flip={(p.kind === 'cell' && p.b < p.a) || (p.kind === 'led' && p.a > p.b)}
                  />
                </g>
              )}
            </g>
          )
        })}
        {Array.from({ length: NODES }, (_, n) => (
          <circle key={n} {...{ cx: pos(n).x, cy: pos(n).y }} r={5} fill="#334155" />
        ))}
      </svg>
      <div className="flex items-start gap-2">
        <p
          role="status"
          className={cn(
            'flex-1 text-sm font-semibold',
            sol.short
              ? 'text-danger'
              : met
                ? 'text-green-800 dark:text-green-300'
                : 'text-ink-muted',
          )}
        >
          {status}
        </p>
        <Button variant="outline" size="sm" onClick={() => setParts({})}>
          <Trash2 className="size-4" aria-hidden /> {t('circuit.clear')}
        </Button>
      </div>
    </div>
  )
}

/** A part drawn around (0,0), horizontal, 100 units between its two dots. */
function PartSymbol({
  part,
  stroke,
  glow,
  flip,
}: {
  part: Part
  stroke: string
  glow: number
  flip: boolean
}) {
  const lead = (x1: number, x2: number) => (
    <line x1={x1} y1={0} x2={x2} y2={0} stroke={stroke} strokeWidth={4} />
  )
  switch (part.kind) {
    case 'wire':
      return lead(-50, 50)
    case 'coin':
      return (
        <>
          {lead(-50, 50)}
          <circle r={14} fill="#eab308" stroke="#a16207" strokeWidth={2} />
          <text textAnchor="middle" dy={5} fontSize={14} fontWeight={700} fill="#713f12">
            ₱
          </text>
        </>
      )
    case 'plastic':
      return (
        <>
          {lead(-50, -14)}
          {lead(14, 50)}
          <rect
            x={-14}
            y={-10}
            width={28}
            height={20}
            rx={4}
            fill="#93c5fd"
            stroke="#1d4ed8"
            strokeWidth={2}
          />
        </>
      )
    case 'cell':
      return (
        <g transform={flip ? 'scale(-1 1)' : undefined}>
          {lead(-50, -6)}
          {lead(6, 50)}
          <line x1={-6} y1={-10} x2={-6} y2={10} stroke={stroke} strokeWidth={5} />
          <line x1={6} y1={-20} x2={6} y2={20} stroke={stroke} strokeWidth={3} />
          <text x={16} y={-14} fontSize={14} fontWeight={700} fill={stroke}>
            +
          </text>
        </g>
      )
    case 'bulb': {
      const g = Math.min(1, glow)
      return (
        <>
          {lead(-50, -16)}
          {lead(16, 50)}
          {g > 0.05 && <circle r={16 + 14 * g} fill="#fde047" opacity={0.25 + 0.5 * g} />}
          <circle r={16} fill={g > 0.05 ? '#fde047' : '#f8fafc'} stroke={stroke} strokeWidth={3} />
          <path d="M-11 -11 L11 11 M-11 11 L11 -11" stroke={stroke} strokeWidth={2} />
        </>
      )
    }
    case 'led':
      // Anode on the left, current flows along the arrow; flipped when turned around.
      return (
        <g transform={flip ? 'scale(-1 1)' : undefined}>
          {lead(-50, -12)}
          {lead(12, 50)}
          {glow > 0 && <circle r={26} fill="#f87171" opacity={0.35} />}
          <path
            d="M-12 -14 L12 0 L-12 14 Z"
            fill={glow > 0 ? '#ef4444' : '#fecaca'}
            stroke={stroke}
            strokeWidth={3}
            strokeLinejoin="round"
          />
          <line x1={12} y1={-14} x2={12} y2={14} stroke={stroke} strokeWidth={4} />
          <path d="M4 -18 L12 -28 M10 -16 L18 -26" stroke={stroke} strokeWidth={2} />
        </g>
      )
    case 'switch':
      return (
        <>
          {lead(-50, -18)}
          {lead(18, 50)}
          <circle cx={-18} r={4} fill={stroke} />
          <circle cx={18} r={4} fill={stroke} />
          <line
            x1={-18}
            y1={0}
            x2={part.closed ? 18 : 12}
            y2={part.closed ? 0 : -20}
            stroke={stroke}
            strokeWidth={4}
          />
        </>
      )
  }
}
