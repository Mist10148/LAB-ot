/**
 * Virtual Mode / mixed-reality bench (P5). Procedural low-poly apparatus (no external
 * assets) rendered with React Three Fiber. Uses WebXR immersive-ar with hit-test when
 * available, otherwise a plain 3D view with orbit controls (fallback chain, ARCHITECTURE §7).
 * Quality follows the graphics settings (P8-19): pixel ratio, antialiasing, glass
 * material, segments, 3D labels, and frames rendered only when something changes.
 */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, PerformanceMonitor } from '@react-three/drei'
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
import { useGraphicsQuality, usePerfCap, type Quality } from '@/lib/graphics'
import { useSettings, type ArInteraction } from '@/lib/settings'
import { InteractionPicker } from '@/components/InteractionPicker'
import { useCamera } from '@/features/camera/useCamera'
import { BenchControls } from './BenchControls'
import { Label3D } from './Label3D'
import { useBenchPour, type BenchCup, type BenchPour, type BenchProps } from './bench-shared'

export type { BenchCup, BenchSource } from './bench-shared'

const xrStore = createXRStore({ emulate: false, hitTest: 'required' })
const subscribeXR = (fn: () => void) => xrStore.subscribe(fn)
const xrActive = () => !!xrStore.getState().session

/** Quality for the scene's meshes (segments, glass, labels, animations). */
const QualityContext = createContext<Quality | null>(null)
const useQuality = () => useContext(QualityContext)!

/**
 * With `frameloop="demand"` nothing renders unless asked: a change asks for one frame,
 * and an animation keeps asking (`invalidate`) until it has arrived, then the GPU rests.
 */
function useKick(dep: unknown) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => invalidate(), [dep, invalidate])
}

/**
 * On-demand rendering must still draw the first frame and redraw after a resize (the
 * canvas can mount at 0 px inside a lazy, animating layout).
 */
function RedrawOnResize() {
  const invalidate = useThree((s) => s.invalidate)
  const width = useThree((s) => s.size.width)
  const height = useThree((s) => s.size.height)
  useEffect(() => {
    invalidate()
    const id = window.setTimeout(() => invalidate(), 150)
    return () => window.clearTimeout(id)
  }, [width, height, invalidate])
  return null
}

function Liquid({ color }: { color: string }) {
  const q = useQuality()
  const ref = useRef<Mesh>(null)
  const target = useMemo(() => new Color(color), [color])
  useKick(color)
  useFrame((state, dt) => {
    const mat = ref.current?.material as MeshStandardMaterial | undefined
    if (!mat) return
    if (!q.animations) return void mat.color.copy(target)
    mat.color.lerp(target, Math.min(1, dt * 3))
    const d =
      Math.abs(mat.color.r - target.r) +
      Math.abs(mat.color.g - target.g) +
      Math.abs(mat.color.b - target.b)
    if (d > 0.003) state.invalidate()
  })
  return (
    <mesh ref={ref} position={[0, 0.03, 0]}>
      <cylinderGeometry args={[0.029, 0.025, 0.05, q.segments]} />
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
  const q = useQuality()
  const glassColor = selected ? '#fde68a' : '#e8f4ff'
  return (
    <group position={[x, 0, 0]} onClick={(e) => isTap(e) && onClick()}>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.034, 0.028, 0.08, q.segments, 1, true]} />
        {q.glass === 'physical' ? (
          <meshPhysicalMaterial
            color={glassColor}
            transparent
            opacity={0.28}
            roughness={0.12}
            side={DoubleSide}
          />
        ) : (
          <meshStandardMaterial color={glassColor} transparent opacity={0.3} side={DoubleSide} />
        )}
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.034, 0.0018, 6, q.segments]} />
        <meshStandardMaterial color={selected ? '#fbbf24' : '#f8fafc'} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.002, 0]}>
        <cylinderGeometry args={[0.028, 0.028, 0.004, q.segments]} />
        <meshStandardMaterial color="#f1f5f9" transparent opacity={0.55} />
      </mesh>
      {cup.colorName && <Liquid color={cup.color} />}
      {q.labels3d && <Label3D text={cup.label} position={[0, 0.11, 0]} highlight={selected} />}
    </group>
  )
}

function Balloon({ inflated }: { inflated: boolean }) {
  const q = useQuality()
  const ref = useRef<Group>(null)
  useKick(inflated)
  useFrame((state, dt) => {
    const g = ref.current
    if (!g) return
    const goal = inflated ? 1 : 0.25
    if (!q.animations) return void g.scale.setScalar(goal)
    const s = g.scale.x + (goal - g.scale.x) * Math.min(1, dt * 1.5)
    g.scale.setScalar(s)
    if (Math.abs(goal - s) > 0.002) state.invalidate()
  })
  return (
    <group>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.03, 0.035, 0.12, q.segments]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.5} />
      </mesh>
      <group ref={ref} position={[0, 0.17, 0]} scale={0.25}>
        <mesh>
          <sphereGeometry args={[0.07, q.segments, Math.max(8, Math.round(q.segments * 0.75))]} />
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
  pour: shared,
  onFailure,
  interaction = 'direct',
}: BenchProps & {
  /** Direct: tap and drag in the scene. Buttons only: the DOM controls. View only: nothing pours. */
  interaction?: ArInteraction
  /** 3D stopped working (WebGL context lost, renderer could not start): show 2D (P8-16). */
  onFailure?: () => void
  /** Pour state from the bench host, shared with the 2D bench. */
  pour?: BenchPour
  cameraOverlay: boolean
  onCameraOverlayChange: (active: boolean) => void
  /** False while the lesson's own camera is running: a second rear stream fails on many phones. */
  cameraAvailable?: boolean
}) {
  const { t } = useTranslation()
  // VITE_FEATURE_WEBXR=false hides AR even on capable phones.
  const webxrAR = useCapabilities((s) => s.webxrAR) && flags.webxr
  const onFailureRef = useRef(onFailure)
  useEffect(() => {
    onFailureRef.current = onFailure
  })
  const quality = useGraphicsQuality()
  const decline = usePerfCap((s) => s.decline)
  const graphicsPreset = useSettings((s) => s.graphics.preset)
  const update = useSettings((s) => s.update)
  // An immersive session draws every frame of the camera feed itself.
  const inXR = useSyncExternalStore(subscribeXR, xrActive, () => false)
  const own = useBenchPour({ sources, onPour, stepId })
  const bench = shared ?? own
  const { pour, lastCup } = bench
  const [arError, setArError] = useState(false)
  const [overlayPosition, setOverlayPosition] = useState({ x: 0, y: 0 })
  const [overlayScale, setOverlayScale] = useState(1)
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
  const spacing = 0.09
  const offset = ((cups.length - 1) * spacing) / 2

  // Only Direct lets the scene itself pour; the other modes use the controls (or nothing).
  const sceneTaps = interaction === 'direct'
  const scene = (placedOrNotAR: boolean) => {
    const interactive = placedOrNotAR && sceneTaps
    return (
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
  }

  const arControls = (
    <>
      <InteractionPicker />
      <BenchControls
        cups={cups}
        sources={sources}
        balloon={balloon}
        pour={bench}
        variant="overlay"
        showSummary={false}
        showPour={interaction !== 'view'}
      />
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
        <Canvas
          // gl options apply when the renderer is created: a new key re-creates it.
          key={quality.antialias ? 'aa' : 'no-aa'}
          style={{ position: 'relative' }}
          camera={{ position: [0, 0.4, 0.75], fov: 45 }}
          dpr={quality.dpr}
          gl={{ antialias: quality.antialias, powerPreference: 'default' }}
          frameloop={inXR ? 'always' : quality.frameloop}
          fallback={<span className="sr-only">{t('player.bench3dFailed')}</span>}
          onCreated={({ gl }) => {
            // A GPU reset or memory pressure can drop the context at any time (P8-16).
            gl.domElement.addEventListener(
              'webglcontextlost',
              (e) => {
                e.preventDefault()
                onFailureRef.current?.()
              },
              { once: true },
            )
          }}
        >
          <RedrawOnResize />
          <QualityContext.Provider value={quality}>
            <XR store={xrStore}>
              {webxrAR ? <Placement controls={arControls}>{scene}</Placement> : scene(true)}
            </XR>
          </QualityContext.Provider>
          {/* Auto steps down a tier while the frame rate stays under ~30 (never up). */}
          {graphicsPreset === 'auto' && quality.tier !== 'low' && (
            <PerformanceMonitor
              bounds={() => [30, 60]}
              flipflops={2}
              onDecline={() => decline(quality.tier as 'medium' | 'high')}
            />
          )}
          <OrbitControls
            target={[0, 0.05, 0]}
            enablePan={false}
            minDistance={0.25}
            maxDistance={0.9}
          />
        </Canvas>
      </div>
      {quality.suggest2d && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          {t('player.lowGraphicsHint')}
          <Button
            variant="outline"
            size="sm"
            className="min-h-11"
            onClick={() => update({ benchView: '2d' })}
          >
            {t('player.use2d')}
          </Button>
        </p>
      )}
      <BenchControls
        cups={cups}
        sources={sources}
        balloon={balloon}
        pour={bench}
        showPour={interaction !== 'view'}
      />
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
