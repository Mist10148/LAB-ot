import { describe, expect, it } from 'vitest'
import { Group, Mesh, MeshStandardMaterial, Quaternion, Raycaster, Vector3 } from 'three'
import { CATALOG } from '@/features/bench/catalog'
import { levelForVolume } from '@/features/bench/profile'
import { liquidGeometry, MM } from './geometry'
import { benchDirectionToWorld, findGravityFrame } from './gravityFrame'

describe('liquid surface from above', () => {
  it('has a visible front-facing surface across the cup', () => {
    const level = levelForVolume(CATALOG.cup, 45)
    const geometry = liquidGeometry(CATALOG.cup, level, 32)!
    const mesh = new Mesh(geometry, new MeshStandardMaterial())
    mesh.updateMatrixWorld(true)
    for (const x of [0.005, 0.015, -0.015]) {
      const hits = new Raycaster(new Vector3(x, 0.2, 0.003), new Vector3(0, -1, 0)).intersectObject(
        mesh,
      )
      expect(hits.length).toBeGreaterThan(0)
      expect(hits[0].point.y).toBeCloseTo(level * MM, 3)
      expect(hits[0].face!.normal.y).toBeGreaterThan(0.9)
    }
    geometry.dispose()
    mesh.material.dispose()
  })

  it('keeps the surface level with the mat when the camera looks down and a cup tilts', () => {
    const frame = new Group()
    frame.name = 'liquid-gravity-frame'
    frame.rotation.x = -Math.PI / 2
    frame.scale.setScalar(0.56)
    const tray = new Group()
    const vessel = new Group()
    const liquid = new Group()
    frame.add(tray, vessel)
    vessel.add(liquid)
    frame.updateMatrixWorld(true)

    const gravityFrame = findGravityFrame(liquid)
    expect(gravityFrame).toBe(frame)
    const worldUp = () =>
      benchDirectionToWorld(new Vector3(0, 1, 0), gravityFrame, new Quaternion())
    const localUp = () =>
      worldUp().applyQuaternion(liquid.getWorldQuaternion(new Quaternion()).invert())
    expect(localUp().distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-6)

    vessel.rotation.z = Math.PI / 4
    frame.updateMatrixWorld(true)
    expect(localUp().distanceTo(new Vector3(Math.SQRT1_2, Math.SQRT1_2, 0))).toBeLessThan(1e-6)
  })
})
