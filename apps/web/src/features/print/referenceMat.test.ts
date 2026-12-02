import { describe, expect, it } from 'vitest'
import { getLesson } from '@/content'
import { cupCentres, referenceMatSvg } from './referenceMat'

const lesson = getLesson('red-cabbage-ph')!
const guide = lesson.colorGuide!

describe('reference mat', () => {
  it('places one cup circle per colour-guide region, left to right and inside the page', () => {
    const cs = cupCentres(guide)
    expect(cs.map((c) => c.label)).toEqual(['A', 'B', 'C', 'D', 'E'])
    for (let i = 1; i < cs.length; i++) expect(cs[i].cx).toBeGreaterThan(cs[i - 1].cx)
    expect(cs[0].cx - 19).toBeGreaterThan(12)
    expect(cs.at(-1)!.cx + 19).toBeLessThan(297 - 12)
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
  })
})
