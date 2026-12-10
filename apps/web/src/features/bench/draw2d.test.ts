import { CATALOG } from './catalog'
import { drawingSvg, drawItem } from './draw2d'
import { liquidTable } from './liquids'

const water = liquidTable().get('water')!

describe('2D drawing layers (P8-37, BENCH-ART §5)', () => {
  it('stacks shadow, back wall, liquid, meniscus, front wall, highlight, outline', () => {
    const d = drawItem(CATALOG.cup, { scale: 1, id: 'a', liquid: { state: water, volumeMl: 50 } })
    const order = d.layers.map((l) => l.role).filter((r) => r !== 'rim' && r !== 'glint')
    expect(order).toEqual(['shadow', 'back', 'liquid', 'meniscus', 'front', 'highlight', 'outline'])
  })

  it('shows no liquid in an empty item, and a hazy layer for a cloudy one', () => {
    const empty = drawItem(CATALOG.cup, { scale: 1, id: 'b' })
    expect(empty.layers.some((l) => l.role === 'liquid')).toBe(false)
    const soap = liquidTable().get('soapy_water')!
    const cloudy = drawItem(CATALOG.cup, {
      scale: 1,
      id: 'c',
      liquid: { state: soap, volumeMl: 80 },
    })
    expect(cloudy.layers.some((l) => l.role === 'haze')).toBe(true)
  })

  it('raises the liquid surface with the volume', () => {
    const surface = (ml: number) =>
      drawItem(CATALOG.cup, {
        scale: 1,
        id: 'd',
        liquid: { state: water, volumeMl: ml },
      }).layers.find((l) => l.role === 'meniscus')!.ellipse!.cy
    expect(surface(150)).toBeLessThan(surface(50)) // SVG y points down
  })

  it('scopes gradients and radial fades to the item id', () => {
    const d = drawItem(CATALOG.beaker, {
      scale: 1,
      id: 'xyz',
      liquid: { state: water, volumeMl: 100 },
    })
    for (const g of d.gradients) expect(g.id.startsWith('xyz-')).toBe(true)
    for (const r of d.radials) expect(r.id.startsWith('xyz-')).toBe(true)
    // The shadow fades with a gradient: no SVG filter in the drawing (frame rate).
    expect(drawingSvg(d)).not.toContain('<filter')
    expect(drawingSvg(d)).toContain('url(#xyz-liquid)')
  })

  it('outlines a drop target in sun yellow, thicker', () => {
    const d = drawItem(CATALOG.cup, { scale: 1, id: 'e', highlight: 'target' })
    const outline = d.layers.find((l) => l.role === 'outline')!
    expect(outline.stroke).toContain('--color-sun-500')
    expect(outline.strokeWidth).toBeGreaterThan(2.5)
  })
})

describe('model detail in 2D (P8-57)', () => {
  const roles = (detail?: 'low' | 'mid' | 'high') =>
    drawItem(CATALOG.beaker, { scale: 1, id: 't', detail }).layers.map((l) => l.role)
  it('Low-poly is the drawing as before', () => {
    expect(roles('low')).toEqual(roles(undefined))
    expect(roles('low')).not.toContain('wall')
  })
  it('Mid-poly adds the wall thickness; High-poly the reflection and refraction band', () => {
    expect(roles('mid')).toContain('wall')
    expect(roles('mid')).not.toContain('streak')
    expect(roles('high')).toContain('wall')
    expect(roles('high').filter((r) => r === 'streak')).toHaveLength(2)
  })
  it('uses no SVG filters at any detail, the shadow included (frame rate)', () => {
    for (const detail of ['low', 'mid', 'high'] as const) {
      const d = drawItem(CATALOG.beaker, { scale: 1, id: 't', detail })
      expect(drawingSvg(d)).not.toContain('<filter')
    }
  })
})
