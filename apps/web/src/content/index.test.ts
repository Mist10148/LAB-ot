import { catalog, flattenSteps, getLesson, lessons, materialById, tr } from '.'

describe('content registry', () => {
  it('loads the bundled lessons, catalog and materials', () => {
    expect(lessons.map((l) => l.id)).toEqual([
      'red-cabbage-ph',
      'baking-soda-balloon',
      'solubility-rate',
      'separating-mixtures',
      'magnet-properties',
      'refraction-water',
      'simple-circuits',
      'starch-iodine-test',
    ])
    expect(catalog.length).toBeGreaterThanOrEqual(26)
    expect(materialById.get('container_clear')?.detectClasses).toContain('cup')
  })

  it('every catalog entry with a lesson resolves to a bundled lesson', () => {
    for (const e of catalog.filter((c) => c.hasLesson)) expect(getLesson(e.id)).toBeDefined()
  })

  it('falls back to English for missing translations', () => {
    expect(tr({ en: 'Cup', fil: 'Baso' }, 'fil')).toBe('Baso')
    expect(tr({ en: 'Cup' }, 'fil')).toBe('Cup')
  })

  it('flattens steps in stage order', () => {
    const steps = flattenSteps(getLesson('red-cabbage-ph')!)
    expect(steps[0].stage).toBe('prepare')
    expect(steps.at(-1)?.stage).toBe('explain')
  })
})
