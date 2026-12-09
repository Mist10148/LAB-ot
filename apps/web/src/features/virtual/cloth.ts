/**
 * A cloth over a cup's mouth, used as a filter (Cup A poured through the cloth into Cup B,
 * P8-243, P8-268). The 2D and 3D benches draw the same funnel and stop a stream at the
 * same place: it lands on the cloth, and what passes through drips from under it onto the
 * liquid below. The rules engine alone decides what goes through (`keep` in the lesson:
 * the sand stays in Cup A); this module only says where things are drawn.
 *
 * Pure: millimetres up from the vessel's base.
 */
import type { ItemSpec } from '@/features/bench/catalog'
import { levelForVolume, mouthRadius, rimY } from '@/features/bench/profile'

/** How far the cloth sags below the rim in the middle, mm. */
export const clothSag = (mouth: number) => Math.max(4, mouth * 0.45)

/** Height of the bottom of the cloth's sag, mm: where a stream into the cup meets it. */
export const clothBottomY = (spec: ItemSpec) => rimY(spec) - clothSag(mouthRadius(spec))

/** Height of the liquid's surface plus a hair, mm: where a stream or a drip lands. */
export const surfaceY = (spec: ItemSpec, volumeMl: number) =>
  levelForVolume(spec, Math.max(0, volumeMl)) + 1

/**
 * Where a stream poured into a vessel ends, mm up from its base: on the cloth when the
 * cup has one, else on the liquid. A cup filled above the cloth's sag takes it at the
 * surface.
 */
export function streamEndY(spec: ItemSpec, volumeMl: number, cover?: 'cloth' | null) {
  const surface = surfaceY(spec, volumeMl)
  return cover === 'cloth' ? Math.max(surface, clothBottomY(spec)) : surface
}

/**
 * The drip under the cloth, from its sag down to the liquid, mm; null when there is no
 * room for one (no cloth, or the liquid already reaches the cloth).
 */
export function clothDrip(
  spec: ItemSpec,
  volumeMl: number,
  cover?: 'cloth' | null,
): { from: number; to: number } | null {
  if (cover !== 'cloth') return null
  const from = clothBottomY(spec)
  const to = surfaceY(spec, volumeMl)
  return from - to > 1 ? { from, to } : null
}
