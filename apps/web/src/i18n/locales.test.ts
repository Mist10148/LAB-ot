import en from './locales/en.json'
import fil from './locales/fil.json'

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v as object, `${prefix}${k}.`) : [`${prefix}${k}`],
  )
}

describe('locale files', () => {
  const base = keys(en).sort()
  it('fil has exactly the same keys as en', () => {
    expect(keys(fil).sort()).toEqual(base)
  })
})
