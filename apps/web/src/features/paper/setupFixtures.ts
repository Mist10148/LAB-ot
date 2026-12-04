// Test fixtures for Paper Mode setups (used by the *.test.ts(x) files only).
import type { PaperSetup } from '../../../../../supabase/functions/_shared/paper-setups.ts'

/** Cup A pours into a cloth that lines a funnel resting in Cup B. */
export const filterWithFunnel = (): PaperSetup => ({
  apparatus: [
    { id: 'A', type: 'cup', label: 'Cup A', x: 20, y: 150, w: 40, h: 50, unsure: false },
    { id: 'F', type: 'funnel', label: 'Funnel', x: 110, y: 105, w: 40, h: 35, unsure: false },
    { id: 'C', type: 'cloth', label: 'Cloth', x: 115, y: 108, w: 30, h: 12, unsure: false },
    { id: 'B', type: 'cup', label: 'Cup B', x: 110, y: 140, w: 40, h: 55, unsure: false },
  ],
  relations: [
    { type: 'in', item: 'C', holder: 'F', unsure: false },
    { type: 'in', item: 'F', holder: 'B', unsure: false },
    { type: 'flow', from: 'A', to: 'C', unsure: false },
  ],
  heatSource: false,
})

/** The lesson's no-funnel option: the cloth sits over the mouth of Cup B. */
export const filterClothOnly = (): PaperSetup => ({
  apparatus: [
    { id: 'A', type: 'cup', label: 'Cup A', x: 20, y: 150, w: 40, h: 50, unsure: false },
    { id: 'C', type: 'cloth', label: 'Cloth', x: 108, y: 132, w: 44, h: 12, unsure: false },
    { id: 'B', type: 'cup', label: 'Cup B', x: 110, y: 140, w: 40, h: 55, unsure: false },
  ],
  relations: [
    { type: 'in', item: 'C', holder: 'B', unsure: false },
    { type: 'flow', from: 'A', to: 'C', unsure: false },
  ],
  heatSource: false,
})

/** Cup B pours the clear filtrate into a shallow dish. */
export const evaporateSetup = (): PaperSetup => ({
  apparatus: [
    { id: 'B', type: 'cup', label: 'Cup B', x: 30, y: 100, w: 40, h: 55, unsure: false },
    { id: 'D', type: 'shallow_dish', label: 'Dish', x: 100, y: 180, w: 60, h: 15, unsure: false },
  ],
  relations: [{ type: 'flow', from: 'B', to: 'D', unsure: false }],
  heatSource: false,
})
