// Every static translation key the Paper Mode screens use exists in English and Filipino,
// so a raw key such as "paper.paperChoice" can never reach the screen (P8-237).
import en from '@/i18n/locales/en.json'
import fil from '@/i18n/locales/fil.json'

const has = (tree: unknown, key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined),
      tree,
    ) !== undefined

const sources = import.meta.glob<string>(['./*.tsx', '!./*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

describe('Paper Mode translation keys', () => {
  it('finds the Paper Mode screens', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(0)
  })
  for (const [file, src] of Object.entries(sources))
    it(`${file} only uses keys that exist`, () => {
      const keys = [...src.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)].map((m) => m[1])
      for (const k of keys) {
        expect(has(en, k), `en: ${k}`).toBe(true)
        expect(has(fil, k), `fil: ${k}`).toBe(true)
      }
    })
})
