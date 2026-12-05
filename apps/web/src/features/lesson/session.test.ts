import { applyReadings, emptyProgress, type PlayerProgress } from './session'

const reading = (label: string) => ({ label, uncertain: false, source: 'camera' as const })

describe('applyReadings (B-101)', () => {
  it('keeps the colour from before the step as the color_changed baseline', () => {
    let p: PlayerProgress = { ...emptyProgress(), colors: { A: reading('purple') } }
    // First Check in step s2 reads pink (fails on another rule).
    p = { ...p, ...applyReadings(p, { A: reading('pink') }, 's2') }
    expect(p.previousColors.A).toBe('purple')
    // Second Check in the same step reads pink again: the baseline is still purple.
    p = { ...p, ...applyReadings(p, { A: reading('pink') }, 's2') }
    expect(p.previousColors.A).toBe('purple')
    expect(p.colors.A.label).toBe('pink')
  })
  it('takes a new baseline in the next step', () => {
    let p: PlayerProgress = { ...emptyProgress(), colors: { A: reading('purple') } }
    p = { ...p, ...applyReadings(p, { A: reading('pink') }, 's2') }
    p = { ...p, ...applyReadings(p, { A: reading('green') }, 's3') }
    expect(p.previousColors.A).toBe('pink')
  })
  it('works for a region with no reading yet', () => {
    const p = emptyProgress()
    expect(applyReadings(p, { B: reading('blue') }, 's1').previousColors.B).toBeNull()
  })
})
