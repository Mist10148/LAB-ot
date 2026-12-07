import { FLAG_DEFAULTS, flagDefines } from './flagDefaults'

describe('flagDefines: the build plugin (B-168)', () => {
  it('defines every known flag even when none is set, with its default', () => {
    const d = flagDefines({})
    for (const [k, v] of Object.entries(FLAG_DEFAULTS))
      expect(d[`import.meta.env.${k}`]).toBe(JSON.stringify(String(v)))
  })
  it.each(['false', '0', 'off', 'no', 'FALSE'])('%j turns a flag off', (v) => {
    expect(flagDefines({ VITE_FEATURE_PHYSICS: v })['import.meta.env.VITE_FEATURE_PHYSICS']).toBe(
      '"false"',
    )
  })
  it('an unset default-on flag reaches the code as "true"', () => {
    expect(flagDefines({})['import.meta.env.VITE_FEATURE_PHYSICS']).toBe('"true"')
  })
  it('Paper Mode stays off when unset', () => {
    expect(flagDefines({})['import.meta.env.VITE_FEATURE_PAPER_MODE']).toBe('"false"')
  })
  it('passes an unknown flag through only when it is set', () => {
    expect(flagDefines({ VITE_FEATURE_NEW: 'yes' })['import.meta.env.VITE_FEATURE_NEW']).toBe(
      '"true"',
    )
    expect('import.meta.env.VITE_FEATURE_NEW' in flagDefines({ VITE_FEATURE_NEW: '' })).toBe(false)
  })
})
