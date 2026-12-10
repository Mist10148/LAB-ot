/**
 * Scanning the table for materials (FR-130, P8-69, docs/plans/scan-accuracy.md): the
 * camera, the detector with its tracker (every item counted once, however the camera
 * pans), and the group's own corrections (add, remove, fix a count, answer "beaker or
 * cup?"). The Experiment Finder and the Real-lab and Mixed sandboxes share this one flow.
 * Frames never leave the device.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { materialsFile } from '@/content'
import { useCamera } from '@/features/camera/useCamera'
import type { ScanContext } from '@/features/detection/scanContext'
import { SCAN_ONCE_MS, useDetector } from '@/features/detection/useDetector'
import { hazardsSeen } from '@/features/rules/hazards'
import { buildInventory } from './inventory'
import { useFinderStore } from './store'

/** The Finder looks for anything: lab equipment and household items alike. */
const FINDER: ScanContext = { mode: 'finder' }

export function useInventoryScan(context: ScanContext = FINDER) {
  const camera = useCamera()
  const detector = useDetector(camera.videoRef, context)
  const confirmedLabels = useMemo(() => new Set(detector.confirmed.keys()), [detector.confirmed])
  const { added, removed, counts, clearRemoved, clear } = useFinderStore()
  const [scanning, setScanning] = useState(false)

  // Every item confirmed during this scan, counted once each (the tracker's tally).
  const inventory = useMemo(
    () => buildInventory(detector.tally, materialsFile.materials, { added, removed, counts }),
    [detector.tally, added, removed, counts],
  )
  const have = useMemo(() => new Set(inventory.keys()), [inventory])
  // Forbidden items the camera counted, as hazard ids for the safety checks (P8-158).
  const hazards = useMemo(
    () => hazardsSeen(detector.tally, materialsFile.forbidden),
    [detector.tally],
  )
  // Everything the group has had on the table goes into its Lab Almanac.
  const markSeen = useFinderStore((s) => s.markSeen)
  useEffect(() => markSeen([...inventory.keys()]), [inventory, markSeen])

  // Each scan gets a token; Stop (or a newer scan) invalidates the older one.
  const scanToken = useRef(0)
  const onceTimer = useRef(0)
  async function begin(still = false): Promise<number | null> {
    const token = ++scanToken.current
    window.clearTimeout(onceTimer.current)
    // No camera API here (a plain-http link): let the camera report why, and leave the
    // scan state and the group's list alone instead of flashing "Stop scan".
    if (camera.status !== 'on' && !navigator.mediaDevices?.getUserMedia) {
      await camera.start()
      return null
    }
    setScanning(true)
    clearRemoved()
    // A new scan starts from what the camera sees now, not from earlier scans
    // (otherwise items the group removed come back from stale detections).
    detector.reset()
    const on = camera.status === 'on' || (await camera.start())
    if (!on || token !== scanToken.current) {
      if (token === scanToken.current) setScanning(false)
      return null
    }
    await detector.load()
    if (token !== scanToken.current) return null
    detector.start({ still })
    return token
  }
  async function startScan() {
    await begin()
  }
  /**
   * Scan once (B-162, tap-to-scan for slow phones): looks for two seconds, then stops the
   * detector and the camera but keeps what it found.
   */
  async function scanOnce() {
    const token = await begin(true)
    if (token === null) return
    onceTimer.current = window.setTimeout(() => {
      if (token !== scanToken.current) return
      scanToken.current++
      setScanning(false)
      detector.stop({ keep: true })
      camera.stop()
    }, SCAN_ONCE_MS)
  }
  function stopScan() {
    scanToken.current++
    window.clearTimeout(onceTimer.current)
    setScanning(false)
    // The scan's counts stay in the inventory; the next scan starts from nothing.
    detector.stop({ keep: true })
    camera.stop()
  }
  useEffect(() => () => window.clearTimeout(onceTimer.current), [])
  /** Forget the whole list: corrections and what the camera saw. */
  function clearAll() {
    clear()
    detector.reset()
  }

  return {
    camera,
    detector,
    confirmedLabels,
    scanning,
    startScan,
    scanOnce,
    stopScan,
    inventory,
    have,
    hazards,
    clearAll,
  }
}

export type InventoryScan = ReturnType<typeof useInventoryScan>
