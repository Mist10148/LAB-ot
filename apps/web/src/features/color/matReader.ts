/**
 * Reads the colour of each cup on the printed reference mat (P3-05). When the mat's
 * ArUco corner markers are in the photo, the mat is located (a homography from mat mm
 * to image px) and the white strip and each cup circle are sampled exactly where they
 * are on the mat, whatever the framing or tilt. Without the markers the reader falls
 * back to the fixed guide boxes on the screen (the mat then has to fill the frame).
 * Loaded only when colours are read, so the marker detector stays off start-up.
 */
import type { ColorBand, ColorGuide, Rect } from '@/content/types'
import { matMarkerCorners, MAT_IDS, MAT_OUTLINE, rectOnMat } from '@/features/print/matLayout'
import { project, type Homography } from '@/features/markers/homography'
import {
  createDetector,
  findMarkers,
  fitPlane,
  type ArucoDetector,
} from '@/features/markers/markers'
import {
  readRegions,
  readSamples,
  trimmedMean,
  type ColorReading,
  type PixelBuffer,
  type RGB,
} from './color'

let detector: ArucoDetector | null = null

/**
 * Robust colour of a mat rectangle (mm) seen through `H`: a grid over its central part
 * (inset on each side), each point projected into the photo, 20% trimmed mean per
 * channel. Null when most of it is outside the photo.
 */
export function sampleOnMat(
  buf: PixelBuffer,
  H: Homography,
  mm: Rect,
  inset = 0.2,
  n = 24,
): RGB | null {
  const ch: number[][] = [[], [], []]
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const p = project(H, {
        x: mm.x + mm.w * (inset + ((i + 0.5) / n) * (1 - 2 * inset)),
        y: mm.y + mm.h * (inset + ((j + 0.5) / n) * (1 - 2 * inset)),
      })
      const x = Math.round(p.x)
      const y = Math.round(p.y)
      if (x < 0 || y < 0 || x >= buf.width || y >= buf.height) continue
      const k = (y * buf.width + x) * 4
      ch[0].push(buf.data[k])
      ch[1].push(buf.data[k + 1])
      ch[2].push(buf.data[k + 2])
    }
  if (ch[0].length < n * n * 0.6) return null
  return ch.map((v) => trimmedMean(v, 0.2)) as unknown as RGB
}

export interface MatReading {
  /** True when the mat's markers located it; false when the guide boxes were used. */
  located: boolean
  /** Markers used for the fit (0 when not located). */
  markers: number
  readings: Record<string, ColorReading>
}

/** Read the given regions from a photo: on the located mat, or in the guide boxes. */
export function readMatColors(
  buf: PixelBuffer,
  guide: ColorGuide,
  regionIds: readonly string[],
  table: readonly ColorBand[],
): MatReading {
  detector ??= createDetector()
  const regions = guide.regions.filter((r) => regionIds.includes(r.id))
  const found = findMarkers(detector, buf, MAT_IDS)
  const fit = fitPlane(found, matMarkerCorners, MAT_OUTLINE, buf)
  if (!fit)
    return { located: false, markers: 0, readings: readRegions(buf, guide.white, regions, table) }
  const H = fit.homography
  const white = sampleOnMat(buf, H, rectOnMat(guide.white), 0.1)
  if (!white)
    return { located: false, markers: 0, readings: readRegions(buf, guide.white, regions, table) }
  return {
    located: true,
    markers: fit.markers,
    readings: readSamples(
      white,
      regions.map((r) => ({ id: r.id, rgb: sampleOnMat(buf, H, rectOnMat(r)) })),
      table,
    ),
  }
}
