/**
 * Where each bench item is on the 3D canvas, px from its top-left (P8-291). The 3D scene
 * publishes it as it draws; the label layer over the canvas reads it. Only builds with the
 * full-screen camera flag publish anything.
 */
import { create } from 'zustand'

export type Point = { x: number; y: number }

interface AnchorState {
  points: Readonly<Record<string, Point>>
  size: { width: number; height: number }
  publish: (points: Record<string, Point>, size: { width: number; height: number }) => void
  clear: () => void
}

/** True when a point moved enough to redraw the cards (half a pixel). */
export function moved(a: Readonly<Record<string, Point>>, b: Readonly<Record<string, Point>>) {
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return true
  return ka.some((k) => !b[k] || Math.abs(a[k].x - b[k].x) > 0.5 || Math.abs(a[k].y - b[k].y) > 0.5)
}

export const useLabelAnchors = create<AnchorState>()((set, get) => ({
  points: {},
  size: { width: 0, height: 0 },
  publish: (points, size) => {
    const cur = get()
    if (
      !moved(cur.points, points) &&
      cur.size.width === size.width &&
      cur.size.height === size.height
    )
      return
    set({ points, size })
  },
  clear: () => set({ points: {}, size: { width: 0, height: 0 } }),
}))
