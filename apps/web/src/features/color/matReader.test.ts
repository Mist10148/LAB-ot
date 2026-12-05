import { getLesson } from '@/content'
import { markerShade, photoOfPlane, type RGB } from '@/features/markers/synthetic'
import { MAT, MAT_CORNERS, matMarkerOrigin, matParts } from '@/features/print/matLayout'
import { readMatColors } from './matReader'

const lesson = getLesson('red-cabbage-ph')!
const guide = lesson.colorGuide!
const table = lesson.colorTable!
const band = (label: string) => table.find((b) => b.label === label)!.rgb as unknown as RGB
const CUPS: Record<string, string> = {
  cupA: 'red_pink',
  cupB: 'red_pink',
  cupC: 'purple',
  cupD: 'blue',
  cupE: 'blue_green',
}

/** The mat with each cup's circle filled with that cup's liquid colour. */
function shade(hideMarkers = false) {
  const { cups } = matParts(guide)
  return (p: { x: number; y: number }): RGB | null => {
    if (!hideMarkers)
      for (const c of MAT_CORNERS) {
        const s = markerShade(MAT.markerIds[c], matMarkerOrigin(c), MAT.marker.size, p)
        if (s) return s
      }
    for (const c of cups)
      if (Math.hypot(p.x - c.cx, p.y - c.cy) < c.r * 1.05) return band(CUPS[c.id])
    return [250, 250, 250]
  }
}

const ids = Object.keys(CUPS)

describe('mat colour reader (P3-05)', () => {
  it('locates the mat in a tilted, off-centre photo and reads every cup', () => {
    // The mat covers only the left two-thirds of the frame, tilted: the fixed guide
    // boxes (frame coordinates) would sample the wrong places.
    const img = photoOfPlane({
      width: 640,
      height: 480,
      plane: MAT.page,
      corners: [
        { x: 30, y: 90 },
        { x: 420, y: 60 },
        { x: 440, y: 360 },
        { x: 20, y: 400 },
      ],
      shade: shade(),
      light: [1, 0.97, 0.9], // a warm classroom light
    })
    const r = readMatColors(img, guide, ids, table)
    expect(r.located).toBe(true)
    expect(r.markers).toBe(4)
    for (const id of ids) {
      expect(r.readings[id].uncertain, id).toBe(false)
      expect(r.readings[id].label, id).toBe(CUPS[id])
    }
  })

  it('falls back to the guide boxes when the markers are not in view', () => {
    // The mat fills the frame exactly, with its markers covered.
    const img = photoOfPlane({
      width: 640,
      height: 452,
      plane: MAT.page,
      corners: [
        { x: 0, y: 0 },
        { x: 640, y: 0 },
        { x: 640, y: 452 },
        { x: 0, y: 452 },
      ],
      shade: shade(true),
    })
    const r = readMatColors(img, guide, ids, table)
    expect(r.located).toBe(false)
    // Mat = frame: the guide boxes sit on the circles, so the readings still work.
    expect(r.readings.cupC.label).toBe('purple')
    expect(r.readings.cupD.label).toBe('blue')
  })
})
