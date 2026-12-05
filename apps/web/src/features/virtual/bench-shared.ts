/**
 * What the 2D and 3D benches share: props, the pour state and the labels (P8-13,
 * P8-30). Kept free of three.js so the 2D bench and the controls never load the 3D
 * chunk. The benches only show what the reaction engine returned (BENCH-ART §1).
 * Spec: docs/plans/bench-art-step1.md
 */
import type { ColorGuide } from '@/content/types'
import { useEffect, useRef, useState } from 'react'
import type { TFunction } from 'i18next'
import type { ItemId } from '@/features/bench/catalog'
import type { PourVia } from '@/features/bench/interaction'
import type { LiquidState } from '@/features/bench/liquids'
import type { ReactionEvent } from '@/features/rules/reactions'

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
  /** The state's name in the current language ("Pink-red"), never colour alone. */
  stateName: string | null
  /** A balloon sits on this vessel. */
  balloon?: { inflated: boolean }
}

/** Something that can be poured in this step. */
export interface BenchSource {
  id: string
  label: string
  icon?: string
  item?: ItemId
  liquid?: LiquidState | null
}

/** Why a pour did not happen (BENCH-ART §9). */
export type PourRefusal = 'full' | 'unknown_source' | 'unknown_vessel'
export type PourResult = { ok: true } | { ok: false; reason: PourRefusal }

/** The last thing the engine did, for the benches to animate. `seq` changes every pour. */
export type BenchEvent = ReactionEvent & { seq: number }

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
   * For standing the bench on the printed mat (Job A): the lesson's colour guide (its
   * regions are the printed cup circles) and every source of the lesson, so the drawing
   * scale stays the same from step to step.
   */
  mat?: { guide?: ColorGuide; sources: readonly { id: string; item?: ItemId }[] }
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
   * with the balloon.
   */
  pour: (vesselId: string | null, from?: string, via?: PourVia) => void
}

export function useBenchPour({
  vessels,
  sources,
  onPour,
  stepId,
  t,
}: Pick<BenchProps, 'vessels' | 'sources' | 'onPour' | 'stepId'> & { t?: TFunction }): BenchPour {
  const [picked, setPicked] = useState<string | null>(sources[0]?.id ?? null)
  const [lastCup, setLastCup] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const latest = useRef({ vessels, t })
  latest.current = { vessels, t }
  useEffect(() => {
    setLastCup(null)
    setNotice(null)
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
      if (!canPour) return
      const target = vesselId ?? latest.current.vessels.find((v) => v.balloon)?.id
      if (!target) return
      const src = from && sources.some((s) => s.id === from) ? from : source
      if (!src) return
      if (from && src !== source) setPicked(src)
      setLastCup(target)
      const result = onPour(src, target, via)
      const tr = latest.current.t
      if (result && !result.ok && result.reason === 'full' && tr) {
        const v = latest.current.vessels.find((x) => x.id === target)
        setNotice(tr('player.vesselFull', { target: cupName(tr, v?.label ?? target) }))
      } else setNotice(null)
    },
  }
}

/** "Cup A" for a bare letter, else the label itself ("Pour into Cup A" / "Pour into Bottle"). */
export function cupName(t: TFunction, label: string): string {
  return label.length <= 2 ? `${t('player.cup')} ${label}` : label
}

/** "Cup A: pink-red · Cup B: purple", for the aria-live summary. Empty when nothing is in. */
export function colorSummary(t: TFunction, vessels: readonly BenchVessel[]): string {
  return vessels
    .filter((v) => v.stateName)
    .map(
      (v) =>
        `${cupName(t, v.label)}: ${v.stateName!.toLowerCase()}${v.balloon?.inflated ? ` (${t('player.balloonFull')})` : ''}`,
    )
    .join(' · ')
}

/** A vessel's label: "A", or "A · pink-red" once there is a liquid (BENCH-ART §6). */
export const labelText = (label: string, state?: string | null) =>
  state ? `${label} · ${state.toLowerCase()}` : label
