/**
 * The 3D bench's studio (P8-33, P8-34, BENCH-ART §4): one key, fill and rim light that
 * match the 2D drawing's light direction, a softbox environment built in code (drei
 * Lightformers, no HDRI download: the app works offline), neutral tone mapping, soft
 * grounding shadows and a real-looking lab tray. In AR, WebXR light estimation takes
 * over where the phone supports it.
 */
import { useEffect, useMemo, useState } from 'react'
import { useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import { useXR } from '@react-three/xr'
import {
  CanvasTexture,
  NeutralToneMapping,
  Shape,
  SRGBColorSpace,
  type Group,
  type Object3D,
} from 'three'
import { XREstimatedLight } from 'three/examples/jsm/webxr/XREstimatedLight.js'
import { MM, MODEL_TRAY, trayModelFits } from './geometry'
import { modelFile, useBenchModel } from './items3d'

/** The light direction shared with the 2D bench: key from the upper left, in front. */
export const KEY_LIGHT = { azimuthDeg: -35, elevationDeg: 50 }
/** Exposure for the neutral tone curve (liquids stay within ΔE00 7 of the table). */
export const EXPOSURE = 1.1

const toDir = (az: number, el: number, dist: number): [number, number, number] => {
  const a = (az * Math.PI) / 180
  const e = (el * Math.PI) / 180
  return [Math.sin(a) * Math.cos(e) * dist, Math.sin(e) * dist, Math.cos(a) * Math.cos(e) * dist]
}

let backdrops: Record<'light' | 'dark', CanvasTexture> | null = null
/** The warm backdrop as a vertical gradient (matches `.bench-backdrop` in index.css). */
function backdropTexture(dark: boolean) {
  if (!backdrops) {
    const make = (top: string, bottom: string) => {
      const c = document.createElement('canvas')
      c.width = 2
      c.height = 256
      const ctx = c.getContext('2d')!
      const g = ctx.createLinearGradient(0, 0, 0, 256)
      g.addColorStop(0, top)
      g.addColorStop(1, bottom)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 2, 256)
      const t = new CanvasTexture(c)
      t.colorSpace = SRGBColorSpace
      return t
    }
    // Light: Direction E's paper fading into its grid blue, a shade deeper than the tray
    // so clear glass on it still has something to read against.
    backdrops = { light: make('#efe9df', '#d9dfe7'), dark: make('#232850', '#141831') }
  }
  return backdrops[dark ? 'dark' : 'light']
}

/**
 * The backdrop drawn inside the scene for the plain 3D view: real glass (transmission)
 * shows what is rendered behind it, and a transparent canvas has nothing there. Over
 * the camera feed and in AR the canvas stays transparent.
 */
export function Backdrop({ dark }: { dark: boolean }) {
  const scene = useThree((s) => s.scene)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    scene.background = backdropTexture(dark)
    invalidate()
    return () => {
      scene.background = null
    }
  }, [scene, dark, invalidate])
  return null
}

/** Neutral tone mapping and sRGB output, set on purpose (BENCH-ART §3). */
export function ToneMapping() {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    gl.toneMapping = NeutralToneMapping
    gl.toneMappingExposure = EXPOSURE
    gl.outputColorSpace = SRGBColorSpace
    invalidate()
  }, [gl, invalidate])
  return null
}

/** Key, fill and rim lights plus a softbox environment. Hidden while AR light estimation runs. */
export function StudioLights({
  envResolution,
  estimated,
}: {
  envResolution: number
  estimated: boolean
}) {
  if (estimated) return null
  return (
    <>
      <hemisphereLight args={['#fffaf2', '#e8ddd0', 0.35]} />
      <directionalLight
        position={toDir(KEY_LIGHT.azimuthDeg, KEY_LIGHT.elevationDeg, 1.2)}
        intensity={1.6}
        color="#fff6ec"
      />
      <directionalLight position={toDir(70, 25, 1)} intensity={0.55} color="#eef4ff" />
      <directionalLight position={toDir(180, 55, 1)} intensity={0.8} color="#ffffff" />
      <Environment resolution={envResolution} frames={1} background={false}>
        {/* A warm room around the panels: without it the environment is black wherever
            there is no panel, and glass floors reflect that black as dark patches. */}
        <color attach="background" args={['#b9ad9f']} />
        {/* A warm studio: a big soft key panel upper left, a cool strip right, a top fill. */}
        <Lightformer
          form="rect"
          intensity={2.2}
          color="#fff3e2"
          position={toDir(-35, 45, 3)}
          scale={[3, 2, 1]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.9}
          color="#e7f0ff"
          position={toDir(75, 20, 3)}
          scale={[0.6, 3, 1]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="circle"
          intensity={1.2}
          color="#ffffff"
          position={[0, 3, 0]}
          scale={2}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="ring"
          intensity={0.6}
          color="#ffe9d6"
          position={toDir(180, 30, 3)}
          scale={2.5}
          target={[0, 0, 0]}
        />
      </Environment>
    </>
  )
}

let bakedShadow: CanvasTexture | null = null
/** A soft round shadow drawn once on a canvas: the Low preset's grounding (BENCH-ART §8). */
function bakedShadowTexture() {
  if (bakedShadow) return bakedShadow
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32)
  g.addColorStop(0, 'rgba(59,42,31,0.42)')
  g.addColorStop(0.55, 'rgba(59,42,31,0.18)')
  g.addColorStop(1, 'rgba(59,42,31,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  bakedShadow = new CanvasTexture(c)
  return bakedShadow
}

/** A baked shadow disc under one item (Low), offset down-right like the 2D shadow. */
export function BakedShadow({ radius }: { radius: number }) {
  const tex = useMemo(() => bakedShadowTexture(), [])
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[radius * 0.15 * MM, 0.0006, radius * 0.1 * MM]}
      renderOrder={0}
    >
      <planeGeometry args={[radius * 2.6 * MM, radius * 2.6 * MM]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

/** Contact shadows for the whole tray (High, Medium), re-rendered only when something moves. */
export function TrayShadows({
  width,
  depth,
  moving,
  version,
  soft = false,
}: {
  width: number
  depth: number
  moving: boolean
  version: number
  /** High-poly: a softer, wider contact shadow (P8-56). */
  soft?: boolean
}) {
  return (
    <ContactShadows
      key={moving ? 'moving' : `still-${version}`}
      // Between the tray top (−0.5 mm) and the item bases (0): never inside a glass base.
      position={[0, -0.0002, 0]}
      scale={[width * MM * 1.1, depth * MM * 1.1]}
      resolution={512}
      frames={moving ? Infinity : 1}
      blur={soft ? 3 : 2}
      far={soft ? 0.26 : 0.22}
      opacity={0.6}
      color="#3b2a1f"
    />
  )
}

/** A rounded rectangle as a Shape (tray top and lip), metres. */
function roundedRect(w: number, d: number, r: number) {
  const s = new Shape()
  const x = -w / 2
  const y = -d / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + d - r)
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d)
  s.lineTo(x + r, y + d)
  s.quadraticCurveTo(x, y + d, x, y + d - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

/**
 * A lab tray: a slightly rough, warm-white plastic slab with a rounded, bevelled edge,
 * sitting just below y = 0 so items stand on its top face.
 */
export function Tray({
  width,
  depth,
  dark,
  segments = 16,
}: {
  width: number
  depth: number
  dark: boolean
  /** Detail level: above Low, the moulded tray model where it fits the layout (P8-203). */
  segments?: number
}) {
  const shape = useMemo(() => roundedRect(width * MM, depth * MM, 0.03), [width, depth])
  const model = useBenchModel(trayModelFits(width, depth) ? modelFile('tray', segments) : null)
  const color = dark ? '#ded6cc' : '#f4ece2'
  if (model)
    return (
      <mesh
        geometry={model}
        scale={[width / MODEL_TRAY.width, 1, depth / MODEL_TRAY.depth]}
        renderOrder={0}
      >
        <meshStandardMaterial color={color} roughness={0.72} metalness={0} />
      </mesh>
    )
  return (
    // The slab is 12 mm thick plus a 4 mm bevel: its top face sits half a millimetre
    // below y = 0, so item bases never z-fight with it.
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.0165, 0]} renderOrder={0}>
      <extrudeGeometry
        args={[
          shape,
          {
            depth: 0.012,
            bevelEnabled: true,
            bevelThickness: 0.004,
            bevelSize: 0.006,
            bevelSegments: 4,
            curveSegments: 12,
          },
        ]}
      />
      <meshStandardMaterial color={color} roughness={0.72} metalness={0} />
    </mesh>
  )
}

/**
 * WebXR light estimation (BENCH-ART §4): when the session granted `light-estimation`,
 * a real-world light probe replaces the studio lights so items match the room.
 * Reports whether estimation is running.
 */
export function ArLightEstimation({ onActive }: { onActive: (on: boolean) => void }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const session = useXR((s) => s.session)
  const [light, setLight] = useState<Group | null>(null)
  useEffect(() => {
    if (!session) return
    const features = (session as XRSession & { enabledFeatures?: string[] }).enabledFeatures
    if (features && !features.includes('light-estimation')) return
    const est = new XREstimatedLight(gl)
    const start = () => {
      scene.add(est as unknown as Object3D)
      if (est.environment) scene.environment = est.environment
      setLight(est as unknown as Group)
      onActive(true)
    }
    const end = () => {
      scene.remove(est as unknown as Object3D)
      setLight(null)
      onActive(false)
    }
    est.addEventListener('estimationstart', start)
    est.addEventListener('estimationend', end)
    return () => {
      est.removeEventListener('estimationstart', start)
      est.removeEventListener('estimationend', end)
      end()
      est.dispose()
    }
  }, [session, gl, scene, onActive])
  void light
  return null
}

/**
 * Asks for `light-estimation` (optional) when entering AR: @react-three/xr has no switch
 * for it, and its custom session init would also replace the DOM overlay root.
 */
export async function withLightEstimation<T>(enter: () => Promise<T>): Promise<T> {
  const xr = navigator.xr as (XRSystem & { requestSession: XRSystem['requestSession'] }) | undefined
  if (!xr) return enter()
  const original = xr.requestSession.bind(xr)
  xr.requestSession = (mode: XRSessionMode, init: XRSessionInit = {}) =>
    original(mode, {
      ...init,
      optionalFeatures: [...(init.optionalFeatures ?? []), 'light-estimation'],
    })
  try {
    return await enter()
  } finally {
    xr.requestSession = original
  }
}

/**
 * No tray and no camera (P8-171): a plain table top under the items, wider than the work
 * area, its top half a millimetre below y = 0 like the tray's.
 */
export function TableTop({ width, depth, dark }: { width: number; depth: number; dark: boolean }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.0005, 0]} renderOrder={0}>
      <planeGeometry args={[width * 1.8 * MM, depth * 2.4 * MM]} />
      <meshStandardMaterial color={dark ? '#6b5a4c' : '#e8d9c6'} roughness={0.85} metalness={0} />
    </mesh>
  )
}

/**
 * The invisible work area on a real surface (P8-171): items stay inside it; its faint
 * outline shows only while something is dragged, so the group sees where it may go.
 */
export function WorkArea({
  width,
  depth,
  visible,
}: {
  width: number
  depth: number
  visible: boolean
}) {
  const points = useMemo(() => {
    const w = (width * MM) / 2
    const d = (depth * MM) / 2
    return new Float32Array([-w, 0, -d, w, 0, -d, w, 0, d, -w, 0, d])
  }, [width, depth])
  if (!visible) return null
  return (
    <lineLoop position={[0, 0.0008, 0]} renderOrder={1}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[points, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#ffffff" transparent opacity={0.55} depthWrite={false} />
    </lineLoop>
  )
}
