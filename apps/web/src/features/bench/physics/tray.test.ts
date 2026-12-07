/**
 * Nothing passes through the tray in Realistic (P8-122, docs/plans/bench-physics.md §12):
 * after hard knocks, a restored tipped session, a backend switch and "Stand it up", every
 * body's lowest collider point stays at the tray or above (−0.5 mm at most), and the drawn
 * glass is never more than 1 mm outside its collider (B-175).
 */
import { Quaternion, Vector3 } from 'three'
import { CATALOG, type ItemId } from '../catalog'
import { wallOutline } from '../profile'
import { HULL_SIDES, hullPoints, MM, silhouette } from './model'
import { Planck2D } from './planck2d'
import { createRapier3D } from './rapier3d'
import { bottle, FRAME_MS, settle, sweep, TRAY } from './physics-cases.test-utils'
import type { BodySpec, PhysicsBackend } from './types'

const VESSELS: ItemId[] = ['cup', 'jar', 'bottle', 'beaker', 'flask']
const TOL = 0.5

const vessel = (id: string, item: ItemId, x: number, volumeMl = 0): BodySpec => ({
  id,
  item,
  kind: 'vessel',
  x,
  z: -30,
  volumeMl,
  tipped: null,
})

const q = new Quaternion()
const v = new Vector3()

/** The lowest point of a body's collider outline above the tray, mm. */
function lowest3D(b: PhysicsBackend, id: string, item: ItemId): number {
  const p = b.pose(id)!
  q.set(p.q[0], p.q[1], p.q[2], p.q[3])
  const pts = hullPoints(item)
  let low = Infinity
  for (let i = 0; i < pts.length; i += 3) {
    v.set(pts[i], pts[i + 1], pts[i + 2]).applyQuaternion(q)
    low = Math.min(low, v.y / MM + p.y)
  }
  return low
}

function lowest2D(b: PhysicsBackend, id: string, item: ItemId): number {
  const p = b.pose(id)!
  q.set(p.q[0], p.q[1], p.q[2], p.q[3])
  let low = Infinity
  for (const poly of silhouette(item))
    for (const [x, y] of poly)
      for (const sx of [1, -1]) {
        v.set(x * sx, y, 0).applyQuaternion(q)
        low = Math.min(low, v.y / MM + p.y)
      }
  return low
}

/** Hard flicks from both sides, full and empty, through a row of every vessel. */
const ROW = (ml: number) => VESSELS.map((item, i) => vessel(item, item, -200 + i * 100, ml))

describe('Realistic: nothing rests below the tray (B-170, B-175)', () => {
  for (const ml of [0, 120])
    it(`3D: every body stays on the tray after hard flicks (${ml} mL)`, async () => {
      const b = await createRapier3D(TRAY)
      try {
        b.sync([...ROW(ml), bottle(400)])
        settle(b)
        sweep(b, -280, 280, 6000)
        sweep(b, 280, -280, 3000)
        for (const item of VESSELS) expect(lowest3D(b, item, item)).toBeGreaterThanOrEqual(-TOL)
        // Stand every one up again: on the tray, not in it.
        for (const item of VESSELS) b.standUp(item)
        settle(b)
        for (const item of VESSELS) expect(lowest3D(b, item, item)).toBeGreaterThanOrEqual(-TOL)
      } finally {
        b.dispose()
      }
    })

  it('3D: a restored tipped session and a backend switch lie on the tray', async () => {
    const b = await createRapier3D(TRAY)
    const c = await createRapier3D(TRAY)
    try {
      b.sync(
        VESSELS.map((item, i) => ({
          ...vessel(item, item, -200 + i * 100),
          tipped: { x: 0, z: 1 },
        })),
      )
      for (const item of VESSELS) expect(lowest3D(b, item, item)).toBeGreaterThanOrEqual(-TOL)
      c.sync(ROW(0))
      c.restore(b.snapshot())
      settle(c)
      for (const item of VESSELS) expect(lowest3D(c, item, item)).toBeGreaterThanOrEqual(-TOL)
    } finally {
      b.dispose()
      c.dispose()
    }
  })

  for (const ml of [0, 120])
    it(`2D: every body stays on the tray after hard flicks (${ml} mL)`, () => {
      const b = new Planck2D(TRAY)
      b.sync([...ROW(ml), bottle(400)])
      settle(b)
      sweep(b, -280, 280, 6000)
      sweep(b, 280, -280, 3000)
      for (const item of VESSELS) expect(lowest2D(b, item, item)).toBeGreaterThanOrEqual(-TOL)
      for (const item of VESSELS) b.standUp(item)
      for (let i = 0; i < 5; i++) b.step(FRAME_MS)
      settle(b)
      for (const item of VESSELS) expect(lowest2D(b, item, item)).toBeGreaterThanOrEqual(-TOL)
    })

  it('2D: a restored tipped session lies on the tray', () => {
    const b = new Planck2D(TRAY)
    b.sync(
      VESSELS.map((item, i) => ({ ...vessel(item, item, -200 + i * 100), tipped: { x: 1, z: 0 } })),
    )
    const c = new Planck2D(TRAY)
    c.sync(ROW(0))
    c.restore(b.snapshot())
    settle(c)
    for (const item of VESSELS) expect(lowest2D(c, item, item)).toBeGreaterThanOrEqual(-TOL)
  })
})

describe('the drawn glass stays within 1 mm of its collider (B-175)', () => {
  for (const item of VESSELS)
    it(`3D ${item}`, () => {
      // The hull's rings: the radius inside each 16-gon (its apothem), by height.
      const pts = hullPoints(item)
      const rings = new Map<number, number>()
      for (let i = 0; i < pts.length; i += 3) {
        const y = Math.round((pts[i + 1] / MM) * 1000) / 1000
        const r = Math.hypot(pts[i] / MM, pts[i + 2] / MM) / (CATALOG[item].stretchX ?? 1)
        rings.set(y, Math.max(rings.get(y) ?? 0, r))
      }
      const ys = [...rings.keys()].sort((a, b) => a - b)
      const apothem = (y: number) => {
        const at = (k: number) => rings.get(ys[k])! * Math.cos(Math.PI / HULL_SIDES)
        if (y <= ys[0]) return at(0)
        for (let k = 1; k < ys.length; k++)
          if (y <= ys[k]) {
            const t = (y - ys[k - 1]) / (ys[k] - ys[k - 1])
            return at(k - 1) + (at(k) - at(k - 1)) * t
          }
        return -Infinity
      }
      for (const [r, y] of wallOutline(CATALOG[item])) {
        expect(y).toBeLessThanOrEqual(ys[ys.length - 1] + 1)
        expect(r).toBeLessThanOrEqual(apothem(Math.min(y, ys[ys.length - 1])) + 1)
      }
    })
})
