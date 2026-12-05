/**
 * Virtual Mode / mixed-reality bench (P5). Procedural low-poly apparatus (no external
 * assets) rendered with React Three Fiber. Uses WebXR immersive-ar with hit-test when
 * available, otherwise a plain 3D view with orbit controls (fallback chain, ARCHITECTURE §6).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import {
  createXRStore,
  XR,
  XRDomOverlay,
  useXR,
  useXRHitTest,
  useXRInputSourceEvent,
} from '@react-three/xr'
import {
  Color,
  DoubleSide,
  Matrix4,
  Vector3,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
} from 'three'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useCapabilities } from '@/lib/capabilities'
import { flags } from '@/lib/flags'
import { useCamera } from '@/features/camera/useCamera'

export interface BenchCup {
  id: string
  label: string
  /** CSS color of the liquid (e.g. "rgb(100,55,140)"). */
  color: string
  colorName?: string | null
}

export interface BenchSource {
  id: string
  label: string
  icon?: string
}

const xrStore = createXRStore({ emulate: false, hitTest: 'required' })

function Liquid({ color }: { color: string }) {
  const ref = useRef<Mesh>(null)
  const target = useMemo(() => new Color(color), [color])
  useFrame((_, dt) => {
    const mat = ref.current?.material as MeshStandardMaterial | undefined
    if (mat) mat.color.lerp(target, Math.min(1, dt * 3))
  })
  return (
    <mesh ref={ref} position={[0, 0.03, 0]}>
      <cylinderGeometry args={[0.029, 0.025, 0.05, 32]} />
      <meshStandardMaterial color={color} transparent opacity={0.88} roughness={0.18} />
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
    <group position={[x, 0, 0]} onClick={(e) => isTap(e) && onClick()}>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.034, 0.028, 0.08, 32, 1, true]} />
        <meshPhysicalMaterial
          color={selected ? '#fde68a' : '#e8f4ff'}
          transparent
          opacity={0.28}
          roughness={0.12}
          side={DoubleSide}
        />
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.034, 0.0018, 8, 32]} />
        <meshStandardMaterial color={selected ? '#fbbf24' : '#f8fafc'} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.002, 0]}>
        <cylinderGeometry args={[0.028, 0.028, 0.004, 32]} />
        <meshStandardMaterial color="#f1f5f9" transparent opacity={0.55} />
      </mesh>
      {cup.colorName && <Liquid color={cup.color} />}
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

/**
 * R3F fires onClick even after the pointer moved, so an orbit drag that ends over a cup
 * also poured (B-103). Only a press that stayed still (a few px) counts as a tap.
 */
const TAP_SLOP_PX = 6
const isTap = (e: ThreeEvent<MouseEvent>) => e.delta <= TAP_SLOP_PX

const m4 = new Matrix4()
const v3 = new Vector3()

/**
 * AR placement: in an immersive session the tray follows the hit-test point until the
 * first tap places it. Only that tap places it (it never also pours), and nothing is
 * placed by taps in the normal 3D view. `children` gets whether taps should act.
 */
function Placement({
  children,
  controls,
}: {
  children: (interactive: boolean) => ReactNode
  controls: ReactNode
}) {
  const { t } = useTranslation()
  const ref = useRef<Group>(null)
  const session = useXR((s) => s.session)
  const [placed, setPlaced] = useState(false)
  const [surface, setSurface] = useState(false)
  const surfaceRef = useRef(false)
  const overlayRef = useRef<HTMLDivElement>(null)
  // Leaving AR puts the tray back at the origin for the 3D view.
  useEffect(() => {
    if (session) return
    setPlaced(false)
    setSurface(false)
    surfaceRef.current = false
    ref.current?.position.set(0, 0, 0)
  }, [session])
  useEffect(() => {
    const overlay = overlayRef.current
    const stopSelect = (event: Event) => event.preventDefault()
    overlay?.addEventListener('beforexrselect', stopSelect)
    return () => overlay?.removeEventListener('beforexrselect', stopSelect)
  }, [session])
  useXRHitTest(
    (results, getWorldMatrix) => {
      if (!session || placed || !ref.current) return
      const found = results.length > 0
      if (surfaceRef.current !== found) {
        surfaceRef.current = found
        setSurface(found)
      }
      if (!found) return
      getWorldMatrix(m4, results[0])
      v3.setFromMatrixPosition(m4)
      ref.current.position.copy(v3)
    },
    'viewer',
    'plane',
  )
  useXRInputSourceEvent(
    'all',
    'select',
    () => {
      if (session && !placed && surfaceRef.current) setPlaced(true)
    },
    [session, placed],
  )
  const placing = !!session && !placed
  return (
    <>
      <group ref={ref} visible={!session || placed || surface}>
        {children(!placing)}
      </group>
      {session && (
        <XRDomOverlay
          ref={overlayRef}
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        >
          <div className="absolute inset-x-3 top-4 rounded-xl bg-slate-950/85 p-3 text-center text-sm font-semibold text-white">
            {placing
              ? t(surface ? 'player.arTapToPlace' : 'player.arFindSurface')
              : t('player.arPlaced')}
          </div>
          <div className="pointer-events-auto absolute inset-x-3 bottom-4 space-y-2 rounded-xl bg-surface/95 p-3 text-ink shadow-lg">
            {placing ? (
              <Button block disabled={!surface} onClick={() => setPlaced(true)}>
                {t('player.arPlace')}
              </Button>
            ) : (
              controls
            )}
            <Button block variant="outline" onClick={() => void session.end()}>
              {t('player.arExit')}
            </Button>
          </div>
        </XRDomOverlay>
      )}
    </>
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
  stepId,
  cameraOverlay,
  onCameraOverlayChange,
  cameraAvailable = true,
}: {
  cups: BenchCup[]
  sources: BenchSource[]
  balloon?: { inflated: boolean }
  onPour: (sourceId: string | null, cupId: string | null) => void
  stepId: string
  cameraOverlay: boolean
  onCameraOverlayChange: (active: boolean) => void
  /** False while the lesson's own camera is running: a second rear stream fails on many phones. */
  cameraAvailable?: boolean
}) {
  const { t } = useTranslation()
  // VITE_FEATURE_WEBXR=false hides AR even on capable phones.
  const webxrAR = useCapabilities((s) => s.webxrAR) && flags.webxr
  const [picked, setPicked] = useState<string | null>(sources[0]?.id ?? null)
  const [arError, setArError] = useState(false)
  const [lastCup, setLastCup] = useState<string | null>(null)
  const [overlayPosition, setOverlayPosition] = useState({ x: 0, y: 0 })
  const [overlayScale, setOverlayScale] = useState(1)
  useEffect(() => setLastCup(null), [stepId])
  const {
    videoRef: cameraVideoRef,
    status: cameraStatus,
    start: startCamera,
    stop: stopCamera,
  } = useCamera()
  useEffect(() => {
    if (cameraOverlay) void startCamera()
    else stopCamera()
  }, [cameraOverlay, startCamera, stopCamera])
  useEffect(
    () => () => {
      const session = xrStore.getState().session
      if (session) void session.end().catch(() => undefined)
    },
    [],
  )
  // Only keep a choice that still exists in this step's sources.
  const source = sources.some((s) => s.id === picked) ? picked : (sources[0]?.id ?? null)
  const setSource = setPicked
  const spacing = 0.09
  const offset = ((cups.length - 1) * spacing) / 2
  const canPour = sources.length > 0
  function pour(cupId: string | null) {
    if (!canPour) return
    setLastCup(cupId)
    onPour(source, cupId)
  }

  const scene = (interactive: boolean) => (
    <>
      <ambientLight intensity={0.8} />
      <directionalLight position={[0.5, 1, 0.5]} intensity={1.2} />
      <group
        position={cameraOverlay ? [overlayPosition.x, overlayPosition.y, 0] : [0, 0, 0]}
        scale={cameraOverlay ? overlayScale : 1}
      >
        {cups.map((c, i) => (
          <Cup
            key={c.id}
            cup={c}
            x={i * spacing - offset}
            selected={lastCup === c.id}
            onClick={() => interactive && pour(c.id)}
          />
        ))}
        {balloon && (
          <group onClick={(e) => interactive && isTap(e) && pour(null)}>
            <Balloon inflated={balloon.inflated} />
          </group>
        )}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
          <planeGeometry args={[0.6, 0.3]} />
          <meshStandardMaterial color="#fff7ed" transparent opacity={0.18} />
        </mesh>
      </group>
    </>
  )

  const arControls = (
    <>
      {sources.length > 0 && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('player.source')}>
          {sources.map((s) => (
            <button
              key={s.id}
              role="radio"
              aria-checked={source === s.id}
              onClick={() => setSource(s.id)}
              className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold aria-checked:bg-sun-300"
            >
              {s.icon} {s.label}
            </button>
          ))}
        </div>
      )}
      {canPour ? (
        <div className="flex flex-wrap gap-2">
          {cups.map((c) => (
            <Button key={c.id} variant="outline" size="sm" onClick={() => pour(c.id)}>
              {t('player.pourInto', {
                target: c.label.length <= 2 ? `${t('player.cup')} ${c.label}` : c.label,
              })}
            </Button>
          ))}
          {balloon && (
            <Button variant="outline" size="sm" onClick={() => pour(null)}>
              {t('player.pourIntoBottle')}
            </Button>
          )}
        </div>
      ) : (
        <p className="text-sm">{t('player.benchNoLiquid')}</p>
      )}
    </>
  )

  return (
    <div className="space-y-2">
      <div
        className={`relative overflow-hidden rounded-2xl bg-gradient-to-b from-sky-100 to-slate-200 ${cameraOverlay ? 'h-[min(55vh,420px)]' : 'h-64'}`}
      >
        {cameraOverlay && (
          <video
            ref={cameraVideoRef}
            className="absolute inset-0 h-full w-full object-cover"
            playsInline
            muted
            aria-label={t('player.camera')}
          />
        )}
        <Canvas style={{ position: 'relative' }} camera={{ position: [0, 0.4, 0.75], fov: 45 }}>
          <XR store={xrStore}>
            {webxrAR ? <Placement controls={arControls}>{scene}</Placement> : scene(true)}
          </XR>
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
      {canPour && (cups.length > 0 || balloon) && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('player.pourTargets')}>
          {cups.map((c) => (
            <Button key={c.id} variant="outline" size="sm" onClick={() => pour(c.id)}>
              {t('player.pourInto', {
                // A bare letter ("A") reads better as "Cup A".
                target: c.label.length <= 2 ? `${t('player.cup')} ${c.label}` : c.label,
              })}
            </Button>
          ))}
          {balloon && (
            <Button variant="outline" size="sm" onClick={() => pour(null)}>
              {t('player.pourIntoBottle')}
            </Button>
          )}
        </div>
      )}
      {!canPour && <p className="text-sm text-ink-soft">{t('player.benchNoLiquid')}</p>}
      {cups.some((c) => c.colorName) && (
        <p className="text-sm text-ink-soft" aria-live="polite">
          {cups
            .filter((c) => c.colorName)
            .map((c) => `${t('player.cup')} ${c.label}: ${c.colorName?.replaceAll('_', ' ')}`)
            .join(' · ')}
        </p>
      )}
      {webxrAR && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setArError(false)
            stopCamera()
            onCameraOverlayChange(false)
            void xrStore.enterAR().catch(() => {
              setArError(true)
              if (cameraAvailable) onCameraOverlayChange(true)
            })
          }}
        >
          {t('player.placeAr')}
        </Button>
      )}
      {arError && (
        <p role="alert" className="text-sm text-danger">
          {t('player.arError')}
        </p>
      )}
      {cameraAvailable && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setArError(false)
            onCameraOverlayChange(!cameraOverlay)
          }}
        >
          {t(cameraOverlay ? 'player.cameraOverlayStop' : 'player.cameraOverlayStart')}
        </Button>
      )}
      {cameraOverlay && <p className="text-sm text-ink-soft">{t('player.cameraOverlayHint')}</p>}
      {cameraOverlay && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('player.overlayAdjust')}>
          <Button
            variant="outline"
            size="sm"
            aria-label={t('player.overlayLeft')}
            onClick={() => setOverlayPosition((p) => ({ ...p, x: Math.max(-0.3, p.x - 0.03) }))}
          >
            ←
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={t('player.overlayRight')}
            onClick={() => setOverlayPosition((p) => ({ ...p, x: Math.min(0.3, p.x + 0.03) }))}
          >
            →
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={t('player.overlayUp')}
            onClick={() => setOverlayPosition((p) => ({ ...p, y: Math.min(0.3, p.y + 0.03) }))}
          >
            ↑
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={t('player.overlayDown')}
            onClick={() => setOverlayPosition((p) => ({ ...p, y: Math.max(-0.3, p.y - 0.03) }))}
          >
            ↓
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={t('player.overlaySmaller')}
            onClick={() => setOverlayScale((s) => Math.max(0.5, s - 0.1))}
          >
            −
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={t('player.overlayLarger')}
            onClick={() => setOverlayScale((s) => Math.min(1.5, s + 0.1))}
          >
            +
          </Button>
        </div>
      )}
      {cameraOverlay && ['denied', 'unsupported', 'error'].includes(cameraStatus) && (
        <p role="alert" className="text-sm text-danger">
          {t('player.cameraOverlayError')}
        </p>
      )}
    </div>
  )
}
