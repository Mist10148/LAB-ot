import { helperAddress } from './useSharedRoom'

describe('local helper addresses', () => {
  it('accepts only literal private IPv4 HTTP origins', () => {
    expect(helperAddress('192.168.1.9:43871')).toBe('http://192.168.1.9:43871')
    expect(helperAddress('http://10.2.3.4')).toBe('http://10.2.3.4')
    expect(helperAddress('169.254.20.10:43871')).toBe('http://169.254.20.10:43871')
    for (const address of [
      'https://example.com',
      'http://example.com',
      'http://8.8.8.8',
      'http://192.168.1.9/path',
      'http://user:pass@192.168.1.9',
    ]) {
      expect(() => helperAddress(address)).toThrow()
    }
  })
})
