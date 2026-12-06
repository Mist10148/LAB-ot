/**
 * Scanning the table for materials (FR-130, P8-69): the camera, the detector, the
 * materials confirmed at any time during a scan, and the group's own corrections (add,
 * remove, "that's not right"). The Experiment Finder and the Real-lab and Mixed sandboxes
 * share this one flow. Frames never leave the device.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { materialsFile } from '@/content'
import { useCamera } from '@/features/camera/useCamera'
import { useDetector } from '@/features/detection/useDetector'
import { buildInventory } from './inventory'
import { useFinderStore } from './store'

export function useInventoryScan() {
  const camera = useCamera()
  const detector = useDetector(camera.videoRef)
  const confirmedLabels = useMemo(() => new Set(detector.confirmed.keys()), [detector.confirmed])
  const { added, removed, clearRemoved, clear } = useFinderStore()
  const [scanning, setScanning] = useState(false)
  // Keep detections that were confirmed at any time during this scan.
  const [seen, setSeen] = useState<Map<string, number>>(new Map())

  useEffect(() => {
    if (!detector.confirmed.size) return
    setSeen((prev) => {
      const next = new Map(prev)
      for (const [k, v] of detector.confirmed) next.set(k, Math.max(v, prev.get(k) ?? 0))
      return next
    })
  }, [detector.confirmed])

  const inventory = useMemo(
    () => buildInventory(seen, materialsFile.materials, { added, removed }),
    [seen, added, removed],
  )
  const have = useMemo(() => new Set(inventory.keys()), [inventory])
  // Everything the group has had on the table goes into its Lab Almanac.
  const markSeen = useFinderStore((s) => s.markSeen)
  useEffect(() => markSeen([...inventory.keys()]), [inventory, markSeen])

  // Each scan gets a token; Stop (or a newer scan) invalidates the older one.
  const scanToken = useRef(0)
  async function startScan() {
    const token = ++scanToken.current
    setScanning(true)
    clearRemoved()
    // A new scan starts from what the camera sees now, not from earlier scans
    // (otherwise items the group removed come back from stale detections).
    setSeen(new Map())
    detector.reset()
    const on = camera.status === 'on' || (await camera.start())
    if (!on || token !== scanToken.current) {
      if (token === scanToken.current) setScanning(false)
      return
    }
    await detector.load()
    if (token !== scanToken.current) return
    detector.start()
  }
  function stopScan() {
    scanToken.current++
    setScanning(false)
    detector.stop()
    camera.stop()
  }
  /** Forget the whole list: corrections and what the camera saw. */
  function clearAll() {
    clear()
    setSeen(new Map())
    detector.reset()
  }

  return {
    camera,
    detector,
    confirmedLabels,
    scanning,
    startScan,
    stopScan,
    inventory,
    have,
    clearAll,
  }
}

export type InventoryScan = ReturnType<typeof useInventoryScan>
