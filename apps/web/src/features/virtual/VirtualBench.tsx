/**
 * Virtual Mode / mixed-reality bench (P5). Procedural low-poly apparatus (no external
 * assets) rendered with React Three Fiber. Uses WebXR immersive-ar with hit-test when
 * available, otherwise a plain 3D view with orbit controls (fallback chain, ARCHITECTURE §6).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { createXRStore, XR, useXR, useXRHitTest } from '@react-three/xr'
import { Color, Matrix4, Vector3, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useCapabilities } from '@/lib/capabilities'
import { flags } from '@/lib/flags'

export interface BenchCup {
  id: string
  label: string
  /** CSS color of the liquid (e.g. "rgb(100,55,140)"). */
  color: string
}

export interface BenchSource {
  id: string
  label: string
  icon?: string
}

const xrStore = createXRStore({ emulate: false })

function Liquid({ color }: { color: string }) {
  const ref = useRef<Mesh>(null)
  const target = useMemo(() => new Color(color), [color])
  useFrame((_, dt) => {
    const mat = ref.current?.material as MeshStandardMaterial | undefined
    if (mat) mat.color.lerp(target, Math.min(1, dt * 3))
  })
  return (
    <mesh ref={ref} position={[0, 0.03, 0]}>
      <cylinderGeometry args={[0.028, 0.024, 0.05, 24]} />
      <meshStandardMaterial color={color} transparent opacity={0.9} />
    </mesh>
  )
}

function Cup({
  cup,
  x,
  selected,
  onClick,
}: {
  cup: BenchCup
  x: number
  selected: boolean
  onClick: () => void
}) {
  return (
    <group position={[x, 0, 0]} onClick={onClick}>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.034, 0.028, 0.08, 24, 1, true]} />
        <meshStandardMaterial color={selected ? '#fde047' : '#e2e8f0'} transparent opacity={0.35} />
      </mesh>
      <Liquid color={cup.color} />
      <Html position={[0, 0.11, 0]} center distanceFactor={0.6}>
        <span className="rounded bg-sun-300 px-1.5 text-xs font-extrabold text-ink">
          {cup.label}
        </span>
      </Html>
    </group>
  )
}

function Balloon({ inflated }: { inflated: boolean }) {
  const ref = useRef<Group>(null)
  useFrame((_, dt) => {
    const g = ref.current
    if (!g) return
    const s = g.scale.x + ((inflated ? 1 : 0.25) - g.scale.x) * Math.min(1, dt * 1.5)
    g.scale.setScalar(s)
  })
  return (
    <group>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.03, 0.035, 0.12, 24]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.5} />
      </mesh>
      <group ref={ref} position={[0, 0.17, 0]} scale={0.25}>
        <mesh>
          <sphereGeometry args={[0.07, 24, 24]} />
          <meshStandardMaterial color="#ef4444" />
        </mesh>
      </group>
    </group>
  )
}

const m4 = new Matrix4()
const v3 = new Vector3()

/**
 * AR placement: in an immersive session the tray follows the hit-test point until the
 * first tap places it. Only that tap places it (it never also pours), and nothing is
 * placed by taps in the normal 3D view. `children` gets whether taps should act.
 */
function Placement({ children }: { children: (interactive: boolean) => ReactNode }) {
  const ref = useRef<Group>(null)
  const session = useXR((s) => s.session)
  const [placed, setPlaced] = useState(false)
  // Leaving AR puts the tray back at the origin for the 3D view.
  useEffect(() => {
    if (session) return
    setPlaced(false)
    ref.current?.position.set(0, 0, 0)
  }, [session])
  useXRHitTest(
    (results, getWorldMatrix) => {
      if (!session || placed || !results.length || !ref.current) return
      getWorldMatrix(m4, results[0])
      v3.setFromMatrixPosition(m4)
      ref.current.position.copy(v3)
    },
    'viewer',
    'plane',
  )
  const placing = !!session && !placed
  return (
    <group ref={ref} onClick={placing ? () => setPlaced(true) : undefined}>
      {children(!placing)}
    </group>
  )
}

/**
 * Tap a source, then tap a cup to "pour". For the balloon lesson, tap the bottle.
 */
export function VirtualBench({
  cups,
  sources,
  balloon,
  onPour,
}: {
  cups: BenchCup[]
  sources: BenchSource[]
  balloon?: { inflated: boolean }
  onPour: (sourceId: string | null, cupId: string | null) => void
}) {
  const { t } = useTranslation()
  // VITE_FEATURE_WEBXR=false hides AR even on capable phones.
  const webxrAR = useCapabilities((s) => s.webxrAR) && flags.webxr
  const [picked, setPicked] = useState<string | null>(sources[0]?.id ?? null)
  // Only keep a choice that still exists in this step's sources.
  const source = sources.some((s) => s.id === picked) ? picked : (sources[0]?.id ?? null)
  const setSource = setPicked
  const spacing = 0.09
  const offset = ((cups.length - 1) * spacing) / 2

  const scene = (interactive: boolean) => (
    <>
      <ambientLight intensity={0.8} />
      <directionalLight position={[0.5, 1, 0.5]} intensity={1.2} />
      {cups.map((c, i) => (
        <Cup
          key={c.id}
          cup={c}
          x={i * spacing - offset}
          selected={false}
          onClick={() => interactive && onPour(source, c.id)}
        />
      ))}
      {balloon && (
        <group onClick={() => interactive && onPour(source, null)}>
          <Balloon inflated={balloon.inflated} />
        </group>
      )}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
        <planeGeometry args={[0.6, 0.3]} />
        <meshStandardMaterial color="#cbd5e1" transparent opacity={0.4} />
      </mesh>
    </>
  )

  return (
    <div className="space-y-2">
      <div className="h-64 overflow-hidden rounded-2xl bg-gradient-to-b from-sky-100 to-slate-200">
        <Canvas camera={{ position: [0, 0.25, 0.45], fov: 45 }}>
          <XR store={xrStore}>{webxrAR ? <Placement>{scene}</Placement> : scene(true)}</XR>
          <OrbitControls
            target={[0, 0.05, 0]}
            enablePan={false}
            minDistance={0.25}
            maxDistance={0.9}
          />
        </Canvas>
      </div>
      {sources.length > 0 && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('player.source')}>
          {sources.map((s) => (
            <button
              key={s.id}
              role="radio"
              aria-checked={source === s.id}
              onClick={() => setSource(s.id)}
              className={
                'min-h-11 rounded-xl border-2 px-3 text-sm font-semibold ' +
                (source === s.id
                  ? 'border-brand-700 bg-brand-50 dark:bg-brand-950/60'
                  : 'border-line bg-surface')
              }
            >
              {s.icon} {s.label}
            </button>
          ))}
        </div>
      )}
      {/* The same pours as tapping in 3D, for keyboard and screen-reader users. */}
      {(cups.length > 0 || balloon) && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('player.pourTargets')}>
          {cups.map((c) => (
            <Button key={c.id} variant="outline" size="sm" onClick={() => onPour(source, c.id)}>
              {t('player.pourInto', {
                // A bare letter ("A") reads better as "Cup A".
                target: c.label.length <= 2 ? `${t('player.cup')} ${c.label}` : c.label,
              })}
            </Button>
          ))}
          {balloon && (
            <Button variant="outline" size="sm" onClick={() => onPour(source, null)}>
              {t('player.pourIntoBottle')}
            </Button>
          )}
        </div>
      )}
      {webxrAR && (
        <Button variant="outline" size="sm" onClick={() => void xrStore.enterAR()}>
          {t('player.placeAr')}
        </Button>
      )}
    </div>
  )
}
