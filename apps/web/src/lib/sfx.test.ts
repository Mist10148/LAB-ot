import { pourSfx } from './sfx'

describe('pourSfx (P8-238)', () => {
  it('gives a spoon of sand or salt its own grain sound', () => {
    expect(pourSfx('spoon')).toBe('grain')
  })
  it('keeps the running-water sound for a poured liquid, drops and the default', () => {
    expect(pourSfx('pour')).toBe('pour')
    expect(pourSfx('drop')).toBe('pour')
    expect(pourSfx(undefined)).toBe('pour')
  })
})
