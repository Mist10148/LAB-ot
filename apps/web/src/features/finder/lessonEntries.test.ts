import { catalog, getLesson } from '@/content'
import { duplicateLesson } from '@/features/builder/custom'
import { finderCatalog, lessonToEntry } from './lessonEntries'

describe('custom lessons in the Finder (B-56)', () => {
  const copy = duplicateLesson(getLesson('red-cabbage-ph')!, new Set())

  it('turns a lesson into an entry that keeps its base safety level and quantities', () => {
    const e = lessonToEntry(copy, catalog)
    expect(e).toMatchObject({ id: copy.id, safety: 'S2', hasLesson: true })
    expect(e.required).toContain('red_cabbage')
    expect(e.quantities?.container_clear).toBe(5)
  })

  it('adds only lessons the catalog does not list', () => {
    const all = finderCatalog(catalog, [getLesson('red-cabbage-ph')!, copy])
    expect(all).toHaveLength(catalog.length + 1)
    expect(all.at(-1)?.id).toBe(copy.id)
  })
})
