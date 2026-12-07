/**
 * Synthetic training pictures (P8-141, docs/plans/detection-data.md §3), development only:
 *   /dev/synth?seed=N&size=640
 * draws one seeded scene of bench items with the bench's own 3D models, and exposes every
 * item's exact box (its vertices projected through the camera) on `window.__synth`, for
 * apps/web/scripts/synth-render.ts to save as a PNG and YOLO labels. Lazy (three.js).
 */
import { useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Color, Vector3, type Group, type Mesh } from 'three'
import { CATALOG, type ItemId } from '@/features/bench/catalog'
import { levelForVolume } from '@/features/bench/profile'
import { QualityContext } from '@/features/virtual/scene3d'
import { MM } from '@/features/virtual/three/geometry'
import { ItemShell, Liquid3D } from '@/features/virtual/three/items3d'
import { resolveGraphics } from '@/lib/graphics'
import { DEFAULT_GRAPHICS, detailForPreset } from '@/lib/settings'
import { boxFromPoints, makeScene, type SynthScene } from './synthScene'

declare global {
  interface Window {
    __synth?: {
      ready: boolean
      width: number
      height: number
      boxes: { item: ItemId; x1: number; y1: number; x2: number; y2: number }[]
    }
  }
}

const v = new Vector3()

/** After a few frames, projects every vertex of each item to the screen: its exact box. */
function Boxes({ scene, groups }: { scene: SynthScene; groups: { current: (Group | null)[] } }) {
  const { camera, size } = useThree()
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current !== 4) return
    const boxes: NonNullable<Window['__synth']>['boxes'] = []
    scene.items.forEach((it, i) => {
      const g = groups.current[i]
      if (!g) return
      g.updateWorldMatrix(true, true)
      const pts: { x: number; y: number }[] = []
      g.traverse((o) => {
        const m = o as Mesh
        const pos = m.isMesh ? m.geometry?.getAttribute('position') : null
        if (!pos || !m.visible) return
        const step = Math.max(1, Math.floor(pos.count / 2000))
        for (let k = 0; k < pos.count; k += step) {
          v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld).project(camera)
          pts.push({ x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height })
        }
      })
      const b = boxFromPoints(pts, size.width, size.height)
      if (b) boxes.push({ item: it.item, ...b })
    })
    window.__synth = { ready: true, width: size.width, height: size.height, boxes }
  })
  return null
}

export function SynthPage() {
  const [params] = useSearchParams()
  const seed = Number(params.get('seed') ?? 1)
  const px = Number(params.get('size') ?? 640)
  const scene = useMemo(() => makeScene(seed), [seed])
  const groups = useRef<(Group | null)[]>([])
  const quality = useMemo(
    () => ({
      ...resolveGraphics(
        { ...DEFAULT_GRAPHICS, preset: 'high', modelDetail: detailForPreset('high') },
        {
          webgl: true,
          deviceMemory: 8,
          cores: 8,
          devicePixelRatio: 1,
          screenWidth: 1440,
          screenHeight: 900,
        },
      ),
      animations: false,
      dpr: 1,
    }),
    [],
  )
  useEffect(() => {
    window.__synth = undefined
  }, [seed])
  const { dist, elev, azim } = scene.camera
  const cam: [number, number, number] = [
    Math.sin(azim) * Math.cos(elev) * dist * MM,
    Math.sin(elev) * dist * MM,
    Math.cos(azim) * Math.cos(elev) * dist * MM,
  ]
  const rgb = (c: number[]) => new Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, 'srgb')
  const look = { segments: 48, realistic: true, still: true }
  return (
    <div data-testid="synth" style={{ width: px, height: px }}>
      <Canvas
        dpr={1}
        frameloop="always"
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        camera={{ position: cam, fov: 45, near: 0.01, far: 20 }}
        onCreated={({ camera }) => camera.lookAt(0, 0.04, 0)}
      >
        <color attach="background" args={[rgb(scene.background)]} />
        <ambientLight intensity={0.4 * scene.light} />
        <directionalLight position={[0.6, 1.2, 0.4]} intensity={1.6 * scene.light} />
        <directionalLight position={[-0.8, 0.6, -0.5]} intensity={0.5 * scene.light} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.0005, 0]}>
          <planeGeometry args={[1.6, 1.2]} />
          <meshStandardMaterial color={rgb(scene.table)} roughness={0.8} />
        </mesh>
        <QualityContext.Provider value={quality}>
          {scene.items.map((it, i) => {
            const spec = CATALOG[it.item]
            const ml = spec.capacityMl * it.fill
            return (
              <group
                key={i}
                ref={(g) => {
                  groups.current[i] = g
                }}
                position={[it.x * MM, 0, it.z * MM]}
                rotation={[0, it.turn, 0]}
              >
                <ItemShell item={it.item} look={look} outline={null} />
                {it.liquid && levelForVolume(spec, ml) > spec.base && (
                  <Liquid3D
                    item={it.item}
                    volumeMl={ml}
                    liquid={{
                      id: 'synth',
                      name: { en: 'liquid' },
                      rgb: it.liquid,
                      opacity: 0.6,
                      turbidity: 0,
                      source: 'synthetic',
                    }}
                    look={look}
                  />
                )}
              </group>
            )
          })}
        </QualityContext.Provider>
        <Boxes scene={scene} groups={groups} />
      </Canvas>
    </div>
  )
}
