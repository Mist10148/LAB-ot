/**
 * What the bench stands on (P8-170, Task 2 of docs/plans/bench-ux-research.md):
 *
 * - `tray`: the virtual lab tray (today's bench).
 * - `surface`: nothing drawn under the items: they stand on the real table the camera
 *   sees (the printed mat, the AR hit-test plane or the camera picture), at real size,
 *   with soft contact shadows; a faint outline of the work area shows while dragging.
 * - `table`: no camera and no tray: a plain table top.
 *
 * The physics floor and the work area (where items may go) are the same in all three;
 * only the drawing changes, so the physics and tipping rules hold without a tray.
 */
export type BenchTray = 'auto' | 'virtual' | 'none'
export type BenchSurface = 'tray' | 'surface' | 'table'

export function resolveSurface(o: {
  tray: BenchTray
  /** The bench stands on the printed mat (camera overlay, mat found). */
  anchored: boolean
  /** In a WebXR AR session. */
  inXR: boolean
  /** The 3D bench over the camera picture (placed by hand or on the mat). */
  cameraOverlay: boolean
}): BenchSurface {
  if (o.tray === 'virtual') return 'tray'
  // Auto is the behaviour before P8-169: only the printed mat replaces the tray.
  if (o.tray === 'auto') return o.anchored ? 'surface' : 'tray'
  return o.inXR || o.cameraOverlay || o.anchored ? 'surface' : 'table'
}

/** No tray chosen and the bench on the real table: draw it at real size, not fitted. */
export function realSize(tray: BenchTray, surface: BenchSurface): boolean {
  return tray === 'none' && surface === 'surface'
}
