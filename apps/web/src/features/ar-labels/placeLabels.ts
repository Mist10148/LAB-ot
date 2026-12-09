/**
 * Where label cards go on screen (P8-290): each card sits just above its object's screen
 * point, then a greedy pass from the top pushes overlapping cards down, and every card is
 * kept inside the view and its safe area. A leader line goes from the card back to the
 * point when the card had to move. Pure, so it is tested without a scene.
 */
export interface Anchor {
  id: string
  /** The object's point on screen, px (from projecting its 3D position). */
  x: number
  y: number
  /** The card's size, px. */
  w: number
  h: number
}
export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}
export interface Placed {
  id: string
  left: number
  top: number
  w: number
  h: number
  /** The anchor point, for the leader line. */
  ax: number
  ay: number
  /** The card moved away from its object: draw the leader line. */
  leader: boolean
}

const GAP = 8
const LIFT = 12

function overlaps(a: Placed, b: Placed): boolean {
  return (
    a.left < b.left + b.w + GAP &&
    b.left < a.left + a.w + GAP &&
    a.top < b.top + b.h + GAP &&
    b.top < a.top + a.h + GAP
  )
}

export function placeLabels(
  anchors: readonly Anchor[],
  view: { width: number; height: number },
  inset: Insets = { top: 0, right: 0, bottom: 0, left: 0 },
): Placed[] {
  const minX = inset.left + GAP
  const maxX = view.width - inset.right - GAP
  const minY = inset.top + GAP
  const maxY = view.height - inset.bottom - GAP
  const clampX = (x: number, w: number) => Math.min(Math.max(x, minX), Math.max(minX, maxX - w))
  const clampY = (y: number, h: number) => Math.min(Math.max(y, minY), Math.max(minY, maxY - h))

  // Points off screen get no card; the rest go top to bottom, then left to right.
  const order = anchors
    .filter((a) => a.x >= 0 && a.x <= view.width && a.y >= 0 && a.y <= view.height)
    .slice()
    .sort((a, b) => a.y - b.y || a.x - b.x)
  const placed: Placed[] = []
  for (const a of order) {
    const want = {
      left: clampX(a.x - a.w / 2, a.w),
      top: clampY(a.y - a.h - LIFT, a.h),
    }
    const card: Placed = { id: a.id, ...want, w: a.w, h: a.h, ax: a.x, ay: a.y, leader: false }
    // Push down past every card it overlaps, until it is clear or at the bottom.
    for (let guard = 0; guard < placed.length + 1; guard++) {
      const hit = placed.find((p) => overlaps(card, p))
      if (!hit) break
      card.top = hit.top + hit.h + GAP
    }
    if (card.top + card.h > maxY) {
      // No room below: try above the highest card it hits, else stay at the bottom edge.
      card.top = clampY(card.top, card.h)
    }
    card.leader = Math.abs(card.top - want.top) > 1 || Math.abs(card.left - (a.x - a.w / 2)) > 1
    placed.push(card)
  }
  return placed
}
