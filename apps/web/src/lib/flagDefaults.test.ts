import { FLAG_DEFAULTS, flagDefines } from './flagDefaults'
import { flags } from './flags'

const SANDBOX = 'import.meta.env.VITE_FEATURE_SANDBOX'

describe('flagDefines: the build plugin (B-168)', () => {
  it('defines every known flag even when none is set, with its default', () => {
    const d = flagDefines({})
    for (const [k, v] of Object.entries(FLAG_DEFAULTS))
      expect(d[`import.meta.env.${k}`]).toBe(JSON.stringify(String(v)))
  })
  it('an unset or blank sandbox flag means on', () => {
    expect(flagDefines({})[SANDBOX]).toBe('"true"')
    expect(flagDefines({ VITE_FEATURE_SANDBOX: '  ' })[SANDBOX]).toBe('"true"')
  })
  it.each(['false', '0', 'off', 'no', 'FALSE'])('%j turns the sandbox off', (v) => {
    expect(flagDefines({ VITE_FEATURE_SANDBOX: v })[SANDBOX]).toBe('"false"')
  })
  it.each(['true', 'TRUE', '1', 'on'])('%j keeps it on', (v) => {
    expect(flagDefines({ VITE_FEATURE_SANDBOX: v })[SANDBOX]).toBe('"true"')
  })
  it('Paper Mode is on when unset (P8-331)', () => {
    expect(flagDefines({})['import.meta.env.VITE_FEATURE_PAPER_MODE']).toBe('"true"')
  })
  it('passes an unknown flag through only when it is set', () => {
    expect(flagDefines({ VITE_FEATURE_NEW: 'yes' })['import.meta.env.VITE_FEATURE_NEW']).toBe(
      '"true"',
    )
    expect('import.meta.env.VITE_FEATURE_NEW' in flagDefines({ VITE_FEATURE_NEW: '' })).toBe(false)
  })
})

describe('flags in the app', () => {
  it('the router and lib/flags.ts agree: the sandbox is on in a default build', () => {
    // Vitest runs with the same plugin, so this is what the router compares.
    expect(import.meta.env.VITE_FEATURE_SANDBOX).toBe('true')
    expect(flags.sandbox).toBe(true)
  })
})
