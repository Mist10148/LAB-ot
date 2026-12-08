import { describe, expect, it } from 'vitest'
import { getLesson, materialById } from '@/content'
import { isScannable, SHIPPED_LABELS } from '@/features/detection/shippedLabels'
import { containersSeen, contentsOptions, scanRoute } from './scanRoute'

const lesson = (id: string) => {
  const l = getLesson(id)
  if (!l) throw new Error(id)
  return l
}
const routeOf = (lessonId: string, materialId: string) => {
  const lm = lesson(lessonId).materials.find((m) => m.id === materialId)
  if (!lm) throw new Error(materialId)
  return scanRoute(lm, materialById, (c) => isScannable(c, SHIPPED_LABELS, false))
}

describe('shipped labels (P8-208)', () => {
  it('counts only classes the default pair really has', () => {
    expect(isScannable(['cup'], SHIPPED_LABELS, false)).toBe(true)
    expect(isScannable(['lab_beaker'], SHIPPED_LABELS, false)).toBe(true)
    expect(isScannable(['cup_clear', 'balloon', 'baking_soda'], SHIPPED_LABELS, false)).toBe(false)
    expect(isScannable([], SHIPPED_LABELS, false)).toBe(false)
  })
  it('trusts the named classes with a custom model', () => {
    expect(isScannable(['coin'], SHIPPED_LABELS, true)).toBe(true)
    expect(isScannable([], SHIPPED_LABELS, true)).toBe(false)
  })
})

describe('scan route per lesson material (P8-208 to P8-210)', () => {
  it('refraction: cup and phone light by camera, water by contents, pencil and coin by hand', () => {
    expect(routeOf('refraction-water', 'cup')).toBe('camera')
    expect(routeOf('refraction-water', 'bowl')).toBe('camera')
    expect(routeOf('refraction-water', 'flashlight')).toBe('camera') // or a phone light
    expect(routeOf('refraction-water', 'water')).toBe('contents')
    expect(routeOf('refraction-water', 'pencil')).toBe('hand')
    expect(routeOf('refraction-water', 'coin')).toBe('hand')
  })
  it('starch-iodine: every liquid is asked, never detected', () => {
    for (const m of lesson('starch-iodine-test').materials) {
      const r = routeOf('starch-iodine-test', m.id)
      const ids = m.materialIds
      if (ids.includes('container_clear') || ids.includes('spoon')) expect(r).toBe('camera')
      else expect(r).toBe('contents')
    }
  })
  it('magnets: magnet, clips, coins, foil and the plastic spoon are ticked by hand', () => {
    for (const id of ['magnet', 'clips', 'coins', 'foil', 'plastic-spoon'])
      expect(routeOf('magnet-properties', id)).toBe('hand')
  })
  it('separating mixtures: sand, salt and water are asked; cloth is ticked', () => {
    const l = lesson('separating-mixtures')
    const by = (mat: string) => l.materials.find((m) => m.materialIds.includes(mat))!.id
    expect(routeOf('separating-mixtures', by('sand'))).toBe('contents')
    expect(routeOf('separating-mixtures', by('salt'))).toBe('contents')
    expect(routeOf('separating-mixtures', by('water'))).toBe('contents')
    expect(routeOf('separating-mixtures', by('cloth'))).toBe('hand')
  })
})

describe('"What\'s in it?" (P8-209)', () => {
  it("offers only this lesson's liquids for a confirmed bottle, minus confirmed ones", () => {
    const l = lesson('starch-iodine-test')
    const ids = contentsOptions(l, 'bottle', materialById).map((m) => m.id)
    const iodine = l.materials.find((m) => m.materialIds.includes('povidone_iodine'))!.id
    expect(ids).toContain(iodine)
    expect(contentsOptions(l, 'bottle', materialById, [iodine]).map((m) => m.id)).not.toContain(
      iodine,
    )
  })
  it('asks about containers only when the lesson has something they can hold', () => {
    const l = lesson('magnet-properties')
    expect(containersSeen(l, ['cup', 'bottle', 'spoon'], materialById)).toEqual([])
    expect(containersSeen(lesson('red-cabbage-ph'), ['cup', 'spoon'], materialById)).toEqual([
      'cup',
    ])
  })
  it('never lists a material that is not in the lesson', () => {
    const l = lesson('refraction-water')
    for (const c of ['cup', 'bottle', 'bowl'])
      for (const m of contentsOptions(l, c, materialById))
        expect(l.materials.some((x) => x.id === m.id)).toBe(true)
  })
})
