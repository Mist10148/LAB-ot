import { getLesson } from '@/content'
import { buildPayload, fitWithin, workArea } from './context'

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
      language: 'hil',
      hintLevel: 'balanced',
      question: 'Ngaa wala nagbag-o ang kolor?',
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
