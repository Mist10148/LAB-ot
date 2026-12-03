import en from './locales/en.json'
import fil from './locales/fil.json'
import materials from '../../../../lessons/materials.json'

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

describe('material categories', () => {
  it('every category used in materials.json has a heading in the picker', () => {
    const cats = new Set(materials.materials.map((m: { category: string }) => m.category))
    for (const c of cats) expect(en.materials).toHaveProperty(`category_${c}`)
  })
})
