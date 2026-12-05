/** Bench fixtures for unit tests. */
import { liquidTable } from '@/features/bench/liquids'
import type { BenchSource, BenchVessel } from './bench-shared'

const table = liquidTable({
  colorTable: [
    {
      label: 'pink_red',
      name: { en: 'Pink-red', fil: 'Rosas-pula' },
      phRange: '3-4',
      rgb: [215, 70, 130],
      class: 'acidic',
    },
  ],
})

export function vessel(
  id: string,
  label = id,
  state: string | null = null,
  extra: Partial<BenchVessel> = {},
): BenchVessel {
  const liquid = state ? (table.get(state) ?? null) : null
  return {
    id,
    label,
    item: 'cup',
    volumeMl: state ? 50 : 0,
    capacityMl: 270,
    state,
    liquid,
    stateName: liquid?.name.en ?? null,
    ...extra,
  }
}

export const sources: BenchSource[] = [
  { id: 'vinegar', label: 'Vinegar', icon: '🧪', item: 'bottle' },
  { id: 'soap', label: 'Soap', icon: '🧼', item: 'bottle' },
]
