import { describe, expect, it } from 'vitest'
import { labBook, lessons } from '@/content'
import { labBookFrom, lessonTools, newlyFound } from './unlock'

const content = { lessons, tools: labBook.tools }
const session = (
  lessonId: string,
  mode: 'virtual' | 'full_kit' | 'improvised',
  status: 'in_progress' | 'completed',
  at: number,
) => ({
  id: `${lessonId}-${at}`,
  lessonId,
  mode,
  status,
  startedAt: at,
  completedAt: status === 'completed' ? at + 100 : null,
})
const tool = (v: ReturnType<typeof labBookFrom>, id: string) => v.tools.find((t) => t.id === id)!
const lesson = (v: ReturnType<typeof labBookFrom>, id: string) =>
  v.lessons.find((l) => l.lessonId === id)!

describe('lessonTools', () => {
  it('lists the bench items a lesson’s virtual bench uses', () => {
    const red = lessons.find((l) => l.id === 'red-cabbage-ph')!
    expect([...lessonTools(red)].sort()).toEqual(['bottle', 'cup', 'jar'])
    const magnets = lessons.find((l) => l.id === 'magnet-properties')!
    expect(lessonTools(magnets).size).toBe(0)
  })
})

describe('labBookFrom (P8-188)', () => {
  it('nothing done: every lesson new, every tool locked with a hint', () => {
    const v = labBookFrom([], [], content, new Map())
    expect(v.lessons.every((l) => l.progress === 'new')).toBe(true)
    expect(v.tools.every((t) => !t.found)).toBe(true)
    expect(tool(v, 'dropper').usedIn).toEqual(['starch-iodine-test'])
    expect(tool(v, 'beaker')).toMatchObject({ usedIn: [], scannable: true })
  })
  it('a finished virtual lesson is done and unlocks the tools on its bench', () => {
    const v = labBookFrom(
      [session('red-cabbage-ph', 'virtual', 'completed', 10)],
      [],
      content,
      new Map(),
    )
    expect(lesson(v, 'red-cabbage-ph')).toMatchObject({
      progress: 'done',
      at: 110,
      modes: ['virtual'],
    })
    for (const id of ['cup', 'bottle', 'jar'])
      expect(tool(v, id)).toMatchObject({ found: true, how: ['virtual'], at: 10 })
    expect(tool(v, 'balloon').found).toBe(false)
  })
  it('a started lesson is started; a real-kit lesson does not unlock virtual bench tools', () => {
    const v = labBookFrom(
      [session('baking-soda-balloon', 'full_kit', 'in_progress', 5)],
      [],
      content,
      new Map(),
    )
    expect(lesson(v, 'baking-soda-balloon')).toMatchObject({ progress: 'started', at: 5 })
    expect(tool(v, 'balloon').found).toBe(false)
  })
  it('a material found for real unlocks its tool', () => {
    const v = labBookFrom([], [], content, new Map([['balloon', 42]]))
    expect(tool(v, 'balloon')).toMatchObject({ found: true, how: ['real'], at: 42 })
  })
  it('containers put on the bench from a scan unlock their tools', () => {
    const v = labBookFrom(
      [],
      [
        {
          type: 'material_detected',
          clientTs: 7,
          payload: { source: 'scan', bench: true, itemId: 'beaker', count: 3 },
        },
        // A plain detection is not a bench add.
        {
          type: 'material_detected',
          clientTs: 8,
          payload: { materialId: 'bottle', source: 'detected' },
        },
      ],
      content,
      new Map(),
    )
    expect(tool(v, 'beaker')).toMatchObject({ found: true, how: ['scan'], at: 7 })
    expect(tool(v, 'bottle').found).toBe(false)
  })
  it('keeps the first time and every way a tool was found', () => {
    const v = labBookFrom(
      [session('red-cabbage-ph', 'virtual', 'in_progress', 50)],
      [],
      content,
      new Map([['container_clear', 20]]),
    )
    expect(tool(v, 'cup')).toMatchObject({ at: 20, how: ['virtual', 'real'] })
  })
})

describe('newlyFound', () => {
  it('names what is new since the last view, and nothing on the first', () => {
    const before = labBookFrom([], [], content, new Map())
    const after = labBookFrom(
      [session('red-cabbage-ph', 'virtual', 'completed', 1)],
      [],
      content,
      new Map(),
    )
    expect(newlyFound(null, after)).toEqual({ lessons: [], tools: [] })
    const n = newlyFound(before, after)
    expect(n.lessons).toEqual(['red-cabbage-ph'])
    expect(n.tools.sort()).toEqual(['bottle', 'cup', 'jar'])
    expect(newlyFound(after, after)).toEqual({ lessons: [], tools: [] })
  })
})
