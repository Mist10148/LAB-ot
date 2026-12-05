/**
 * What the 2D and 3D benches share: props, the pour state and the labels (P8-13). Kept
 * free of three.js so the 2D bench and the controls never load the 3D chunk.
 * Spec: docs/plans/bench-modes-graphics-ar.md
 */
import { useEffect, useState } from 'react'
import type { TFunction } from 'i18next'

export interface BenchCup {
  id: string
  label: string
  /** CSS color of the liquid (e.g. "rgb(100,55,140)"). */
  color: string
  colorName?: string | null
}

export interface BenchSource {
  id: string
  label: string
  icon?: string
}

/** Every bench (2D or 3D) takes exactly these, so the lesson logic never changes. */
export interface BenchProps {
  cups: BenchCup[]
  sources: BenchSource[]
  balloon?: { inflated: boolean }
  /** The only way a pour reaches the lesson. `cupId` null means the balloon bottle. */
  onPour: (sourceId: string | null, cupId: string | null) => void
  stepId: string
}

/** The pour state a bench needs: chosen source, last target, and `pour()`. */
export interface BenchPour {
  /** Chosen source, always one of this step's sources (or null when there are none). */
  source: string | null
  setSource: (id: string) => void
  /** Cup poured into last in this step (highlighted). */
  lastCup: string | null
  canPour: boolean
  /** Pour from `from` (default: the chosen source) into a cup, or the bottle (null). */
  pour: (cupId: string | null, from?: string) => void
}

export function useBenchPour({
  sources,
  onPour,
  stepId,
}: Pick<BenchProps, 'sources' | 'onPour' | 'stepId'>): BenchPour {
  const [picked, setPicked] = useState<string | null>(sources[0]?.id ?? null)
  const [lastCup, setLastCup] = useState<string | null>(null)
  useEffect(() => setLastCup(null), [stepId])
  // Only keep a choice that still exists in this step's sources.
  const source = sources.some((s) => s.id === picked) ? picked : (sources[0]?.id ?? null)
  const canPour = sources.length > 0
  return {
    source,
    setSource: setPicked,
    lastCup,
    canPour,
    pour: (cupId, from) => {
      if (!canPour) return
      const src = from && sources.some((s) => s.id === from) ? from : source
      if (from && src !== source) setPicked(src)
      setLastCup(cupId)
      onPour(src, cupId)
    },
  }
}

/** "Cup A" for a bare letter, else the label itself ("Pour into Cup A" / "Pour into Water"). */
export function cupName(t: TFunction, label: string): string {
  return label.length <= 2 ? `${t('player.cup')} ${label}` : label
}

/** "Cup A: purple · Cup B: pink", for the aria-live summary. Empty when nothing is coloured. */
export function colorSummary(t: TFunction, cups: readonly BenchCup[]): string {
  return cups
    .filter((c) => c.colorName)
    .map((c) => `${t('player.cup')} ${c.label}: ${c.colorName?.replaceAll('_', ' ')}`)
    .join(' · ')
}
