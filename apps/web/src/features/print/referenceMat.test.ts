import { describe, expect, it } from 'vitest'
import { getLesson } from '@/content'
import { arMatSvg, cupCentres, referenceMatSvg } from './referenceMat'

const lesson = getLesson('red-cabbage-ph')!
const guide = lesson.colorGuide!

describe('reference mat', () => {
  it('prints the same four tracking markers on a plain lesson-specific AR mat', () => {
    const svg = arMatSvg({
      title: 'Balloon <test>',
      cornerHint: 'Keep corners visible',
      footer: 'A4',
    })
    expect(svg).toContain('width="297mm" height="210mm"')
    expect(svg).toContain('Balloon &lt;test&gt;')
    for (const id of [4, 5, 6, 7]) expect(svg).toContain(`data-id="${id}"`)
    expect(svg).not.toContain('<circle ')
  })
  it('places one cup circle per colour-guide region, left to right and inside the page', () => {
    const cs = cupCentres(guide)
    expect(cs.map((c) => c.label)).toEqual(['A', 'B', 'C', 'D', 'E'])
    for (let i = 1; i < cs.length; i++) expect(cs[i].cx).toBeGreaterThan(cs[i - 1].cx)
    expect(cs[0].cx - 17).toBeGreaterThan(5)
    expect(cs.at(-1)!.cx + 17).toBeLessThan(297 - 5)
  })

  it('renders A4 landscape SVG with the colour chart and escapes text', () => {
    const svg = referenceMatSvg(guide, {
      title: 'Cabbage <test> & co',
      lessonId: lesson.id,
      cupHint: 'Put each cup on its letter',
      cornerHint: 'Fit the corners',
      bands: (lesson.colorTable ?? []).map((band) => ({ band, name: band.label })),
    })
    expect(svg).toContain('width="297mm" height="210mm"')
    expect(svg).toContain('Cabbage &lt;test&gt; &amp; co')
    expect((svg.match(/<circle /g) ?? []).length).toBe(5)
    expect((svg.match(/pH /g) ?? []).length).toBe(lesson.colorTable!.length)
    // Four ArUco corner markers (P2-12).
    expect((svg.match(/class="marker"/g) ?? []).length).toBe(4)
    for (const id of [4, 5, 6, 7]) expect(svg).toContain(`data-id="${id}"`)
  })

  it('keeps the white strip plain: nothing is drawn inside the area the camera samples', () => {
    const svg = referenceMatSvg(guide, {
      title: 'T',
      lessonId: lesson.id,
      cupHint: 'c',
      cornerHint: 'k',
    })
    // Strip: the colour guide's white rect on the mat. Nothing else may start inside it.
    const s = { x0: guide.white.x * 297, y0: guide.white.y * 210 }
    const s1 = { x: s.x0 + guide.white.w * 297, y: s.y0 + guide.white.h * 210 }
    const inStrip = [...svg.matchAll(/<(rect|text) x="([\d.]+)" y="([\d.]+)"/g)].filter(
      ([, , x, y]) => +x > s.x0 && +x < s1.x && +y > s.y0 && +y < s1.y,
    )
    expect(inStrip).toEqual([])
  })
})
