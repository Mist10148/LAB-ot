/**
 * The example drawing for each item type (BENCH-ART §11): the style lock-in made from
 * the catalog before the benches were rebuilt. `npm run bench:examples` writes them to
 * docs/images/bench/examples/.
 */
import cabbage from '../../../../../lessons/red-cabbage-ph/lesson.json'
import type { ColorBand } from '@/content/types'
import { CATALOG, type ItemId } from './catalog'
import { drawingSvg, drawItem } from './draw2d'
import { liquidTable } from './liquids'

const table = liquidTable({ colorTable: cabbage.colorTable as ColorBand[] })
const liquid = (state: string, volumeMl: number) => ({ state: table.get(state)!, volumeMl })

/** Item, file name, label and contents of each example. */
const EXAMPLES: {
  item: ItemId
  file: string
  label: string
  opts: Parameters<typeof drawItem>[1]
}[] = [
  {
    item: 'cup',
    file: 'cup',
    label: 'A · pink-red',
    opts: { scale: 1.6, id: 'cup', liquid: liquid('red_pink', 50) },
  },
  {
    item: 'jar',
    file: 'jar',
    label: 'Water',
    opts: { scale: 1.6, id: 'jar', liquid: liquid('water', 160) },
  },
  {
    item: 'bottle',
    file: 'bottle',
    label: 'Vinegar',
    opts: { scale: 1.1, id: 'bottle', liquid: liquid('vinegar', 300) },
  },
  { item: 'spoon', file: 'spoon', label: 'Spoon', opts: { scale: 1.6, id: 'spoon' } },
  { item: 'funnel', file: 'funnel', label: 'Funnel', opts: { scale: 1.6, id: 'funnel' } },
  { item: 'dropper', file: 'dropper', label: 'Dropper', opts: { scale: 1.6, id: 'dropper' } },
  {
    item: 'balloon',
    file: 'balloon',
    label: 'Balloon',
    opts: { scale: 1.4, id: 'balloon', fill: 0.6 },
  },
  {
    item: 'beaker',
    file: 'beaker',
    label: 'Blue',
    opts: { scale: 1.6, id: 'beaker', liquid: liquid('blue', 150) },
  },
  {
    item: 'flask',
    file: 'flask',
    label: 'Green',
    opts: { scale: 1.3, id: 'flask', liquid: liquid('green', 120) },
  },
  {
    item: 'testTube',
    file: 'test-tube',
    label: 'Yellow',
    opts: { scale: 1.6, id: 'tube', liquid: liquid('yellow', 12) },
  },
]

export function exampleSvgs(): Record<string, string> {
  return Object.fromEntries(
    EXAMPLES.map((e) => [e.file, drawingSvg(drawItem(CATALOG[e.item], e.opts), 14, e.label)]),
  )
}
