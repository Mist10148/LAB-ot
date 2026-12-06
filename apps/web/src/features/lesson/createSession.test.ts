// P5-10: Full Kit sessions start with the materials check and without virtual fill;
// sessions saved before the check existed keep starting as before.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getLesson } from '@/content'
import { needsKitCheck } from './kitGate'
import { createSession, emptyProgress, type PlayerProgress } from './session'

vi.mock('@/lib/db', async (orig) => ({
  ...(await orig<typeof import('@/lib/db')>()),
  saveSession: vi.fn(async () => {}),
  recordEvent: vi.fn(async () => {}),
}))

const lesson = getLesson('red-cabbage-ph')!
const owner = { groupName: 'G', classCode: '' }
const progressOf = (s: { state: unknown }) => s.state as PlayerProgress

describe('createSession and the Full Kit check', () => {
  beforeEach(() => vi.clearAllMocks())

  it('starts Full Kit with the check pending and nothing virtual', async () => {
    const s = await createSession(lesson, 'full_kit', owner)
    expect(progressOf(s).kitReady).toBe(false)
    expect(progressOf(s).virtual).toEqual([])
    expect(needsKitCheck(s.mode, progressOf(s))).toBe(true)
  })

  it('starts Improvised with its own preparation check, and Virtual without one', async () => {
    const imp = await createSession(lesson, 'improvised', owner)
    const vir = await createSession(lesson, 'virtual', owner)
    expect(needsKitCheck(imp.mode, progressOf(imp))).toBe(true)
    expect(progressOf(imp).virtual).toEqual([])
    expect(needsKitCheck(vir.mode, progressOf(vir))).toBe(false)
    expect(progressOf(vir).virtual.length).toBe(lesson.materials.length)
  })

  it('keeps Full Kit and Improvised sessions saved before the check loading as before', () => {
    const restored = { ...emptyProgress(), ...{ stepIndex: 3, manual: [] } }
    expect(needsKitCheck('full_kit', restored)).toBe(false)
    expect(needsKitCheck('improvised', restored)).toBe(false)
    expect(needsKitCheck('full_kit', { ...restored, kitReady: true })).toBe(false)
  })
})
