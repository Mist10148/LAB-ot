/**
 * The bench models (P8-203) against the catalog. `assets/blender/profiles.json`
 * is what scripts/build-bench-assets.py builds from, so it must match catalog.ts; the
 * GLBs it writes must keep the catalog outline (±0.5 mm) outside the declared feature
 * bands, stand on their base centre, and stay inside the size and triangle budgets.
 * Refresh the JSON after a catalog change with: npx vitest run bench-assets -u
 * Spec: docs/BENCH-ART.md §7, docs/plans/bench-hands-on-pour.md
 */
import { describe, expect, it } from 'vitest'
import { MODEL_TRAY } from '@/features/virtual/three/geometry'
import { CATALOG, type ItemId } from './catalog'
import { layoutBench } from './layout'
import { innerRadiusAt, levelForVolume, outerRadiusAt, rimY } from './profile'

// Vitest runs this in Node from apps/web, but the app tsconfig has no Node types: name
// only what is used.
const { readFileSync } = (await import(/* @vite-ignore */ `node:${'fs'}`)) as {
  readFileSync(path: string): Uint8Array
}
const MODELS = [
  'cup',
  'bottle',
  'jar',
  'beaker',
  'flask',
  'testTube',
  'dropper',
] as const satisfies readonly ItemId[]

const round = (n: number) => Math.round(n * 1000) / 1000

/** The red-cabbage bench: five cups and one source per step (lessons/red-cabbage-ph). */
function redCabbageTray() {
  const cups = ['A', 'B', 'C', 'D', 'E'].map((c) => ({ id: `cup${c}`, item: 'cup' as ItemId }))
  return layoutBench(cups, [{ id: 'extract', item: 'jar' }]).tray
}

function profiles() {
  const items = Object.fromEntries(
    MODELS.map((id) => {
      const s = CATALOG[id]
      const ys = [...new Set(s.outer.map((p) => p[1]).filter((y) => y > s.base))]
      return [
        id,
        {
          outer: s.outer.map(([r, y]) => [round(r), round(y)]),
          inner: [s.base, ...ys].map((y) => [round(innerRadiusAt(s, y)), round(y)]),
          wall: s.wall,
          base: s.base,
          lip: s.lip,
          rim: round(rimY(s)),
        },
      ]
    }),
  )
  // The flat tray top sits half a millimetre below the items (stage3d `Tray`).
  return { units: 'mm', items, tray: { ...redCabbageTray(), top: -0.5, corner: 30 } }
}

describe('bench asset profiles', () => {
  it('assets/blender/profiles.json matches the catalog', async () => {
    const want = JSON.stringify(profiles(), null, 2) + '\n'
    await expect(want).toMatchFileSnapshot('../../../../../assets/blender/profiles.json')
  })
})

interface Mesh {
  name: string
  /** Vertex positions in mm, Y-up (as three.js reads them). */
  pts: [number, number, number][]
  tris: number
}

/** Just enough glTF 2.0 binary to read each mesh's positions and triangle count. */
function readGlb(file: string): { meshes: Mesh[]; bytes: number; json: Record<string, unknown> } {
  const buf = readFileSync(`public/bench/${file}`)
  const data = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  expect(data.getUint32(0, true)).toBe(0x46546c67) // "glTF"
  const jsonLen = data.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + jsonLen)))
  const bin = 20 + jsonLen + 8 // the binary chunk's data
  const meshes: Mesh[] = []
  for (const node of json.nodes as {
    name: string
    mesh?: number
    translation?: number[]
    rotation?: number[]
    scale?: number[]
  }[]) {
    if (node.mesh === undefined) continue
    // The script applies every transform: the vertices are already where they stand.
    expect(node.translation ?? [0, 0, 0]).toEqual([0, 0, 0])
    expect(node.rotation ?? [0, 0, 0, 1]).toEqual([0, 0, 0, 1])
    expect(node.scale ?? [1, 1, 1]).toEqual([1, 1, 1])
    const pts: Mesh['pts'] = []
    let tris = 0
    for (const prim of json.meshes[node.mesh].primitives) {
      const acc = json.accessors[prim.attributes.POSITION]
      const view = json.bufferViews[acc.bufferView]
      const at = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0)
      const stride = view.byteStride ?? 12
      for (let i = 0; i < acc.count; i++) {
        const o = at + i * stride
        pts.push([0, 4, 8].map((k) => data.getFloat32(bin + o + k, true) * 1000) as Mesh['pts'][0])
      }
      tris += (prim.indices === undefined ? acc.count : json.accessors[prim.indices].count) / 3
    }
    meshes.push({ name: node.name, pts, tris })
  }
  return { meshes, bytes: buf.byteLength, json }
}

type Band = readonly [from: number, to: number]
const inBand = (y: number, bands: readonly Band[]) => bands.some(([a, b]) => y >= a && y <= b)

/** Raised graduation marks: a band around each mark's height (the script's own sum, ±1.2 mm). */
function marks(item: ItemId, step: number, top: number, keep = (_y: number) => true): Band[] {
  const out: Band[] = []
  for (let ml = step; ml <= top + 1e-6; ml += step) {
    const y = levelForVolume(CATALOG[item], ml)
    if (keep(y)) out.push([y - 1.2, y + 1.2])
  }
  return out
}
const BEAKER_RIM = rimY(CATALOG.beaker)
const FLASK_RIM = rimY(CATALOG.flask)
const TUBE_RIM = rimY(CATALOG.testTube)

/**
 * Where the models leave the catalog outline on purpose, mm from the base: the cup's
 * moulded foot and stacking ledge, the bottle's petaloid base, grip ribs and neck
 * thread, the jar's punted base and thread, the beaker's spout, the flask's and test
 * tube's flared rims, raised graduation marks and the dropper's collar
 * (scripts/build-bench-assets.py).
 */
const FEATURES: Record<(typeof MODELS)[number], { outer: Band[]; inner: Band[] }> = {
  cup: {
    outer: [
      [0, 1.6],
      [5, 11],
    ],
    inner: [],
  },
  bottle: {
    outer: [
      [0, 12],
      [91, 131],
      [193, 202.5],
    ],
    inner: [],
  },
  jar: {
    outer: [
      [0, 1.5],
      [81, 88],
    ],
    inner: [],
  },
  beaker: {
    outer: [...marks('beaker', 50, 250), [BEAKER_RIM - 10, BEAKER_RIM + 0.01]],
    inner: [[BEAKER_RIM - 10, BEAKER_RIM + 0.01]],
  },
  flask: {
    outer: [...marks('flask', 50, 250), [FLASK_RIM - 4, FLASK_RIM + 0.01]],
    inner: [[FLASK_RIM - 4, FLASK_RIM + 0.01]],
  },
  testTube: { outer: [[TUBE_RIM - 5, TUBE_RIM + 0.01]], inner: [[TUBE_RIM - 5, TUBE_RIM + 0.01]] },
  dropper: {
    outer: [...marks('dropper', 0.25, 3, (y) => y > 32 && y < 106), [107, 113]],
    inner: [],
  },
}
const TOLERANCE = 0.5 // mm
const MAX_BYTES = 300 * 1024
const BUDGET: Record<string, number> = {
  cup: 2500,
  'cup-mid': 1200,
  bottle: 8000,
  'bottle-mid': 4000,
  jar: 5000,
  'jar-mid': 2500,
  beaker: 7000,
  'beaker-mid': 3500,
  flask: 7000,
  'flask-mid': 3500,
  testTube: 3000,
  'testTube-mid': 1500,
  dropper: 6000,
  'dropper-mid': 3500,
  tray: 2000,
  'tray-mid': 800,
}

/** Largest gap between the model and the catalog, ring by ring (rounded to 0.01 mm). */
function worstGap(
  pts: Mesh['pts'],
  bands: Band[],
  want: (y: number) => number,
  pick: 'max' | 'min',
) {
  const rings = new Map<number, number>()
  for (const [x, y, z] of pts) {
    const r = Math.hypot(x, z)
    if (r < 1e-3 || inBand(y, bands)) continue // the base or floor centre; the features
    const key = Math.round(y * 100) / 100
    const had = rings.get(key)
    rings.set(key, had === undefined ? r : Math[pick](had, r))
  }
  let worst = { gap: 0, y: 0 }
  const check = (y: number, r: number) => {
    const gap = Math.abs(r - want(y))
    if (gap > worst.gap) worst = { gap, y }
  }
  const sorted = [...rings].sort((a, b) => a[0] - b[0])
  sorted.forEach(([y, r], i) => {
    check(y, r)
    // Between two rings the wall is straight: a skipped catalog point shows up here.
    const next = sorted[i + 1]
    const mid = next && (y + next[0]) / 2
    if (next && !bands.some(([a, b]) => a < next[0] && b > y)) check(mid, (r + next[1]) / 2)
  })
  return { ...worst, rings: rings.size }
}

describe.each(MODELS)('the %s model', (item) => {
  const spec = CATALOG[item]
  for (const file of [item, `${item}-mid`]) {
    it(`${file}.glb keeps the catalog outline within ±0.5 mm outside its feature bands`, () => {
      const { meshes } = readGlb(`${file}.glb`)
      const outer = meshes.find((m) => m.name.endsWith('_outer'))!
      const inner = meshes.find((m) => m.name.endsWith('_inner'))!
      expect(outer && inner).toBeTruthy()
      // The rim bead above the top of the wall is the lip (profile.ts `wallOutline`).
      const rim = rimY(spec)
      const lip: Band = [rim + 1e-3, rim + 2 * Math.max(spec.lip, spec.wall / 2)]
      const outerBands = [...FEATURES[item].outer, lip]
      const o = worstGap(outer.pts, outerBands, (y) => outerRadiusAt(spec, y), 'max')
      expect(o.rings).toBeGreaterThanOrEqual(2)
      expect(o.gap, `outer at y = ${o.y} mm`).toBeLessThanOrEqual(TOLERANCE)
      // The inside from the floor to the rim.
      const inside = inner.pts.filter(([, y]) => y <= rim + 1e-3)
      const i = worstGap(inside, FEATURES[item].inner, (y) => innerRadiusAt(spec, y), 'min')
      expect(i.rings).toBeGreaterThanOrEqual(2)
      expect(i.gap, `inner at y = ${i.y} mm`).toBeLessThanOrEqual(TOLERANCE)
    })

    it(`${file}.glb stands on its base centre, Y-up, in metres, inside its budgets`, () => {
      const { meshes, bytes, json } = readGlb(`${file}.glb`)
      const pts = meshes.flatMap((m) => m.pts)
      const ys = pts.map((p) => p[1])
      // The centre from the plain body: features (a spout, marks, petal feet) and the rim
      // bead stand out on one side on purpose.
      const body = pts.filter(
        (p) => p[1] < rimY(spec) - 1e-3 && !inBand(p[1], FEATURES[item].outer),
      )
      const xs = body.map((p) => p[0])
      const zs = body.map((p) => p[2])
      expect(Math.min(...ys)).toBeCloseTo(0, 3)
      // Y-up in metres: as tall as the catalog item (a mm or a Z-up file would be far off).
      // A closed item (the dropper's bulb) ends at its rim; the rest carry a bead above it.
      expect(Math.max(...ys)).toBeGreaterThanOrEqual(rimY(spec) - 1e-3)
      expect(Math.max(...ys)).toBeLessThan(rimY(spec) + 3)
      expect((Math.max(...xs) + Math.min(...xs)) / 2).toBeCloseTo(0, 2)
      expect((Math.max(...zs) + Math.min(...zs)) / 2).toBeCloseTo(0, 2)
      expect(meshes.reduce((n, m) => n + m.tris, 0)).toBeLessThanOrEqual(BUDGET[file])
      expect(bytes).toBeLessThanOrEqual(MAX_BYTES)
      // Geometry only: the app draws its own glass (no textures, images or animation).
      expect(json.images ?? []).toEqual([])
      expect(json.textures ?? []).toEqual([])
      expect(json.animations ?? []).toEqual([])
    })
  }
})

describe('the tray model', () => {
  it('is built at the red-cabbage tray size the app stretches it from', () => {
    expect(MODEL_TRAY).toEqual({ width: redCabbageTray().width, depth: redCabbageTray().depth })
  })

  for (const file of ['tray', 'tray-mid']) {
    it(`${file}.glb has its floor at the tray top, a raised edge, and fits its budgets`, () => {
      const { meshes, bytes, json } = readGlb(`${file}.glb`)
      const pts = meshes.flatMap((m) => m.pts)
      const xs = pts.map((p) => p[0])
      const ys = pts.map((p) => p[1])
      const zs = pts.map((p) => p[2])
      // The 6 mm bevel of the procedural tray on each side.
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(MODEL_TRAY.width + 12, 1)
      expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(MODEL_TRAY.depth + 12, 1)
      expect(ys.filter((y) => Math.abs(y + 0.5) < 1e-3).length).toBeGreaterThan(8)
      expect(Math.min(...ys)).toBeCloseTo(-16.5, 2)
      expect(Math.max(...ys)).toBeGreaterThan(4)
      expect(meshes.reduce((n, m) => n + m.tris, 0)).toBeLessThanOrEqual(BUDGET[file])
      expect(bytes).toBeLessThanOrEqual(MAX_BYTES)
      expect(json.images ?? []).toEqual([])
    })
  }
})
