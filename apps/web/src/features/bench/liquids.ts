/**
 * The bench's one liquid colour table (P8-27). Every liquid state the reaction engine
 * can return has an entry here: a text name (never colour alone, BENCH-ART §10), an
 * sRGB colour, how see-through it is and how cloudy. Red-cabbage bands are read from
 * the lesson's `colorTable`, so the bench, the colour reader and the printed chart
 * never drift apart. Both benches read this table; neither invents a colour.
 * Spec: docs/BENCH-ART.md §3
 */
import type { ColorBand, Lesson, LStr } from '@/content/types'

export type RGB = readonly [number, number, number]

export interface LiquidState {
  id: string
  name: LStr
  /** sRGB 0–255. */
  rgb: RGB
  /** 0 clear … 1 opaque: how much of the cup's back wall still shows. */
  opacity: number
  /** 0 clear … 1 milky: drawn as a soft white haze. */
  turbidity: number
  /** Where the colour comes from (BENCH-ART §3). */
  source: string
  /** Kept for future lessons; no lesson uses it yet. */
  reference?: boolean
}

const OBSERVED = 'Observed household liquid in a clear cup against white'
const STARCH =
  'Iodine test for starch: povidone-iodine diluted about 1:10 is amber-brown; with starch it turns blue-black (RSC microscale starch practical; school worksheets)'

/** Liquids that are not indicator bands. */
export const BASE_LIQUIDS: readonly LiquidState[] = [
  {
    id: 'water',
    name: { en: 'Water', fil: 'Tubig' },
    rgb: [150, 200, 240],
    opacity: 0.62,
    turbidity: 0,
    source: OBSERVED,
  },
  {
    id: 'vinegar',
    name: { en: 'Vinegar', fil: 'Suka' },
    rgb: [240, 224, 140],
    opacity: 0.62,
    turbidity: 0,
    source: OBSERVED,
  },
  {
    id: 'calamansi',
    name: { en: 'Calamansi juice', fil: 'Katas ng kalamansi' },
    rgb: [236, 226, 150],
    opacity: 0.45,
    turbidity: 0.35,
    source: OBSERVED,
  },
  {
    id: 'baking_soda_solution',
    name: { en: 'Baking soda solution', fil: 'Tubig na may baking soda' },
    rgb: [236, 240, 242],
    opacity: 0.4,
    turbidity: 0.45,
    source: OBSERVED,
  },
  {
    id: 'soapy_water',
    name: { en: 'Soapy water', fil: 'Tubig na may sabon' },
    rgb: [232, 238, 244],
    opacity: 0.5,
    turbidity: 0.6,
    source: OBSERVED,
  },
  {
    id: 'cabbage_extract',
    name: { en: 'Red cabbage extract', fil: 'Katas ng pulang repolyo' },
    rgb: [92, 48, 128],
    opacity: 0.85,
    turbidity: 0,
    source: 'Unreacted red-cabbage extract is violet-purple, about neutral (R82, R92)',
  },
  {
    id: 'baking_soda_powder',
    name: { en: 'Baking soda (powder)', fil: 'Baking soda (pulbos)' },
    rgb: [246, 246, 242],
    opacity: 1,
    turbidity: 1,
    source: OBSERVED,
  },
  {
    id: 'fizzing_mixture',
    name: { en: 'Fizzing vinegar and baking soda', fil: 'Bumubulang suka at baking soda' },
    rgb: [232, 232, 222],
    opacity: 0.38,
    turbidity: 0.3,
    source: OBSERVED,
  },
  {
    // One cloudy off-white for every milky liquid: chalk or limewater, and starchy water
    // (rice washing water, kamote water) in the starch test.
    id: 'chalk',
    name: { en: 'Cloudy white', fil: 'Malabong puti' },
    rgb: [214, 208, 194],
    opacity: 1,
    turbidity: 1,
    source:
      'Calcium carbonate settling out, as when limewater turns milky; rice and kamote washing water look the same milky off-white',
  },
  {
    id: 'sugar_water',
    name: { en: 'Sugar water', fil: 'Tubig na may asukal' },
    rgb: [196, 218, 236],
    opacity: 0.5,
    turbidity: 0.05,
    source: `${OBSERVED}: clear, a little less blue than plain water`,
  },
  {
    // Separating mixtures (P8): dry sand, salt, the mixture and what each method leaves.
    id: 'sand',
    name: { en: 'Sand', fil: 'Buhangin' },
    rgb: [196, 164, 116],
    opacity: 1,
    turbidity: 1,
    source: `${OBSERVED}: clean beach or river sand, light tan`,
  },
  {
    id: 'salt',
    name: { en: 'Salt', fil: 'Asin' },
    rgb: [246, 246, 244],
    opacity: 1,
    turbidity: 1,
    source: OBSERVED,
  },
  {
    id: 'salt_water',
    name: { en: 'Salt water', fil: 'Tubig na may asin' },
    rgb: [166, 212, 222],
    opacity: 0.62,
    turbidity: 0.02,
    source: `${OBSERVED}: dissolved salt leaves the water clear; drawn a little greener than plain water so the two can be told apart`,
  },
  {
    id: 'salt_crystals',
    name: { en: 'Salt crystals', fil: 'Kristal ng asin' },
    rgb: [244, 244, 240],
    opacity: 1,
    turbidity: 1,
    source: `${OBSERVED}: a thin white crust when salt water dries in the sun`,
  },
  {
    id: 'iodine',
    name: { en: 'Iodine solution', fil: 'Iodine' },
    rgb: [176, 96, 24],
    opacity: 0.8,
    turbidity: 0,
    source: STARCH,
  },
  {
    id: 'iodine_starch',
    name: { en: 'Iodine with starch', fil: 'Iodine na may gawgaw' },
    rgb: [28, 26, 64],
    opacity: 0.95,
    turbidity: 0.1,
    source: STARCH,
  },
]

/** Solids that sink to the bottom of a liquid instead of mixing in (sand). */
export const SETTLES: ReadonlySet<string> = new Set(['sand'])

/** Lesson material id → the liquid it is when poured. */
export const MATERIAL_LIQUIDS: Readonly<Record<string, string>> = {
  water: 'water',
  vinegar: 'vinegar',
  citrus: 'calamansi',
  baking_soda: 'baking_soda_solution',
  soap: 'soapy_water',
  red_cabbage: 'cabbage_extract',
  povidone_iodine: 'iodine',
  sand: 'sand',
  salt: 'salt',
  rice: 'chalk',
  cassava: 'chalk',
}

const BAND_SOURCE =
  'Lesson colour table (R82 RHS chart, R92 Warwick, R93 RSC); placeholder until P3-06 calibrates it'

/** An indicator band from a lesson's colour table, as a liquid state. */
export function bandLiquid(band: ColorBand): LiquidState {
  return {
    id: band.label,
    name: band.name,
    rgb: [band.rgb[0], band.rgb[1], band.rgb[2]],
    opacity: 0.88,
    turbidity: 0,
    source: BAND_SOURCE,
  }
}

/** The full table for a lesson: base liquids plus its indicator bands. */
export function liquidTable(lesson?: Pick<Lesson, 'colorTable'>): Map<string, LiquidState> {
  const table = new Map(BASE_LIQUIDS.map((l) => [l.id, l]))
  for (const band of lesson?.colorTable ?? []) table.set(band.label, bandLiquid(band))
  return table
}

/** CSS colour for a liquid state. */
export const cssRgb = (rgb: RGB) => `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`

/** A darker shade (k > 0) or a lighter tint (k < 0) of a colour, clamped to 0–255. */
export const shade = (rgb: RGB, k: number): RGB => {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 - k))))
  return [c(rgb[0]), c(rgb[1]), c(rgb[2])]
}
