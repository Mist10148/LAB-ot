/**
 * Watches a WebGL canvas for a real context loss (GPU reset, memory pressure), which
 * should switch the bench to 2D (P8-16). R3F calls `forceContextLoss()` when its canvas
 * unmounts (switching to 2D, leaving the step, re-creating the renderer after an
 * antialias change), and that fires the same event: those are not failures (B-105).
 */
export function watchContextLoss(
  canvas: HTMLCanvasElement,
  /** False once the bench that owns this canvas has unmounted or replaced it. */
  isLive: () => boolean,
  onLost: () => void,
): () => void {
  const handler = (e: Event) => {
    e.preventDefault()
    if (!canvas.isConnected || !isLive()) return
    onLost()
  }
  canvas.addEventListener('webglcontextlost', handler)
  return () => canvas.removeEventListener('webglcontextlost', handler)
}
