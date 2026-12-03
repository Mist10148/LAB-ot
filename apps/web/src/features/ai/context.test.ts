import { getLesson } from '@/content'
import { buildPayload, fitWithin, guideArea, workArea } from './context'

describe('workArea', () => {
  it('returns the full frame when nothing is detected', () => {
    expect(workArea([], 640, 480)).toEqual({ x1: 0, y1: 0, x2: 640, y2: 480 })
  })
  it('unions boxes with a margin and clamps to the frame', () => {
    const a = workArea(
      [
        { x1: 100, y1: 100, x2: 200, y2: 200 },
        { x1: 300, y1: 150, x2: 400, y2: 300 },
      ],
      640,
      480,
      0.1,
    )
    expect(a).toEqual({ x1: 70, y1: 80, x2: 430, y2: 320 })
  })
})

describe('fitWithin', () => {
  it('downscales the longest side to 768', () => {
    expect(fitWithin(1280, 720)).toEqual({ w: 768, h: 432 })
    expect(fitWithin(400, 300)).toEqual({ w: 400, h: 300 })
  })
})

describe('buildPayload', () => {
  it('contains no answer keys, names or people and caps history', () => {
    const lesson = getLesson('red-cabbage-ph')!
    const step = lesson.stages[2].steps[0]
    const p = buildPayload({
      lesson,
      step,
      mode: 'improvised',
      language: 'fil',
      hintLevel: 'balanced',
      question: 'Bakit hindi nagbago ang kulay?',
      confirmed: new Map([
        ['cup', 5],
        ['person', 2],
      ]),
      virtual: [],
      failed: [],
      colors: { cupA: { label: 'purple' } },
      hintsUsed: 0,
      history: Array.from({ length: 10 }, (_, i) => ({ role: 'user' as const, text: String(i) })),
    })
    expect(p.detectedObjects).toEqual([{ class: 'cup', count: 5 }])
    expect(p.history).toHaveLength(6)
    const json = JSON.stringify(p)
    expect(json).not.toContain('"answer"')
    expect(json).not.toContain('groupName')
  })
})

describe('guideArea', () => {
  it('merges the colour-guide rects into one pixel box', () => {
    const a = guideArea(
      [
        { x: 0.1, y: 0.1, w: 0.2, h: 0.2 },
        { x: 0.5, y: 0.5, w: 0.2, h: 0.2 },
      ],
      1000,
      1000,
    )!
    expect(a.x1).toBeLessThan(100)
    expect(a.x2).toBeGreaterThan(700)
    expect(a.x2).toBeLessThanOrEqual(1000)
  })

  it('returns null without a guide (no full-frame fallback)', () => {
    expect(guideArea([], 640, 480)).toBeNull()
  })
})
