/**
 * What the bench gallery shows (P8-39): every item in every state, in sections. Both
 * the 2D and the 3D gallery draw these same cells. Development only.
 */
import type { ReactionEffect } from '@/content/types'
import { ITEM_IDS, type ItemId } from '@/features/bench/catalog'
import { BASE_LIQUIDS } from '@/features/bench/liquids'
import { CATALOG } from '@/features/bench/catalog'
import { retainedMl, wobbleAngle } from '@/features/bench/motion'
import { restTilt } from '@/features/bench/restPose'

export interface Cell {
  key: string
  title: string
  item: ItemId
  /** Liquid state in the gallery's colour table. */
  liquid?: string | null
  volumeMl?: number
  /** Balloon fill, 0–1. */
  fill?: number
  effects?: ReactionEffect[]
  precipitate?: string
  /** Show a pour stream falling into it. */
  pouring?: boolean
  /** The poured liquid, when it is not the one in the vessel. */
  stream?: string
  /** Lean to the right about the base edge, degrees (Job D: a wobble or a tipped item). */
  tilt?: number
  /** A spill on the tray beside a tipped item: its liquid and mL. */
  spill?: { liquid: string; ml: number }
  highlight?: 'target' | 'chosen'
}

export interface Section {
  id: string
  title: string
  cells: Cell[]
  /** The 3D camera: the gallery's usual view, or low and to the side (the tray's edge). */
  camera?: 'default' | 'low'
}

/** A vessel knocked over half full: lying at its real angle with what it keeps (§12). */
function lying(item: ItemId, liquid: string): Cell {
  const ml = CATALOG[item].capacityMl / 2
  const kept = retainedMl(item, ml)
  return {
    key: `lying-${item}`,
    title: `${item} lying`,
    item,
    liquid,
    volumeMl: kept,
    tilt: restTilt(item, kept),
    spill: { liquid, ml: ml - kept },
  }
}

/** Half full, caught mid-fall at 40°: the liquid's surface stays level. */
function falling(item: ItemId, liquid: string): Cell {
  return {
    key: `falling-${item}`,
    title: `${item} at 40°`,
    item,
    liquid,
    volumeMl: CATALOG[item].capacityMl / 2,
    tilt: 40,
  }
}

const TIPPED_VESSELS: [ItemId, string][] = [
  ['cup', 'purple'],
  ['jar', 'blue'],
  ['bottle', 'vinegar'],
  ['beaker', 'red_pink'],
  ['flask', 'green'],
]
const TIPPED_CELLS = [
  ...TIPPED_VESSELS.map(([i, l]) => lying(i, l)),
  ...TIPPED_VESSELS.map(([i, l]) => falling(i, l)),
]

/** The sway a quarter of the way into a wobble, frozen for the snapshot. */
const WOBBLE_PEAK = Math.max(...Array.from({ length: 30 }, (_, i) => wobbleAngle(i * 10)))

const BANDS = ['red', 'red_pink', 'violet', 'purple', 'blue', 'blue_green', 'green', 'yellow']

export const SECTIONS: Section[] = [
  {
    id: 'items',
    title: 'Every item, empty',
    cells: ITEM_IDS.map((item) => ({
      key: `item-${item}`,
      title: item,
      item,
      fill: item === 'balloon' ? 0.25 : undefined,
    })),
  },
  {
    id: 'levels',
    title: 'Levels from volume',
    cells: [
      { key: 'cup-0', title: 'cup 0 mL', item: 'cup', liquid: 'water', volumeMl: 0 },
      { key: 'cup-50', title: 'cup 50 mL', item: 'cup', liquid: 'purple', volumeMl: 50 },
      { key: 'cup-135', title: 'cup 135 mL', item: 'cup', liquid: 'purple', volumeMl: 135 },
      { key: 'cup-270', title: 'cup full', item: 'cup', liquid: 'purple', volumeMl: 270 },
      {
        key: 'jar-150',
        title: 'jar 150 mL',
        item: 'jar',
        liquid: 'cabbage_extract',
        volumeMl: 150,
      },
      {
        key: 'bottle-300',
        title: 'bottle 300 mL',
        item: 'bottle',
        liquid: 'vinegar',
        volumeMl: 300,
      },
      { key: 'beaker-150', title: 'beaker 150 mL', item: 'beaker', liquid: 'blue', volumeMl: 150 },
      { key: 'flask-120', title: 'flask 120 mL', item: 'flask', liquid: 'green', volumeMl: 120 },
      { key: 'tube-12', title: 'tube 12 mL', item: 'testTube', liquid: 'yellow', volumeMl: 12 },
    ],
  },
  {
    id: 'colours',
    title: 'Every liquid state (50 mL in a cup)',
    cells: [...BANDS, ...BASE_LIQUIDS.map((l) => l.id)].map((state) => ({
      key: `colour-${state}`,
      title: state,
      item: 'cup' as ItemId,
      liquid: state,
      volumeMl: 50,
    })),
  },
  {
    id: 'effects',
    title: 'Effects and highlights',
    cells: [
      {
        key: 'pour',
        title: 'pouring',
        item: 'cup',
        liquid: 'red_pink',
        volumeMl: 50,
        pouring: true,
      },
      {
        key: 'bubbles',
        title: 'bubbling',
        item: 'bottle',
        liquid: 'fizzing_mixture',
        volumeMl: 90,
        effects: ['bubbles', 'fizz'],
      },
      {
        key: 'fizz',
        title: 'fizz',
        item: 'cup',
        liquid: 'fizzing_mixture',
        volumeMl: 80,
        effects: ['fizz'],
      },
      {
        key: 'precip',
        title: 'precipitate',
        item: 'beaker',
        liquid: 'water',
        volumeMl: 150,
        effects: ['precipitate'],
        precipitate: 'chalk',
      },
      // Starch test (Job B): iodine dropped into rice water, and the blue-black result.
      {
        key: 'iodine-drop',
        title: 'iodine into rice water',
        item: 'cup',
        liquid: 'chalk',
        volumeMl: 40,
        pouring: true,
        stream: 'iodine',
      },
      {
        key: 'starch-test',
        title: 'starch + iodine',
        item: 'cup',
        liquid: 'iodine_starch',
        volumeMl: 42,
      },
      { key: 'balloon-0', title: 'balloon 0%', item: 'balloon', fill: 0 },
      { key: 'balloon-50', title: 'balloon 50%', item: 'balloon', fill: 0.5 },
      { key: 'balloon-100', title: 'balloon 100%', item: 'balloon', fill: 1 },
      {
        key: 'target',
        title: 'drop target',
        item: 'cup',
        liquid: 'purple',
        volumeMl: 50,
        highlight: 'target',
      },
      {
        key: 'chosen',
        title: 'chosen',
        item: 'bottle',
        liquid: 'vinegar',
        volumeMl: 270,
        highlight: 'chosen',
      },
    ],
  },
  {
    id: 'motion',
    title: 'Wobbling and tipped (Job D)',
    cells: [
      { key: 'upright', title: 'standing', item: 'cup', liquid: 'purple', volumeMl: 50 },
      {
        key: 'wobble',
        title: 'wobbling',
        item: 'cup',
        liquid: 'purple',
        volumeMl: 50,
        tilt: WOBBLE_PEAK,
      },
      {
        key: 'tipped-cup',
        title: 'tipped cup',
        item: 'cup',
        liquid: 'purple',
        volumeMl: retainedMl('cup', 50),
        tilt: restTilt('cup', retainedMl('cup', 50)),
        spill: { liquid: 'purple', ml: 50 },
      },
      {
        key: 'tipped-bottle',
        title: 'tipped bottle',
        item: 'bottle',
        liquid: 'vinegar',
        volumeMl: retainedMl('bottle', 300),
        tilt: restTilt('bottle', retainedMl('bottle', 300)),
        spill: { liquid: 'vinegar', ml: 300 - retainedMl('bottle', 300) },
      },
    ],
  },
  {
    id: 'tipped',
    title: 'Tipped with liquid: nothing below the tray (§12)',
    cells: TIPPED_CELLS,
  },
  {
    id: 'tipped-low',
    title: 'Tipped with liquid, from a low side camera',
    cells: TIPPED_CELLS,
    camera: 'low',
  },
]
