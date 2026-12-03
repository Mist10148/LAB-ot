import type { ColorBand } from '@/content/types'
import {
  applyGains,
  ciede2000,
  classifyColor,
  readRegions,
  sampleRegion,
  srgbToLab,
  MAX_GAIN,
  mergePhRanges,
  trimmedMean,
  whiteGains,
  whiteQuality,
  type PixelBuffer,
} from './color'
import { getLesson } from '@/content'

const band = (label: string, rgb: [number, number, number]): ColorBand => ({
  label,
  name: { en: label },
  phRange: '?',
  rgb,
  class: 'neutral',
})
const table = [
  band('red_pink', [215, 70, 130]),
  band('purple', [100, 55, 140]),
  band('green', [70, 145, 70]),
]

describe('srgbToLab', () => {
  it('maps white and black correctly', () => {
    const [L, a, b] = srgbToLab([255, 255, 255])
    expect(L).toBeCloseTo(100, 1)
    expect(Math.abs(a)).toBeLessThan(0.5)
    expect(Math.abs(b)).toBeLessThan(0.5)
    expect(srgbToLab([0, 0, 0])[0]).toBeCloseTo(0, 3)
  })
})

describe('ciede2000', () => {
  // Reference pairs from Sharma, Wu & Dalal (2005), Table 1.
  it.each([
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
    [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
    [[50, 2.5, 0], [56, -27, -3], 31.903],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
  ])('pair %#', (a, b, expected) => {
    expect(ciede2000(a as never, b as never)).toBeCloseTo(expected as number, 3)
  })

  it('is zero for identical colors', () => {
    expect(ciede2000([50, 10, 10], [50, 10, 10])).toBe(0)
  })
})

describe('white-patch correction', () => {
  it('neutralizes a warm-tinted white', () => {
    const gains = whiteGains([240, 220, 180])
    const corrected = applyGains([240, 220, 180], gains)
    expect(corrected.map(Math.round)).toEqual([255, 255, 255])
  })

  it('flags dark or blown-out white references', () => {
    expect(whiteQuality([60, 60, 60])).toBe('white_too_dark')
    expect(whiteQuality([255, 255, 255])).toBe('white_too_bright')
    expect(whiteQuality([230, 225, 215])).toBe('ok')
  })
})

describe('white card problems (revision-2 audit)', () => {
  it('flags a tinted card or strongly coloured light instead of over-correcting', () => {
    expect(whiteQuality([200, 200, 60])).toBe('white_tinted')
    expect(whiteQuality([250, 210, 140])).toBe('white_tinted')
  })
  it('flags a card clipped in only some channels', () => {
    expect(whiteQuality([255, 240, 200])).toBe('white_too_bright')
  })
  it('caps each channel gain', () => {
    expect(Math.max(...whiteGains([200, 200, 60]))).toBe(MAX_GAIN)
  })
})

describe('neighbouring bands (red cabbage)', () => {
  const real = getLesson('red-cabbage-ph')!.colorTable!
  const rgbOf = (label: string) => real.find((b) => b.label === label)!.rgb
  it('reports a sample between violet and purple as both, with the combined pH range', () => {
    const [v, p] = [rgbOf('violet'), rgbOf('purple')]
    const mid = v.map((c, i) => (c + p[i]) / 2) as [number, number, number]
    const r = classifyColor(mid, real)
    expect([r.label, r.alt].sort()).toEqual(['purple', 'violet'])
    expect(r.phRange).toBe('5-7')
  })
  it('keeps clear readings unambiguous', () => {
    const r = classifyColor([...rgbOf('red_pink')], real)
    expect(r.label).toBe('red_pink')
    expect(r.alt).toBeUndefined()
  })
  it('merges pH ranges', () => {
    expect(mergePhRanges('5-6', '7')).toBe('5-7')
    expect(mergePhRanges('9-10', '8')).toBe('8-10')
    expect(mergePhRanges('7', '7')).toBe('7')
  })
})

describe('classifyColor', () => {
  it('picks the nearest band', () => {
    expect(classifyColor([210, 75, 125], table).label).toBe('red_pink')
    expect(classifyColor([75, 140, 75], table).label).toBe('green')
  })
  it('is uncertain when nothing is close', () => {
    expect(classifyColor([250, 250, 20], table).uncertain).toBe(true)
  })
  it('B-02: an empty cup, plain water or the white card is never a colour match', () => {
    for (const rgb of [
      [245, 245, 245],
      [235, 238, 240],
    ] as const) {
      const r = classifyColor([...rgb], table)
      expect(r.uncertain).toBe(true)
      expect(r.reason).toBe('too_pale')
    }
  })
  it('B-02: dilute (light) liquids still match by hue', () => {
    expect(classifyColor([240, 170, 195], table)).toMatchObject({
      label: 'red_pink',
      uncertain: false,
    })
    expect(classifyColor([175, 160, 210], table)).toMatchObject({
      label: 'purple',
      uncertain: false,
    })
    expect(classifyColor([170, 210, 170], table)).toMatchObject({
      label: 'green',
      uncertain: false,
    })
  })
})

describe('sampling', () => {
  it('trimmed mean ignores outliers', () => {
    expect(trimmedMean([10, 10, 10, 10, 10, 10, 10, 10, 255, 0], 0.2)).toBe(10)
  })

  function fill(
    width: number,
    height: number,
    paint: (x: number, y: number) => [number, number, number],
  ): PixelBuffer {
    const data = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const [r, g, b] = paint(x, y)
        const i = (y * width + x) * 4
        data.set([r, g, b, 255], i)
      }
    return { data, width, height }
  }

  it('samples a region and corrects with the white rect', () => {
    // Top half: slightly bluish "white" card. Bottom half: purple liquid under the same tint.
    const tint = [0.9, 0.95, 1.0]
    const buf = fill(100, 100, (_x, y) =>
      y < 50
        ? ([255 * tint[0], 255 * tint[1], 255 * tint[2]].map(Math.round) as [
            number,
            number,
            number,
          ])
        : ([100 * tint[0], 55 * tint[1], 140 * tint[2]].map(Math.round) as [
            number,
            number,
            number,
          ]),
    )
    expect(sampleRegion(buf, { x: 0, y: 0, w: 1, h: 0.5 })[2]).toBe(255)
    const readings = readRegions(
      buf,
      { x: 0, y: 0, w: 1, h: 0.4 },
      [{ id: 'cup', x: 0.2, y: 0.6, w: 0.6, h: 0.3 }],
      table,
    )
    expect(readings.cup.label).toBe('purple')
    expect(readings.cup.deltaE).toBeLessThan(3)
  })
})
