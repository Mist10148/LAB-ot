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

describe('createSession on the demo path (P8-212)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('skips the kit check, confirms the materials by hand and marks the session demo', async () => {
    const refraction = getLesson('refraction-water')!
    const s = await createSession(refraction, 'improvised', { ...owner, demo: true })
    expect(s.demo).toBe(true)
    expect(s.id.startsWith('demo-')).toBe(true)
    expect(needsKitCheck(s.mode, progressOf(s))).toBe(false)
    expect(progressOf(s).manual).toEqual(refraction.materials.map((m) => m.id))
    expect(s.currentStepId).toBe(refraction.demo!.steps[0])
  })

  it('starts the separating-mixtures bench pre-mixed in Virtual', async () => {
    const sep = getLesson('separating-mixtures')!
    const s = await createSession(sep, 'virtual', { ...owner, demo: true })
    const bench = progressOf(s).bench!
    expect(bench.cupA.state).toBe('salt_water')
    expect(bench.cupA.contents).toEqual({ water: 120, sand: 5, salt: 5 })
    expect(bench.cupB.contents).toEqual({})
  })

  it('ignores the demo flag for a mode the demo does not support', async () => {
    const s = await createSession(lesson, 'full_kit', { ...owner, demo: true })
    expect(s.demo).toBeUndefined()
    expect(needsKitCheck(s.mode, progressOf(s))).toBe(true)
  })
})
