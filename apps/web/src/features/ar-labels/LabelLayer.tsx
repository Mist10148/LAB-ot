/**
 * Label cards and guidance over the 3D bench (P8-291, P8-292): a card on each part of this
 * step (or only the tapped one, per Show labels), a ring on the step's source and an arrow
 * to its cup. Cards are HTML, placed by `placeLabels`, so they stay sharp at 200% zoom and a
 * screen reader reads them; the ring is still when motion is reduced. The cards never take
 * a touch: the bench under them keeps working.
 */
import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { useLabelAnchors } from './anchors'
import { cardLine, type LabelCard } from './labelContent'
import { placeLabels } from './placeLabels'

const CARD_W = 180

/** A rough card height for the placement pass: a title line and up to two more. */
function cardHeight(c: LabelCard, full: boolean): number {
  return 30 + (full && c.about ? 20 : 0) + (c.todo ? 20 : 0)
}

export function LabelLayer({
  cards,
  selected,
  guide,
}: {
  cards: readonly LabelCard[]
  /** The part tapped or picked last (a cup or the held bottle), if any. */
  selected: string | null
  /** This step's source and the cup it goes into, for the ring and the arrow. */
  guide?: { from: string; to: string | null } | null
}) {
  const { t } = useTranslation()
  const show = useSettings((s) => s.showLabels)
  const points = useLabelAnchors((s) => s.points)
  const size = useLabelAnchors((s) => s.size)
  const marker = useId()

  const shown = useMemo(() => {
    if (show === 'off') return []
    // On: the step's source and the picked part; Only on tap: the picked part.
    return cards.filter((c) => c.id === selected || (show === 'on' && c.id === guide?.from))
  }, [cards, selected, show, guide?.from])

  const placed = useMemo(
    () =>
      placeLabels(
        shown
          .filter((c) => points[c.id])
          .map((c) => ({
            id: c.id,
            ...points[c.id],
            w: CARD_W,
            h: cardHeight(c, c.id === selected),
          })),
        size,
      ),
    [shown, points, size, selected],
  )
  if (show === 'off' || !size.width) return null
  const from = guide ? points[guide.from] : undefined
  const to = guide?.to ? points[guide.to] : undefined
  const byId = new Map(shown.map((c) => [c.id, c]))

  return (
    <div className="pointer-events-none absolute inset-0 z-[5]" data-testid="label-layer">
      <svg className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <marker
            id={marker}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" fill="#fde047" />
          </marker>
        </defs>
        {placed
          .filter((p) => p.leader)
          .map((p) => (
            <line
              key={`l-${p.id}`}
              x1={p.left + p.w / 2}
              y1={p.top + p.h}
              x2={p.ax}
              y2={p.ay}
              stroke="white"
              strokeWidth={2}
              strokeOpacity={0.85}
            />
          ))}
        {from && (
          <g data-testid="label-ring">
            <circle cx={from.x} cy={from.y} r={26} fill="none" stroke="#fde047" strokeWidth={4} />
            <circle
              cx={from.x}
              cy={from.y}
              r={26}
              fill="none"
              stroke="#fde047"
              strokeWidth={3}
              className="label-ring-pulse"
            />
          </g>
        )}
        {from && to && (
          <line
            data-testid="label-arrow"
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke="#fde047"
            strokeWidth={4}
            strokeDasharray="10 8"
            markerEnd={`url(#${marker})`}
          />
        )}
      </svg>
      <ul aria-label={t('labels.parts')} className="contents">
        {placed.map((p) => {
          const c = byId.get(p.id)!
          return (
            <li
              key={p.id}
              data-testid="label-card"
              data-label-id={p.id}
              aria-label={cardLine(c)}
              className={cn(
                'absolute rounded-lg bg-black/75 px-2.5 py-1 text-white shadow-md',
                c.active && 'ring-2 ring-sun-300',
              )}
              style={{ left: p.left, top: p.top, width: p.w }}
            >
              <p className="text-[13px] font-bold leading-tight">
                {c.name}
                {c.kind && <span className="font-medium text-white/80"> · {c.kind}</span>}
              </p>
              {/* The fact about it only on the part tapped: the step's own card says
                  what to do and stays small over the bench. */}
              {c.about && p.id === selected && (
                <p className="text-xs leading-snug text-white/90">{c.about}</p>
              )}
              {c.todo && (
                <p className="text-xs font-semibold leading-snug text-sun-200">› {c.todo}</p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
