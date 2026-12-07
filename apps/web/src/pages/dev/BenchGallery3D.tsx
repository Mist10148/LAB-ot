/**
 * The 3D half of the bench gallery (P8-39): one canvas per section, each cell an item on
 * the studio tray in its state, frozen at a fixed moment so screenshots are stable.
 * Lazy-loaded (three.js); development only.
 */
import { useMemo, useRef } from 'react'
import { Canvas } from '@react-three/fiber'
import { Color, Vector3, type Group } from 'three'
import { CATALOG, itemHeight } from '@/features/bench/catalog'
import { liquidTable } from '@/features/bench/liquids'
import { levelForVolume, rimY } from '@/features/bench/profile'
import type { Quality } from '@/lib/graphics'
import { Label3D } from '@/features/virtual/Label3D'
import { QualityContext, Spill3D } from '@/features/virtual/scene3d'
import { leanLift, pivotOf } from '@/features/bench/restPose'
import { Balloon3D, Bubbles, PourStream, Precipitate } from '@/features/virtual/three/effects3d'
import { MM } from '@/features/virtual/three/geometry'
import { ItemShell, Liquid3D, liquidRadiusAt } from '@/features/virtual/three/items3d'
import {
  Backdrop,
  BakedShadow,
  StudioLights,
  ToneMapping,
  Tray,
  TrayShadows,
} from '@/features/virtual/three/stage3d'
import type { Cell } from './galleryCells'

const table = liquidTable({
  colorTable: [
    ['red', 190, 30, 60],
    ['red_pink', 215, 70, 130],
    ['violet', 140, 60, 150],
    ['purple', 100, 55, 140],
    ['blue', 55, 75, 165],
    ['blue_green', 40, 125, 140],
    ['green', 70, 145, 70],
    ['yellow', 205, 195, 70],
  ].map(([label, r, g, b]) => ({
    label: label as string,
    name: { en: label as string, fil: label as string },
    phRange: '',
    rgb: [r as number, g as number, b as number],
    class: 'neutral' as const,
  })),
})

const EVENT = { vessel: '', source: '', addedMl: 0, state: null, volumeMl: 0, seq: 7 }
const TIMING = { delayMs: 0, durationMs: 4000, settleMs: 2000 }

function CellItem({
  cell,
  x,
  still,
  low,
}: {
  cell: Cell
  x: number
  still: boolean
  low: boolean
}) {
  const spec = CATALOG[cell.item]
  const liquid = cell.liquid ? (table.get(cell.liquid) ?? null) : null
  const volume = cell.volumeMl ?? 0
  const level = levelForVolume(spec, volume)
  const look = { segments: low ? 16 : 48, realistic: !low, still }
  const event = {
    ...EVENT,
    effects: cell.effects ?? [],
    timing: TIMING,
    precipitate: cell.precipitate,
  }
  const color = (s?: string) => {
    const l = s ? table.get(s) : undefined
    return l
      ? new Color().setRGB(l.rgb[0] / 255, l.rgb[1] / 255, l.rgb[2] / 255, 'srgb')
      : new Color()
  }
  const top =
    cell.item === 'balloon'
      ? 40 + 160 * (cell.fill ?? 0)
      : (cell.tilt ?? 0) > 45
        ? Math.max(...spec.outer.map(([r]) => r)) * 2
        : itemHeight(spec)
  // Job D: a lean to the right about the base edge (wobble or tipped), and a spill.
  const edge = pivotOf(cell.item) * MM
  const tilt = ((cell.tilt ?? 0) * Math.PI) / 180
  // Lifted so the lowest drawn point rests on the tray, as on the bench (§12).
  const lift = leanLift(cell.item, cell.tilt ?? 0) * MM
  const spill = cell.spill ? table.get(cell.spill.liquid) : undefined
  const inner = useRef<Group>(null)
  const outer = useRef<Group>(null)
  return (
    <group position={[x * MM, 0, 0]} ref={outer}>
      {low && <BakedShadow radius={Math.max(spec.footprint, 12)} />}
      {cell.spill && spill && (
        <Spill3D item={cell.item} ml={cell.spill.ml} rgb={spill.rgb} inner={inner} group={outer} />
      )}
      <group position={[edge, lift, 0]} rotation={[0, 0, -tilt]}>
        <group position={[-edge, 0, 0]} ref={inner}>
          {cell.item === 'balloon' ? (
            <Balloon3D inflated fill={cell.fill ?? 0} topY={3} segments={look.segments} still />
          ) : (
            <ItemShell item={cell.item} look={look} outline={cell.highlight ?? null} />
          )}
          {liquid && volume > 0 && (
            <Liquid3D
              item={cell.item}
              volumeMl={volume}
              liquid={liquid}
              look={{ ...look, still: true }}
            />
          )}
          {liquid && cell.effects?.some((e) => e === 'bubbles' || e === 'fizz') && (
            <Bubbles
              event={event}
              radius={liquidRadiusAt(cell.item, level)}
              floor={spec.base + 1}
              level={level}
              fizz={!!cell.effects?.includes('fizz')}
              bubbles={!!cell.effects?.includes('bubbles')}
              still={still}
              at={1700}
            />
          )}
          {cell.effects?.includes('precipitate') && (
            <Precipitate
              event={event}
              color={color(cell.precipitate)}
              radius={liquidRadiusAt(cell.item, level)}
              floor={spec.base}
              level={level}
              still={still}
              at={5200}
            />
          )}
        </group>
      </group>
      {cell.pouring && liquid && (
        <PourStream
          from={new Vector3(-0.02, (rimY(spec) + 70) * MM, 0)}
          to={new Vector3(0, (level + 1) * MM, 0)}
          color={color(cell.stream ?? cell.liquid ?? undefined)}
          opacity={(cell.stream ? table.get(cell.stream) : liquid)?.opacity ?? liquid.opacity}
        />
      )}
      <Label3D text={cell.title} position={[0, (top + 24) * MM, 0]} highlight={!!cell.highlight} />
    </group>
  )
}

export function GalleryRow3D({
  cells,
  quality,
  dark,
  camera = 'default',
}: {
  cells: Cell[]
  quality: Quality
  dark: boolean
  /** `low`: from just above the tray, to the side, where a sunk item shows plainly. */
  camera?: 'default' | 'low'
}) {
  const low = quality.tier === 'low'
  // Real sizes side by side: each cell as wide as its item, plus air.
  const xs = useMemo(() => {
    let x = 0
    return cells.map((c) => {
      const w = Math.max(CATALOG[c.item].footprint * 2, c.item === 'balloon' ? 150 : 60) + 30
      const at = x + w / 2
      x += w
      return at
    })
  }, [cells])
  const width = (xs.at(-1) ?? 0) + 90
  const height =
    Math.max(...cells.map((c) => (c.item === 'balloon' ? 220 : itemHeight(CATALOG[c.item])))) + 50
  const dist = Math.max(width * 0.7, height * 1.9) * MM
  return (
    <div className="h-56 w-full overflow-hidden rounded-2xl" data-gallery-3d>
      <Canvas
        dpr={quality.dpr}
        frameloop="demand"
        gl={{ antialias: quality.antialias, preserveDrawingBuffer: true }}
        camera={{
          position:
            camera === 'low'
              ? [dist * 0.25, 25 * MM, dist]
              : [0, height * 0.45 * MM + dist * 0.38, dist],
          fov: 30,
          near: 0.01,
          far: 20,
        }}
        onCreated={({ camera: c }) => c.lookAt(0, (camera === 'low' ? 20 : height * 0.38) * MM, 0)}
      >
        <ToneMapping />
        <Backdrop dark={dark} />
        <QualityContext.Provider value={quality}>
          <StudioLights envResolution={low ? 128 : 256} estimated={false} />
          <group position={[(-width / 2 + 45) * MM, 0, 0]}>
            {cells.map((c, i) => (
              <CellItem key={c.key} cell={c} x={xs[i]} still={!quality.animations} low={low} />
            ))}
          </group>
          <Tray width={width} depth={200} dark={dark} />
          {!low && <TrayShadows width={width} depth={200} moving={false} version={cells.length} />}
        </QualityContext.Provider>
      </Canvas>
    </div>
  )
}
