import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { create } from 'zustand'
import { TAP_SLOP_PX } from '@/lib/gestures'
import { playSfx } from '@/lib/sfx'
import { cupName, type BenchPour, type BenchSource, type BenchVessel } from './bench-shared'

/**
 * Carry and drop (P8-257, P8-242): a cup that is poured from (Cup A decanted into Cup B)
 * and the sun are things the student drags, like a bottle. They cannot tip in the same way,
 * so they are carried as a small tag that follows the pointer; letting go over a cup they
 * may go to runs the same scripted action as a tap (the cup tips and pours, the dish goes
 * under the sun). Letting go anywhere else, or pressing Escape, does nothing. Taps and
 * buttons still work the same, and View only turns it off.
 */

/** A drop place on screen: a vessel's centre and how close the pointer must come, px. */
export interface CarryTarget {
  id: string
  x: number
  y: number
  r: number
}

type Begin = (
  sourceId: string,
  start: { clientX: number; clientY: number; pointerId: number },
  onEnd?: () => void,
) => void

/** The bench says where its vessels are on screen; things that can be carried start here. */
export const useCarry = create<{
  targets: (() => CarryTarget[]) | null
  begin: Begin | null
  setTargets: (f: (() => CarryTarget[]) | null) => void
  setBegin: (f: Begin | null) => void
}>((set) => ({
  targets: null,
  begin: null,
  setTargets: (targets) => set({ targets }),
  setBegin: (begin) => set({ begin }),
}))

let endedAt = 0
/** True just after a carry ended on a drop: the click that follows it must not run twice. */
export const carryJustEnded = () => Date.now() - endedAt < 80

/** The source a cup is carried as (the one that pours out of it), if this step has one. */
export const carrySourceOf = (vesselId: string, sources: readonly BenchSource[]) =>
  sources.find((s) => s.from === vesselId && s.action !== 'attach')

/** The nearest allowed cup under the pointer, or null. */
export function carryOver(
  src: Pick<BenchSource, 'from' | 'into'>,
  targets: readonly CarryTarget[],
  x: number,
  y: number,
): string | null {
  let best: { id: string; d: number } | null = null
  for (const t of targets) {
    if (t.id === src.from) continue
    if (src.into && !src.into.includes(t.id)) continue
    const d = Math.hypot(t.x - x, t.y - y)
    if (d <= t.r && (!best || d < best.d)) best = { id: t.id, d }
  }
  return best?.id ?? null
}

interface Ghost {
  x: number
  y: number
  label: string
  over: string | null
}

/** Listens for a carry and draws the tag that follows the pointer. Render once per bench. */
export function CarryLayer({
  sources,
  vessels,
  pour,
}: {
  sources: readonly BenchSource[]
  vessels: readonly BenchVessel[]
  pour: BenchPour
}) {
  const { t } = useTranslation()
  const [ghost, setGhost] = useState<Ghost | null>(null)
  const latest = useRef({ sources, vessels, pour, t })
  latest.current = { sources, vessels, pour, t }
  useEffect(() => {
    let stop: (() => void) | null = null
    const begin: Begin = (sourceId, event, onEnd) => {
      // Copy the numbers: the caller's event object is not ours to keep.
      const start = { clientX: event.clientX, clientY: event.clientY, pointerId: event.pointerId }
      const { sources: srcs, pour: p } = latest.current
      const src = srcs.find((s) => s.id === sourceId)
      if (!src || !p.canPour || stop) return
      let moved = false
      const over = (x: number, y: number) =>
        carryOver(src, useCarry.getState().targets?.() ?? [], x, y)
      const label = () => {
        const { vessels: vs, t: tr } = latest.current
        const own = src.from ? vs.find((v) => v.id === src.from) : undefined
        return own ? cupName(tr, own.label) : src.label
      }
      const move = (e: PointerEvent) => {
        if (e.pointerId !== start.pointerId) return
        if (!moved) {
          if (Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < TAP_SLOP_PX) return
          moved = true
          playSfx('pickup')
        }
        setGhost({ x: e.clientX, y: e.clientY, label: label(), over: over(e.clientX, e.clientY) })
      }
      const finish = (target: string | null) => {
        stop?.()
        stop = null
        setGhost(null)
        onEnd?.()
        if (moved) endedAt = Date.now()
        if (target) latest.current.pour.pour(target, sourceId, 'tap')
        else if (moved) playSfx('putdown')
      }
      const up = (e: PointerEvent) => {
        if (e.pointerId === start.pointerId) finish(moved ? over(e.clientX, e.clientY) : null)
      }
      const cancel = (e: PointerEvent) => {
        if (e.pointerId === start.pointerId) finish(null)
      }
      const key = (e: KeyboardEvent) => {
        if (e.key === 'Escape') finish(null)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', cancel)
      window.addEventListener('keydown', key)
      stop = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', cancel)
        window.removeEventListener('keydown', key)
      }
    }
    useCarry.getState().setBegin(begin)
    return () => {
      stop?.()
      useCarry.getState().setBegin(null)
    }
  }, [])
  if (!ghost) return null
  const target = ghost.over ? latest.current.vessels.find((v) => v.id === ghost.over) : undefined
  return (
    <span
      aria-hidden
      data-testid="carry-ghost"
      style={{ position: 'fixed', left: ghost.x + 10, top: ghost.y + 10 }}
      className={
        'pointer-events-none z-50 rounded-full border-2 px-3 py-1 text-sm font-semibold shadow ' +
        (target
          ? 'border-brand-700 bg-brand-50 text-slate-900'
          : 'border-slate-400 bg-white text-slate-900')
      }
    >
      {target ? `${ghost.label} → ${cupName(t, target.label)}` : ghost.label}
    </span>
  )
}
