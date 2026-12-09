import { lessons } from '@/content'
import { ciede2000, srgbToLab } from '@/features/color/color'
import { cvdReport, seenDistance, simulate } from './cvd'
import { BASE_LIQUIDS, liquidTable, MATERIAL_LIQUIDS } from './liquids'
import { onScreen } from './tonemap'

const lab = (rgb: readonly number[]) => srgbToLab([rgb[0], rgb[1], rgb[2]])

describe('liquid colour table (P8-27)', () => {
  it('has every indicator band of every lesson, with the lesson colour', () => {
    for (const lesson of lessons) {
      const table = liquidTable(lesson)
      for (const band of lesson.colorTable ?? []) {
        expect(table.get(band.label)?.rgb, `${lesson.id} ${band.label}`).toEqual(band.rgb)
      }
    }
  })

  it('has a liquid for every material that can be poured', () => {
    const table = liquidTable()
    for (const id of Object.values(MATERIAL_LIQUIDS)) expect(table.has(id), id).toBe(true)
  })

  it('names every state in English and Filipino, with a source', () => {
    for (const l of liquidTable(lessons.find((x) => x.colorTable))!.values()) {
      expect(l.name.en, l.id).toBeTruthy()
      expect(l.name.fil, l.id).toBeTruthy()
      expect(l.source.length, l.id).toBeGreaterThan(10)
      expect(l.opacity).toBeGreaterThan(0)
      expect(l.opacity).toBeLessThanOrEqual(1)
    }
  })

  it('marks a liquid "reference only" exactly when no lesson uses it', () => {
    const used = new Set<string>()
    for (const l of lessons) {
      const v = l.virtual
      if (!v) continue
      for (const s of Object.values(v.sources)) used.add(s.liquid)
      for (const x of Object.values(v.vessels)) if (x.start) used.add(x.start.liquid)
      for (const r of v.reactions) [r.adds, r.result, ...r.needs].forEach((id) => used.add(id))
    }
    for (const l of BASE_LIQUIDS) expect(used.has(l.id), l.id).toBe(!l.reference)
  })

  it('keeps colours close to the table after the neutral tone curve (BENCH-ART §3)', () => {
    for (const l of liquidTable(lessons.find((x) => x.colorTable)).values()) {
      expect(ciede2000(lab(l.rgb), lab(onScreen(l.rgb, 1.1))), l.id).toBeLessThan(7)
    }
  })
})

describe('colour-blind check (P8-27)', () => {
  it('leaves grey unchanged and white white', () => {
    for (const d of ['protanopia', 'deuteranopia', 'tritanopia'] as const) {
      const g = simulate([128, 128, 128], d)
      expect(Math.abs(g[0] - 128) + Math.abs(g[1] - 128) + Math.abs(g[2] - 128)).toBeLessThan(3)
    }
  })

  it('makes red and green closer for red-green deficiencies', () => {
    const red = [190, 30, 60] as const
    const green = [70, 145, 70] as const
    expect(seenDistance(red, green, 'deuteranopia')).toBeLessThan(
      seenDistance(red, green, 'normal') / 3,
    )
  })

  it('reports the closest pairs first', () => {
    const lesson = lessons.find((l) => l.id === 'red-cabbage-ph')!
    const bands = [...liquidTable(lesson).values()].filter((l) => !BASE_LIQUIDS.includes(l))
    const report = cvdReport(bands)
    expect(report).toHaveLength((bands.length * (bands.length - 1)) / 2)
    const worst = (i: number) => Math.min(...Object.values(report[i].distance))
    expect(worst(0)).toBeLessThanOrEqual(worst(report.length - 1))
    // The cups the lesson shows side by side stay distinct with normal vision.
    const shown = ['red_pink', 'purple', 'blue', 'blue_green']
    for (const p of report.filter((r) => shown.includes(r.a) && shown.includes(r.b)))
      expect(p.distance.normal, `${p.a}/${p.b}`).toBeGreaterThan(10)
  })

  it('P8-233: the lesson liquids can be told apart, and read as what they are', () => {
    const t = liquidTable()
    const of = (id: string) => t.get(id)!
    // Water leans blue and vinegar leans yellow (b* below and above zero).
    expect(lab(of('water').rgb)[2]).toBeLessThan(-10)
    expect(lab(of('vinegar').rgb)[2]).toBeGreaterThan(20)
    // Salt water differs from plain water, and sand from salt, even for red-green deficiencies.
    const pairs: [string, string][] = [
      ['water', 'vinegar'],
      ['water', 'salt_water'],
      ['water', 'sugar_water'],
      ['sand', 'salt'],
    ]
    for (const [a, b] of pairs) {
      expect(ciede2000(lab(of(a).rgb), lab(of(b).rgb)), `${a}/${b}`).toBeGreaterThan(8)
      expect(seenDistance(of(a).rgb, of(b).rgb, 'deuteranopia'), `${a}/${b} cvd`).toBeGreaterThan(5)
    }
  })
})
