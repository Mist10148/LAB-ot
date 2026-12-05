// Lesson builder v0 (P7-16): validation, ids, import/export and storage.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { getLesson, lessons } from '@/content'
import {
  addMaterial,
  checkLesson,
  customId,
  deleteCustomLesson,
  duplicateLesson,
  exportJson,
  loadCustomLessons,
  materialErrors,
  materialUsedBy,
  parseImport,
  removeMaterial,
  saveCustomLesson,
  setText,
} from './custom'

const base = getLesson('red-cabbage-ph')!

describe('lesson builder', () => {
  it('accepts every bundled lesson', () => {
    for (const l of lessons) expect(checkLesson(l).ok, l.id).toBe(true)
  })
  it('rejects a lesson that breaks the schema', () => {
    const r = checkLesson({ ...base, title: 42 })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toContain('/title')
  })
  it('rejects duplicate step ids', () => {
    const copy = structuredClone(base)
    copy.stages[0].steps.push({ ...copy.stages[0].steps[0] })
    const r = checkLesson(copy)
    expect(r.ok).toBe(false)
  })
  it('makes free custom ids that never clash with bundled lessons', () => {
    expect(customId('red-cabbage-ph', new Set())).toBe('custom-red-cabbage-ph')
    expect(customId('red-cabbage-ph', new Set(['custom-red-cabbage-ph']))).toBe(
      'custom-red-cabbage-ph-2',
    )
    expect(customId('My Lesson!', new Set())).toBe('custom-my-lesson')
  })
  it('duplicates as a valid, separate copy', () => {
    const copy = duplicateLesson(base, new Set())
    expect(copy.id).toBe('custom-red-cabbage-ph')
    expect(copy.title.en).toMatch(/\(copy\)$/)
    expect(base.title.en).not.toMatch(/copy/)
    expect(checkLesson(copy).ok).toBe(true)
  })
  it('round-trips through export and import, renaming bundled ids', () => {
    const r = parseImport(exportJson(base), new Set())
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.lesson.id).toBe('custom-red-cabbage-ph')
    expect(parseImport('{nope', new Set()).ok).toBe(false)
  })
  it('B-40: importing a custom lesson whose id is already saved gets a new id', () => {
    const copy = duplicateLesson(base, new Set())
    const r = parseImport(exportJson(copy), new Set([copy.id]))
    expect(r.ok && r.lesson.id).toBe(`${copy.id}-2`)
  })
  it('sets and clears translations, keeping English', () => {
    expect(setText({ en: 'a', fil: 'b' }, 'fil', '')).toEqual({ en: 'a' })
    expect(setText({ en: 'a' }, 'fil', 'c')).toEqual({ en: 'a', fil: 'c' })
    expect(setText({ en: 'a' }, 'en', '')).toEqual({ en: '' })
  })
  it('saves custom lessons into the registry and removes them', async () => {
    const copy = duplicateLesson(base, new Set())
    await saveCustomLesson(copy, base.id)
    expect(getLesson(copy.id)?.title.en).toBe(copy.title.en)
    expect((await loadCustomLessons()).map((l) => l.id)).toEqual([copy.id])
    await deleteCustomLesson(copy.id)
    expect(getLesson(copy.id)).toBeUndefined()
    await expect(saveCustomLesson(base, null)).rejects.toThrow()
  })
})

describe('material editing (P7-16)', () => {
  it('adds a library item as an optional material with a free id', () => {
    const l = structuredClone(base)
    const m = addMaterial(l, 'vinegar')!
    expect(m).toMatchObject({
      id: 'vinegar',
      materialIds: ['vinegar'],
      quantity: 1,
      required: false,
    })
    expect(addMaterial(l, 'vinegar')!.id).toBe('vinegar-2')
    expect(addMaterial(l, 'not-a-thing')).toBeNull()
    expect(checkLesson(l).ok).toBe(true)
  })

  it('removes an unused material but never one a step checks for', () => {
    const l = structuredClone(base)
    expect(materialUsedBy(l, 'acid1')).toContain('do-a')
    expect(removeMaterial(l, 'acid1')).toBe(false)
    addMaterial(l, 'salt')
    expect(removeMaterial(l, 'salt')).toBe(true)
    expect(l.materials.some((m) => m.id === 'salt')).toBe(false)
  })

  it('rejects bad amounts, unknown items and dangling references', () => {
    const l = structuredClone(base)
    l.materials[0].quantity = 0
    l.materials[1].materialIds = ['unicorn']
    l.stages[0].steps[0].materials = ['ghost']
    const errors = materialErrors(l)
    expect(errors.some((e) => e.includes('amount from 1'))).toBe(true)
    expect(errors.some((e) => e.includes('unknown item "unicorn"'))).toBe(true)
    expect(errors.some((e) => e.includes('missing material "ghost"'))).toBe(true)
  })

  it('needs an English name for every material', () => {
    const l = structuredClone(base)
    l.materials[0].name = { en: ' ' }
    expect(materialErrors(l).some((e) => e.includes('English name'))).toBe(true)
  })
})
