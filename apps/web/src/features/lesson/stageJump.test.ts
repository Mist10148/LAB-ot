import { stageJump } from './usePlayer'

const steps = [
  { stage: 'prepare' },
  { stage: 'prepare' },
  { stage: 'predict' },
  { stage: 'do' },
  { stage: 'do' },
  { stage: 'observe' },
  { stage: 'explain' },
]

describe('stageJump (camera stage stepper)', () => {
  it('goes back to the first step of an earlier stage', () => {
    expect(stageJump(steps, 'prepare', 4)).toBe(0)
    expect(stageJump(steps, 'predict', 4)).toBe(2)
  })
  it('never moves forward, so no Check or safety step is skipped', () => {
    expect(stageJump(steps, 'observe', 3)).toBeNull()
    expect(stageJump(steps, 'explain', 0)).toBeNull()
  })
  it('stays put on the current stage and ignores stages the lesson lacks', () => {
    expect(stageJump(steps, 'do', 3)).toBeNull()
    expect(stageJump(steps, 'wrap-up', 6)).toBeNull()
  })
})
