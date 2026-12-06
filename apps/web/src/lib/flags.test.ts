import { parseFlag } from './flags'

describe('parseFlag (B-157)', () => {
  it('keeps the default when unset or blank', () => {
    expect(parseFlag(undefined, true)).toBe(true)
    expect(parseFlag('', false)).toBe(false)
    expect(parseFlag('  ', true)).toBe(true)
  })
  it.each(['true', 'TRUE', 'True', '1', 'yes', 'on', ' true '])('turns on for %j', (v) => {
    expect(parseFlag(v, false)).toBe(true)
  })
  it.each(['false', '0', 'no', 'off', 'nope'])('turns off for %j', (v) => {
    expect(parseFlag(v, true)).toBe(false)
  })
})
