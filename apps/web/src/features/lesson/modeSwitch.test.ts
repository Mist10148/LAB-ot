// P5-11: an open session continues in another permitted mode, keeping its progress.
import { getLesson } from '@/content'
import { needsKitCheck } from './kitGate'
import { availableModes, switchTargets } from './modes'
import { emptyProgress, progressForMode, type PlayerProgress } from './session'

const lesson = getLesson('red-cabbage-ph')!

const midLesson = (): PlayerProgress => ({
  ...emptyProgress(),
  stepIndex: 4,
  kitReady: false,
  manual: ['cups', 'extract'],
  rejected: ['calamansi'],
  acknowledged: ['no-taste'],
  selfReports: ['labelled'],
  completedSteps: ['prep-cups'],
  predictions: { 'pred-vinegar': 'pink' },
  colors: { A: { label: 'purple', uncertain: false } },
  reflections: { r1: 'because' },
  bench: { A: { ml: 10 } } as unknown as PlayerProgress['bench'],
})

describe('progressForMode', () => {
  it('keeps everything the group did when moving to Improvised, with its check still pending', () => {
    const before = midLesson()
    const after = progressForMode(lesson, before, 'improvised')
    expect(after).toEqual(before)
    expect(after).not.toBe(before)
    expect(needsKitCheck('improvised', after)).toBe(true)
  })

  it('never asks again for a check that was already done', () => {
    const done = { ...midLesson(), kitReady: true }
    expect(needsKitCheck('improvised', progressForMode(lesson, done, 'improvised'))).toBe(false)
  })

  it('drops the check when moving to Virtual', () => {
    expect(progressForMode(lesson, midLesson(), 'virtual').kitReady).toBeUndefined()
  })

  it('fills every material virtually when moving to Virtual, keeping the rest', () => {
    const after = progressForMode(lesson, midLesson(), 'virtual')
    expect(after.virtual.sort()).toEqual(lesson.materials.map((m) => m.id).sort())
    expect(after.stepIndex).toBe(4)
    expect(after.manual).toEqual(['cups', 'extract'])
    expect(after.rejected).toEqual(['calamansi'])
    expect(after.acknowledged).toEqual(['no-taste'])
    expect(after.predictions).toEqual({ 'pred-vinegar': 'pink' })
    expect(after.bench).toEqual(midLesson().bench)
  })
})

describe('switchTargets', () => {
  it('offers the other permitted modes, never the current one or Full Kit', () => {
    const all = availableModes(lesson, { camera: true })
    expect(switchTargets('full_kit', all)).toEqual(['improvised', 'virtual'])
    expect(switchTargets('improvised', all)).toEqual(['virtual'])
  })

  it('respects the teacher assignment', () => {
    const allowed = availableModes(lesson, { camera: true, allowed: ['full_kit', 'virtual'] })
    expect(switchTargets('full_kit', allowed)).toEqual(['virtual'])
  })

  it('leaves out modes the lesson does not support', () => {
    const noVirtual = getLesson('separating-mixtures')!
    expect(noVirtual.modes).not.toContain('virtual')
    expect(switchTargets('full_kit', availableModes(noVirtual, { camera: true }))).toEqual([
      'improvised',
    ])
  })

  it('offers Improvised only Virtual, and only when lesson and teacher allow it', () => {
    expect(switchTargets('improvised', availableModes(lesson, { camera: true }))).toEqual([
      'virtual',
    ])
    expect(
      switchTargets(
        'improvised',
        availableModes(lesson, { camera: true, allowed: ['improvised'] }),
      ),
    ).toEqual([])
    const noVirtual = getLesson('separating-mixtures')!
    expect(switchTargets('improvised', availableModes(noVirtual, { camera: true }))).toEqual([])
  })

  it('has nothing to offer when the teacher allows only Full Kit', () => {
    const allowed = availableModes(lesson, { camera: true, allowed: ['full_kit'] })
    expect(switchTargets('full_kit', allowed)).toEqual([])
  })
})
