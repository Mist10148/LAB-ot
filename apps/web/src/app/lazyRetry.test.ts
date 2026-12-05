import { lazyRetry } from './lazyRetry'

describe('lazyRetry', () => {
  beforeEach(() => sessionStorage.clear())

  it('returns the module and clears the reload marker', async () => {
    sessionStorage.setItem('sinag-chunk-reload', '1')
    await expect(lazyRetry(async () => 42)()).resolves.toBe(42)
    expect(sessionStorage.getItem('sinag-chunk-reload')).toBeNull()
  })

  it('throws instead of reloading when reload is off (B-111)', async () => {
    const err = new Error('chunk missing')
    await expect(lazyRetry(() => Promise.reject(err), { reload: false })()).rejects.toBe(err)
    expect(sessionStorage.getItem('sinag-chunk-reload')).toBeNull()
  })

  it('throws on the second failure after a reload', async () => {
    sessionStorage.setItem('sinag-chunk-reload', '1')
    const err = new Error('still missing')
    await expect(lazyRetry(() => Promise.reject(err))()).rejects.toBe(err)
  })
})
