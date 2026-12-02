import en from './locales/en.json'
import fil from './locales/fil.json'
import hil from './locales/hil.json'

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v as object, `${prefix}${k}.`) : [`${prefix}${k}`],
  )
}

describe('locale files', () => {
  const base = keys(en).sort()
  it.each([
    ['fil', fil],
    ['hil', hil],
  ])('%s has exactly the same keys as en', (_name, dict) => {
    expect(keys(dict).sort()).toEqual(base)
  })
})
