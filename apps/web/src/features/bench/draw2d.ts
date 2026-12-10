/**
 * How a catalog item is drawn in 2D (P8-37, BENCH-ART §5): pure layer data, in the
 * order shadow → back wall → liquid → meniscus → front wall → highlight → outline. The
 * React 2D bench and the documentation's example drawings both render these layers,
 * so they always look the same. Coordinates: px, origin at the centre of the item's
 * base, x to the right, y down (SVG). No React, no three.js.
 */
import type { ItemSpec, Pt } from './catalog'
import { cssRgb, shade, type LiquidState } from './liquids'
import {
  balloonOutline,
  innerRadiusAt,
  levelForVolume,
  liquidOutline,
  MENISCUS,
  outerRadiusAt,
  rimY,
} from './profile'
import { liquidSection } from './restPose'

export interface GradientStop {
  offset: number
  color: string
  opacity: number
}
export interface Gradient {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
  stops: GradientStop[]
}

export type LayerRole =
  | 'shadow'
  | 'back'
  | 'liquid'
  | 'haze'
  | 'meniscus'
  | 'precipitate'
  | 'front'
  | 'highlight'
  | 'glint'
  | 'outline'
  | 'rim'
  | 'handle'
  /** Mid-poly and up: the inside face of the wall (its thickness). */
  | 'wall'
  /** High-poly: a broad soft reflection and a refraction band in the glass. */
  | 'streak'

export interface Layer {
  role: LayerRole
  /** SVG path data, or an ellipse. */
  d?: string
  ellipse?: { cx: number; cy: number; rx: number; ry: number }
  fill?: string
  fillOpacity?: number
  stroke?: string
  strokeWidth?: number
  opacity?: number
}

export interface Drawing {
  gradients: Gradient[]
  /**
   * Radial fades (the soft shadow): a gradient over the ellipse's own box, in place of a
   * blur filter, which costs frames on a low-end phone (BENCH-ART §8).
   */
  radials: { id: string; color: string; stops: { offset: number; opacity: number }[] }[]
  layers: Layer[]
  /** Bounding box of the item (not the shadow), px. */
  box: { x: number; y: number; w: number; h: number }
  /** Where the rim's centre is, px (labels sit above it). */
  rim: { x: number; y: number; r: number }
}

export interface DrawOptions {
  /** px per mm. */
  scale: number
  /** Unique prefix for gradient and filter ids (React `useId`). */
  id: string
  liquid?: { state: LiquidState; volumeMl: number } | null
  /** Balloon: 0 flat … 1 full. */
  fill?: number
  /** Settled solid at the bottom, as a fraction of the liquid's depth (0–0.3). */
  precipitate?: { rgb: readonly [number, number, number]; amount: number } | null
  /** Sun-coloured outline for a drop target or the chosen item (BENCH-ART §9). */
  highlight?: 'target' | 'chosen' | null
  /** Outline width in px (BENCH-ART §5: 2.5 at the bench's 360-unit view box). */
  stroke?: number
  /**
   * Model detail (P8-57): Low-poly is the drawing as it always was; Mid-poly adds the
   * wall's inside face and a firmer rim; High-poly also adds a broad reflection and a
   * refraction band. Gradients and paths only, no filters (frame rate).
   */
  detail?: 'low' | 'mid' | 'high'
  /**
   * The item leans this many degrees (positive: its +x side down, as SVG `rotate` turns
   * it clockwise). The liquid is then drawn with a level surface (B-173), not upright.
   */
  lean?: number
}

/** Below this lean the liquid is drawn upright, with its meniscus, degrees. */
export const LEVEL_FROM_DEG = 2

/** How far the rim ellipse is squashed: a slight view from above. */
export const RIM_TILT = 0.16

const f = (n: number) => Math.round(n * 100) / 100

/** A closed path through points as they are (mm, y up), in px (y down). */
function closed(pts: readonly Pt[], s: number): string {
  if (!pts.length) return ''
  return `M ${pts.map(([x, y]) => `${f(x * s)} ${f(-y * s)}`).join(' L ')} Z`
}

/** A closed path from points (mm, y up) mirrored around the axis, in px (y down). */
function mirrored(pts: readonly Pt[], s: number): string {
  if (!pts.length) return ''
  const right = pts.map(([r, y]) => `${f(r * s)} ${f(-y * s)}`)
  const left = [...pts].reverse().map(([r, y]) => `${f(-r * s)} ${f(-y * s)}`)
  return `M ${right.join(' L ')} L ${left.join(' L ')} Z`
}

/** The sides and base only, open at the top (the rim ellipse closes it), px. */
function openEdge(pts: readonly Pt[], s: number): string {
  const right = pts.map(([r, y]) => `${f(r * s)} ${f(-y * s)}`)
  const left = [...pts].reverse().map(([r, y]) => `${f(-r * s)} ${f(-y * s)}`)
  return `M ${left.join(' L ')} L ${right.join(' L ')}`
}

/** The outer silhouette (outline plus rim bead), mm, y up. */
function silhouette(spec: ItemSpec, fill?: number): Pt[] {
  if (spec.id === 'balloon') return balloonOutline(spec, fill ?? 0)
  const pts: Pt[] = [...spec.outer]
  const [r, y] = pts[pts.length - 1]
  if (r > 0.001) {
    const lip = Math.max(spec.lip, spec.wall / 2)
    pts.push([r - spec.wall / 2 + lip, y + lip * 0.6], [r - spec.wall / 2, y + lip])
    pts.push([0, y + lip])
  }
  return pts
}

/** Draw an item. Containers show their liquid at the height its volume reaches. */
export function drawItem(spec: ItemSpec, o: DrawOptions): Drawing {
  const s = o.scale
  const id = o.id
  const sil = silhouette(spec, o.fill)
  const top = Math.max(...sil.map((p) => p[1]))
  const maxR = Math.max(...sil.map((p) => p[0])) * (spec.stretchX ?? 1)
  const open = spec.outer[spec.outer.length - 1][0] > 0.001 && spec.id !== 'balloon'
  const rimR = open ? outerRadiusAt(spec, rimY(spec)) : 0
  const rimYpx = -rimY(spec) * s
  const stroke = o.stroke ?? 2.5
  const sx = spec.stretchX ?? 1
  // Side view of a stretched item (spoon bowl): widen x only.
  const body = mirrored(
    sil.map(([r, y]) => [r * sx, y] as Pt),
    s,
  )

  const gradients: Gradient[] = [
    // Back wall: cool grey-blue, darker toward the right (the fill light is weaker), deep
    // enough to read on the light tray.
    {
      id: `${id}-back`,
      x1: 0,
      y1: 0,
      x2: 1,
      y2: 0,
      stops: [
        { offset: 0, color: 'var(--bench-glass, #dce8f1)', opacity: 0.5 },
        { offset: 1, color: 'var(--bench-glass-shade, #b4c6d4)', opacity: 0.35 },
      ],
    },
    // Front wall: clear in the middle, brighter at both edges (fresnel), key light left.
    {
      id: `${id}-front`,
      x1: 0,
      y1: 0,
      x2: 1,
      y2: 0,
      stops: [
        { offset: 0, color: '#ffffff', opacity: 0.55 },
        { offset: 0.18, color: '#ffffff', opacity: 0.12 },
        { offset: 0.7, color: '#ffffff', opacity: 0.02 },
        { offset: 1, color: '#ffffff', opacity: 0.3 },
      ],
    },
  ]
  // A blurred ellipse, drawn as one that fades out: as wide as the blur reached (about 2σ).
  const blur = Math.max(1.2, 3 * s)
  const radials = [
    {
      id: `${id}-soft`,
      color: 'var(--bench-shadow, #3b2a1f)',
      stops: [
        { offset: 0, opacity: 1 },
        { offset: 0.45, opacity: 0.85 },
        { offset: 0.75, opacity: 0.35 },
        { offset: 1, opacity: 0 },
      ],
    },
  ]
  const layers: Layer[] = []

  // 1. Shadow: soft, down and to the right of the base, always touching it.
  const foot = (spec.handle ? spec.footprint : outerRadiusAt(spec, spec.base) || maxR) * s
  layers.push({
    role: 'shadow',
    ellipse: {
      cx: f(foot * 0.12 + 1.5),
      cy: f(1.5),
      rx: f(foot * 1.12 + blur * 2),
      ry: f(Math.max(2, foot * 0.2) + blur * 2),
    },
    fill: `url(#${id}-soft)`,
    opacity: 0.22,
  })

  // Spoon handle (behind the bowl's front).
  if (spec.handle) {
    const h = spec.handle
    const x0 = maxR * s * 0.9
    const y0 = -top * s
    const len = h.length * s
    const a = (-12 * Math.PI) / 180
    const ex = x0 + Math.cos(a) * len
    const ey = y0 + Math.sin(a) * len
    layers.push({
      role: 'handle',
      d: `M ${f(x0)} ${f(y0)} L ${f(ex)} ${f(ey)}`,
      stroke: 'var(--bench-steel, #b8c2cc)',
      strokeWidth: f(Math.max(2.5, h.width * s)),
      fill: 'none',
    })
    layers.push({
      role: 'outline',
      d: `M ${f(x0)} ${f(y0 - (h.width * s) / 2)} L ${f(ex)} ${f(ey - (h.width * s) / 2)} M ${f(x0)} ${f(y0 + (h.width * s) / 2)} L ${f(ex)} ${f(ey + (h.width * s) / 2)}`,
      stroke: 'currentColor',
      strokeWidth: stroke * 0.6,
      fill: 'none',
      opacity: 0.7,
    })
  }

  // 2. Back wall (and the back half of the rim).
  const surfaceFill =
    spec.surface === 'latex'
      ? 'var(--bench-latex, #e94b3c)'
      : spec.surface === 'steel'
        ? 'var(--bench-steel, #c7d0d8)'
        : `url(#${id}-back)`
  layers.push({
    role: 'back',
    d: body,
    fill: surfaceFill,
    fillOpacity: spec.surface === 'latex' ? 0.95 : 1,
  })
  if (open) {
    layers.push({
      role: 'rim',
      d: `M ${f(-rimR * sx * s)} ${f(rimYpx)} A ${f(rimR * sx * s)} ${f(rimR * s * RIM_TILT)} 0 0 1 ${f(rimR * sx * s)} ${f(rimYpx)}`,
      stroke: 'currentColor',
      strokeWidth: stroke * 0.55,
      fill: 'none',
      opacity: 0.7,
    })
  }

  // 3. Liquid, with a darker bottom, haze when cloudy, and a meniscus surface.
  if (o.liquid && o.liquid.volumeMl > 0 && spec.capacityMl > 0) {
    const { state, volumeMl } = o.liquid
    const level = levelForVolume(spec, volumeMl)
    const lean = o.lean ?? 0
    // Leaning: the inside below a level surface, in the item's frame (restPose.ts).
    const tilted =
      Math.abs(lean) >= LEVEL_FROM_DEG
        ? liquidSection(spec.id, volumeMl, Math.abs(lean)).map(
            ([x, y]) => [x * sx * Math.sign(lean), y] as Pt,
          )
        : null
    const outline = tilted ?? liquidOutline(spec, level).map(([r, y]) => [r * sx, y] as Pt)
    if (outline.length) {
      gradients.push({
        id: `${id}-liquid`,
        x1: 0,
        y1: 0,
        x2: 0,
        y2: 1,
        stops: [
          { offset: 0, color: cssRgb(state.rgb), opacity: state.opacity },
          {
            offset: 1,
            color: cssRgb(shade(state.rgb, 0.22)),
            opacity: Math.min(1, state.opacity + 0.08),
          },
        ],
      })
      const liquidPath = tilted ? closed(tilted, s) : mirrored(outline, s)
      layers.push({ role: 'liquid', d: liquidPath, fill: `url(#${id}-liquid)` })
      if (state.turbidity > 0)
        layers.push({
          role: 'haze',
          d: liquidPath,
          fill: '#ffffff',
          opacity: state.turbidity * 0.45,
        })
      if (!tilted && o.precipitate && o.precipitate.amount > 0) {
        const depth = (level - spec.base) * Math.min(0.3, o.precipitate.amount)
        const settled = liquidOutline(spec, spec.base + depth).map(([r, y]) => [r * sx, y] as Pt)
        layers.push({
          role: 'precipitate',
          d: mirrored(
            settled.filter((p) => p[1] <= spec.base + depth + 0.01),
            s,
          ),
          fill: cssRgb(o.precipitate.rgb),
          // A darker edge so a pale solid still reads against a pale liquid.
          stroke: cssRgb(shade(o.precipitate.rgb, 0.35)),
          strokeWidth: 0.8,
          opacity: 0.95,
        })
      }
      // Radius at the surface (not the widest point: a flask narrows upward). A leaning
      // liquid's surface is the straight edge of its section, with no meniscus.
      const surfR = Math.max(0, (outerRadiusAt(spec, level) - spec.wall - 0.6) * sx)
      const m = MENISCUS[spec.surface]
      if (!tilted)
        layers.push({
          role: 'meniscus',
          ellipse: {
            cx: 0,
            cy: f(-(level + m * 0.5) * s),
            rx: f(surfR * s),
            ry: f(Math.max(0.8, surfR * s * RIM_TILT)),
          },
          fill: cssRgb(shade(state.rgb, -0.12)),
          fillOpacity: Math.min(1, state.opacity + 0.1),
          stroke: cssRgb(shade(state.rgb, 0.3)),
          strokeWidth: 0.8,
          opacity: 0.95,
        })
    }
  }

  // 4. Front wall: clear in the middle, bright at the edges.
  if (spec.surface !== 'latex' && spec.surface !== 'steel')
    layers.push({ role: 'front', d: body, fill: `url(#${id}-front)` })

  // 5. Highlight: a soft stroke down the upper left (key light), and a rim glint.
  const hx = -maxR * s * 0.62
  const hy0 = -top * s * 0.82
  const hy1 = -top * s * (spec.id === 'balloon' ? 0.45 : 0.22)
  layers.push({
    role: 'highlight',
    d: `M ${f(hx)} ${f(hy0)} L ${f(hx * 0.96)} ${f(hy1)}`,
    stroke: '#ffffff',
    strokeWidth: 1.5,
    opacity: 0.6,
    fill: 'none',
  })
  if (open)
    layers.push({
      role: 'glint',
      d: `M ${f(-rimR * sx * s * 0.75)} ${f(rimYpx + rimR * s * RIM_TILT * 0.75)} Q ${f(-rimR * sx * s * 0.45)} ${f(rimYpx + rimR * s * RIM_TILT)} ${f(-rimR * sx * s * 0.2)} ${f(rimYpx + rimR * s * RIM_TILT * 1.02)}`,
      stroke: '#ffffff',
      strokeWidth: 1.5,
      opacity: 0.75,
      fill: 'none',
    })

  // 5b. More detail (P8-57). Only glass and clear plastic walls.
  const detail = o.detail ?? 'low'
  const clear = spec.surface === 'glass' || spec.surface === 'pet' || spec.surface === 'pp'
  if (detail !== 'low' && open && clear && spec.wall > 0) {
    const inside: Pt[] = []
    const y0 = spec.openBottom ? spec.outer[0][1] : spec.base
    const y1 = rimY(spec)
    for (let k = 0; k <= 12; k++) {
      const y = y0 + ((y1 - y0) * k) / 12
      inside.push([innerRadiusAt(spec, y) * sx, y])
    }
    const side = (sign: number) =>
      inside.map(([r, y], k) => `${k ? 'L' : 'M'} ${f(sign * r * s)} ${f(-y * s)}`).join(' ')
    layers.push({
      role: 'wall',
      d: `${side(1)} ${side(-1)}`,
      stroke: 'currentColor',
      strokeWidth: 0.7,
      opacity: detail === 'high' ? 0.28 : 0.22,
      fill: 'none',
    })
  }
  if (detail === 'high' && clear && spec.surface !== 'pp') {
    // A broad soft reflection on the right (the fill light) and a faint darker band just
    // inside the left wall, where glass bends the view behind it.
    const bx0 = maxR * s * 0.42
    const bx1 = maxR * s * 0.62
    const by0 = -top * s * 0.86
    const by1 = -top * s * 0.18
    layers.push({
      role: 'streak',
      d: `M ${f(bx0)} ${f(by0)} L ${f(bx1)} ${f(by0)} L ${f(bx1 * 0.97)} ${f(by1)} L ${f(bx0 * 0.97)} ${f(by1)} Z`,
      fill: '#ffffff',
      opacity: 0.16,
    })
    const rx0 = -maxR * s * 0.9
    const rx1 = -maxR * s * 0.8
    layers.push({
      role: 'streak',
      d: `M ${f(rx0)} ${f(by0)} L ${f(rx1)} ${f(by0)} L ${f(rx1)} ${f(by1)} L ${f(rx0)} ${f(by1)} Z`,
      fill: 'var(--bench-glass-shade, #9fb3c2)',
      opacity: 0.12,
    })
  }

  // 6. Outline and the front half of the rim.
  const outlineColor =
    spec.surface === 'latex' && !o.highlight
      ? '#9f2a1f'
      : o.highlight === 'target'
        ? 'var(--color-sun-500, #f99107)'
        : o.highlight === 'chosen'
          ? 'var(--color-brand-700, #2e51b5)'
          : 'currentColor'
  const outlineWidth =
    o.highlight === 'target' ? stroke * 1.8 : o.highlight === 'chosen' ? stroke * 1.4 : stroke
  const edge = open
    ? openEdge(
        spec.outer.map(([r, y]) => [r * sx, y] as Pt),
        s,
      )
    : body
  layers.push({
    role: 'outline',
    d: edge,
    fill: 'none',
    stroke: outlineColor,
    strokeWidth: outlineWidth,
  })
  if (open)
    layers.push({
      role: 'rim',
      d: `M ${f(-rimR * sx * s)} ${f(rimYpx)} A ${f(rimR * sx * s)} ${f(rimR * s * RIM_TILT)} 0 0 0 ${f(rimR * sx * s)} ${f(rimYpx)}`,
      stroke: outlineColor,
      strokeWidth: outlineWidth * (detail === 'low' ? 0.8 : 1),
      fill: 'none',
    })

  return {
    gradients,
    radials,
    layers,
    box: {
      x: -maxR * s,
      y: -top * s,
      w: maxR * 2 * s + (spec.handle ? spec.handle.length * s : 0),
      h: top * s,
    },
    rim: { x: 0, y: -top * s, r: rimR * s },
  }
}

/** One drawing as standalone SVG markup (documentation examples, BENCH-ART §11). */
export function drawingSvg(d: Drawing, pad = 12, label?: string): string {
  const shadowW = d.box.w * 0.15
  const x = d.box.x - pad
  const y = d.box.y - pad - (label ? 26 + d.rim.r * RIM_TILT : 0)
  const w = d.box.w + pad * 2 + shadowW
  const h = d.box.h + pad * 2 + 8 + (label ? 26 + d.rim.r * RIM_TILT : 0)
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
  const attrs = (l: Layer) =>
    [
      l.fill !== undefined && `fill="${l.fill}"`,
      l.fillOpacity !== undefined && `fill-opacity="${l.fillOpacity}"`,
      l.stroke && `stroke="${l.stroke}"`,
      l.strokeWidth !== undefined && `stroke-width="${l.strokeWidth}"`,
      l.stroke && 'stroke-linecap="round" stroke-linejoin="round"',
      l.opacity !== undefined && `opacity="${l.opacity}"`,
    ]
      .filter(Boolean)
      .join(' ')
  const defs = [
    ...d.gradients.map(
      (g) =>
        `<linearGradient id="${g.id}" x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}">${g.stops
          .map(
            (s) =>
              `<stop offset="${s.offset}" stop-color="${s.color}" stop-opacity="${s.opacity}"/>`,
          )
          .join('')}</linearGradient>`,
    ),
    ...d.radials.map(
      (r) =>
        `<radialGradient id="${r.id}">${r.stops
          .map(
            (s) =>
              `<stop offset="${s.offset}" stop-color="${r.color}" stop-opacity="${s.opacity}"/>`,
          )
          .join('')}</radialGradient>`,
    ),
  ].join('')
  const body = d.layers
    .map((l) =>
      l.ellipse
        ? `<ellipse cx="${l.ellipse.cx}" cy="${l.ellipse.cy}" rx="${l.ellipse.rx}" ry="${l.ellipse.ry}" ${attrs(l)}/>`
        : `<path d="${l.d}" ${attrs(l)}/>`,
    )
    .join('\n  ')
  const pill = label
    ? (() => {
        const pw = label.length * 7.4 + 18
        const py = d.box.y - d.rim.r * RIM_TILT - 26
        return `<rect x="${f(-pw / 2)}" y="${f(py)}" width="${f(pw)}" height="20" rx="10" fill="#ffffff" fill-opacity="0.92" stroke="#ebe1d6"/><text x="0" y="${f(py + 14)}" text-anchor="middle" font-family="Inter, 'Segoe UI', sans-serif" font-size="13" font-weight="600" fill="#1f1510">${esc(label)}</text>`
      })()
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(x)} ${f(y)} ${f(w)} ${f(h)}" width="${Math.round(w * 1.5)}" height="${Math.round(h * 1.5)}" color="#3d3530">
<defs>${defs}</defs>
  ${body}
  ${pill}
</svg>
`
}
