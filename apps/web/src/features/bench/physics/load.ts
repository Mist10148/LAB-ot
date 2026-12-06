/**
 * Loads a physics engine on demand (P8-50). Each engine is a dynamic import, so it sits in
 * its own chunk (`physics-rapier3d`, `physics-planck`, see vite.config.ts) that a device on
 * Quirky physics never downloads; the service worker caches it on first use (B-137).
 */
import type { BenchBackend } from '@/lib/graphics'
import { SimpleBackend } from './simple'
import type { PhysicsBackend } from './types'

export async function loadBackend(
  kind: BenchBackend,
  tray: { width: number; depth: number },
): Promise<PhysicsBackend> {
  if (kind === 'rapier3d') return (await import('./rapier3d')).createRapier3D(tray)
  if (kind === 'planck2d') return new (await import('./planck2d')).Planck2D(tray)
  return new SimpleBackend()
}
