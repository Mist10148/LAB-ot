// Every static translation key the Paper Mode screens use exists in English and Filipino,
// so a raw key such as "paper.paperChoice" can never reach the screen (P8-237).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import en from '@/i18n/locales/en.json'
import fil from '@/i18n/locales/fil.json'

const has = (tree: unknown, key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined),
      tree,
    ) !== undefined

describe('Paper Mode translation keys', () => {
  const dir = __dirname
  const files = readdirSync(dir).filter((f) => /\.tsx$/.test(f) && !/\.test\./.test(f))
  for (const f of files)
    it(`${f} only uses keys that exist`, () => {
      const src = readFileSync(join(dir, f), 'utf8')
      const keys = [...src.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)].map((m) => m[1])
      for (const k of keys) {
        expect(has(en, k), `en: ${k}`).toBe(true)
        expect(has(fil, k), `fil: ${k}`).toBe(true)
      }
    })
})
