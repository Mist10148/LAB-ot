import { radioKeyTarget } from './radioKeys'

describe('radioKeyTarget (P8-160)', () => {
  it('moves with the arrows and wraps', () => {
    expect(radioKeyTarget('ArrowDown', 0, 3)).toBe(1)
    expect(radioKeyTarget('ArrowRight', 2, 3)).toBe(0)
    expect(radioKeyTarget('ArrowUp', 0, 3)).toBe(2)
    expect(radioKeyTarget('ArrowLeft', 1, 3)).toBe(0)
  })
  it('jumps with Home and End and ignores other keys', () => {
    expect(radioKeyTarget('Home', 2, 3)).toBe(0)
    expect(radioKeyTarget('End', 0, 3)).toBe(2)
    expect(radioKeyTarget('a', 0, 3)).toBe(-1)
    expect(radioKeyTarget('ArrowDown', 0, 0)).toBe(-1)
  })
})
