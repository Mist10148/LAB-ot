/**
 * The bench's model detail and physics for this device (P8-58): runs the device check
 * the first time a bench opens (idle, off the interaction path, "Checking your device…"),
 * keeps the result in settings, and decides with `chooseBenchQuality`, the one place that
 * gates both engines. No engine and no three.js here: the check loads the engine lazily.
 * Spec: docs/plans/bench-physics.md §7
 */
import { useCallback, useEffect, useMemo } from 'react'
import { useWebgl } from '@/lib/capabilities'
import {
  checkValid,
  CHECK_VERSION,
  hintsKey,
  measurePhysics,
  readHints,
  useDeviceCheckStatus,
  whenIdle,
} from '@/lib/device-check'
import { flags } from '@/lib/flags'
import {
  chooseBenchQuality,
  readDevice,
  useGraphicsQuality,
  usePerfCap,
  type BenchChoice,
  type Detail,
} from '@/lib/graphics'
import { useSettings, type DeviceCheck } from '@/lib/settings'

/** One physics check per engine per page, even if several benches mount. */
const running = new Map<string, Promise<void>>()

export interface BenchQuality {
  choice: BenchChoice
  /** The detail level the bench should time now (30 frames), or null. */
  probe: Detail | null
  /** The bench reports the frame rate it measured at `probe`. */
  report: (detail: Detail, fps: number) => void
  /** What Auto would pick on this device, for "Auto chose: …". */
  auto: BenchChoice
}

export function useBenchQuality(
  view: '2d' | '3d',
  /** False where no bench is shown (Settings): only read what was measured. */
  check = true,
): BenchQuality {
  const graphics = useSettings((s) => s.graphics)
  const saved = useSettings((s) => s.deviceCheck)
  const update = useSettings((s) => s.update)
  const q = useGraphicsQuality()
  const webgl = useWebgl()
  const physicsDown = usePerfCap((s) => s.physicsDown)
  const device = useMemo(() => readDevice(webgl), [webgl])
  const hints = useMemo(() => readHints(device), [device])
  const key = useMemo(() => hintsKey(device, hints), [device, hints])
  const measure = checkValid(saved, key) ? saved : null
  const setRunning = useDeviceCheckStatus((s) => s.set)

  const input = {
    view,
    flag: flags.physics,
    detail: q.detail,
    autoDetail: graphics.modelDetail === 'auto',
    physics: graphics.physics,
    hints,
    measure,
    physicsDown,
  }
  const choice = chooseBenchQuality(input)
  const auto = chooseBenchQuality({ ...input, autoDetail: true, physics: 'auto' })

  /** Adds a measurement to this device's saved check. */
  const save = useCallback(
    (patch: Partial<DeviceCheck>) => {
      const cur = useSettings.getState().deviceCheck
      const base: DeviceCheck = checkValid(cur, key)
        ? cur
        : { v: CHECK_VERSION, hintsKey: key, fps: {}, at: Date.now() }
      update({
        deviceCheck: { ...base, ...patch, fps: { ...base.fps, ...patch.fps }, at: Date.now() },
      })
    },
    [key, update],
  )

  // The render check: Auto detail times the level it would use, once per level.
  const probe =
    check && flags.physics && graphics.modelDetail === 'auto' && choice.detail !== 'low'
      ? measure?.fps[choice.detail] === undefined
        ? choice.detail
        : null
      : null
  // The physics check: only when Realistic is a candidate on this bench.
  const engine = view === '3d' ? 'rapier3d' : 'planck2d'
  const measured = view === '3d' ? measure?.physics3dMs : measure?.physics2dMs
  const canRun = view === '2d' || (hints.wasm && hints.webgl)
  const candidate =
    flags.physics &&
    canRun &&
    (graphics.physics === 'realistic' ||
      (graphics.physics === 'auto' &&
        choice.detail !== 'low' &&
        !hints.reducedMotion &&
        !(view === '3d' && hints.saveData)))
  // Render first: a device that ends up on Low-poly (Quirky) never downloads the engine.
  const needPhysics = check && candidate && measured === undefined && probe === null
  useEffect(() => {
    if (!needPhysics) return
    const k = `${engine}:${key}`
    if (running.has(k)) return
    setRunning(true)
    const job = whenIdle()
      .then(() => measurePhysics(engine))
      .then(
        (ms) => save(view === '3d' ? { physics3dMs: ms } : { physics2dMs: ms }),
        // The engine would not load or run: too heavy, as far as this device goes.
        () => save(view === '3d' ? { physics3dMs: 999 } : { physics2dMs: 999 }),
      )
      .finally(() => {
        running.delete(k)
        setRunning(false)
      })
    running.set(k, job)
  }, [needPhysics, engine, key, view, save, setRunning])

  const report = useCallback(
    (detail: Detail, fps: number) => save({ fps: { [detail]: Math.round(fps * 10) / 10 } }),
    [save],
  )
  return { choice, probe, report, auto }
}
