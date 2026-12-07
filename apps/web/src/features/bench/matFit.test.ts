import { describe, expect, it } from 'vitest'
import { lessons } from '@/content'
import { MAT, matParts } from '@/features/print/matLayout'
import type { ItemId } from './catalog'
import { layoutBench } from './layout'
import { fitBenchToMat, MARKER_CLEAR, MIN_MAT_SCALE, onPaper } from './matFit'

/** Every lesson that has a bench, with all its sources on the bench at once (the worst case). */
const benches = lessons
  .filter((l) => l.virtual)
  .map((l) => {
    const v = l.virtual!
    const layout = layoutBench(
      Object.entries(v.vessels).map(([id, x]) => ({
        id,
        item: x.item as ItemId,
        balloon: x.balloon,
      })),
      Object.entries(v.sources).map(([id, s]) => ({
        id,
        item: s.item as ItemId,
        from: s.from,
        action: s.action,
      })),
    )
    return { lesson: l, layout, fit: fitBenchToMat(layout, l.colorGuide) }
  })

const overlaps = (a: { x: number; y: number; r: number }, b: { x: number; y: number; r: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 0.01

describe('mat fit (Job A)', () => {
  it('covers at least the red cabbage and balloon lessons', () => {
    const ids = benches.map((b) => b.lesson.id)
    expect(ids).toContain('red-cabbage-ph')
    expect(ids).toContain('baking-soda-balloon')
  })

  for (const { lesson, layout, fit } of benches) {
    describe(lesson.id, () => {
      const paper = fit.layout.items.map((i) => ({
        ...i,
        ...onPaper(i, fit.scale),
        r: i.r * fit.scale,
      }))

      it('fits every item inside the A4 mat', () => {
        for (const p of paper) {
          expect(p.x - p.r).toBeGreaterThanOrEqual(0)
          expect(p.x + p.r).toBeLessThanOrEqual(MAT.page.w)
          expect(p.y - p.r).toBeGreaterThanOrEqual(0)
          expect(p.y + p.r).toBeLessThanOrEqual(MAT.page.h)
        }
      })

      it('never draws the bench below half size, nor above real size', () => {
        expect(fit.scale).toBeGreaterThanOrEqual(MIN_MAT_SCALE)
        expect(fit.scale).toBeLessThanOrEqual(1)
      })

      it('keeps items from overlapping each other', () => {
        for (let i = 0; i < paper.length; i++)
          for (let j = i + 1; j < paper.length; j++)
            expect(overlaps(paper[i], paper[j]), `${paper[i].id} / ${paper[j].id}`).toBe(false)
      })

      it('keeps sources off the corner markers', () => {
        for (const s of paper.filter((p) => p.kind === 'source')) {
          expect(s.x - s.r).toBeGreaterThanOrEqual(MARKER_CLEAR - 0.01)
          expect(s.x + s.r).toBeLessThanOrEqual(MAT.page.w - MARKER_CLEAR + 0.01)
        }
      })

      it('keeps every item, its order and its real size', () => {
        expect(fit.layout.items.map((i) => [i.id, i.kind, i.item, i.r])).toEqual(
          layout.items.map((i) => [i.id, i.kind, i.item, i.r]),
        )
      })

      if (lesson.colorGuide) {
        it('stands each cup on its printed circle (within 1 mm)', () => {
          for (const c of matParts(lesson.colorGuide!).cups) {
            const p = paper.find((i) => i.id === c.id)
            expect(p, c.id).toBeDefined()
            expect(Math.abs(p!.x - c.cx)).toBeLessThan(1)
            expect(Math.abs(p!.y - c.cy)).toBeLessThan(1)
          }
        })
      }
    })
  }

  it('keeps a bench that already fits at real size', () => {
    const layout = layoutBench([{ id: 'A', item: 'testTube' }], [{ id: 's', item: 'dropper' }])
    expect(fitBenchToMat(layout).scale).toBe(1)
  })

  it('keeps the lesson-wide scale when a step has fewer sources', () => {
    const red = benches.find((b) => b.lesson.id === 'red-cabbage-ph')!
    const step = layoutBench(
      ['cupA', 'cupB', 'cupC', 'cupD', 'cupE'].map((id) => ({ id, item: 'cup' as const })),
      [{ id: 'extract', item: 'jar' }],
    )
    const fit = fitBenchToMat(step, red.lesson.colorGuide, red.fit.scale)
    expect(fit.scale).toBe(red.fit.scale)
    const a = fit.layout.items.find((i) => i.id === 'cupA')!
    const c = matParts(red.lesson.colorGuide!).cups[0]
    expect(Math.abs(onPaper(a, fit.scale).x - c.cx)).toBeLessThan(1)
  })

  it('never goes below half size, even for a bench far too wide', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, item: 'cup' as const }))
    expect(fitBenchToMat(layoutBench(many, [])).scale).toBe(MIN_MAT_SCALE)
  })
})
