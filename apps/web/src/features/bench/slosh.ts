/**
 * Slosh (P8-200): the liquid surface's tilt from how its vessel accelerates, as a damped
 * spring. Carried liquid leans against the push (in the vessel's frame gravity tilts by
 * a/g), sways back a few times and settles in about a second. Visual only: volumes never
 * change here (the rules engine alone moves liquid).
 *
 * Pure: no React or three.js. Metres, seconds; the slope is the surface's rise per unit
 * run (dimensionless), one per tray axis.
 */
import { GRAVITY } from './physics/model'

/** The sway's natural frequency, Hz (a cup of water sways about this fast). */
export const SLOSH_HZ = 2.5
/** Damping ratio: a few visible sways, then still. */
export const SLOSH_ZETA = 0.35
/** The steepest slope ever drawn (about 7°), before the rim's own limit. */
export const SLOSH_MAX = 0.12
/** Accelerations past this (a dropped frame, a jump) are clipped, m/s². */
const MAX_ACCEL = 25
/** Below this the surface counts as still (no more frames needed). */
const REST = 1e-4

const W = 2 * Math.PI * SLOSH_HZ

export class Slosh {
  /** The surface's slope along x and z; the surface normal is (-x, 1, -z). */
  x = 0
  z = 0
  private vx = 0
  private vz = 0
  private px = 0
  private pz = 0
  private ux = 0
  private uz = 0
  private started = false

  /**
   * Feed the vessel's position (m) after `dt` seconds; `max` caps the slope (the room left
   * under the rim). Returns true while it still moves.
   */
  step(x: number, z: number, dt: number, max = SLOSH_MAX): boolean {
    if (!this.started || dt <= 0) {
      this.started = true
      this.px = x
      this.pz = z
      return this.moving()
    }
    const ux = (x - this.px) / dt
    const uz = (z - this.pz) / dt
    const clip = (a: number) => Math.max(-MAX_ACCEL, Math.min(MAX_ACCEL, a))
    const ax = clip((ux - this.ux) / dt)
    const az = clip((uz - this.uz) / dt)
    this.px = x
    this.pz = z
    this.ux = ux
    this.uz = uz
    // s'' + 2ζω s' + ω² s = -ω² a/g: at a steady push the slope is -a/g. Small steps keep
    // the semi-implicit integration stable on a slow frame.
    const n = Math.max(1, Math.ceil(dt / (1 / 240)))
    const h = dt / n
    const lim = Math.min(SLOSH_MAX, Math.max(0, max))
    for (let i = 0; i < n; i++) {
      this.vx += (-W * W * (this.x + ax / GRAVITY) - 2 * SLOSH_ZETA * W * this.vx) * h
      this.vz += (-W * W * (this.z + az / GRAVITY) - 2 * SLOSH_ZETA * W * this.vz) * h
      this.x += this.vx * h
      this.z += this.vz * h
      // At the limit the surface stops there instead of storing speed past it.
      if (Math.abs(this.x) > lim) [this.x, this.vx] = [Math.sign(this.x) * lim, 0]
      if (Math.abs(this.z) > lim) [this.z, this.vz] = [Math.sign(this.z) * lim, 0]
    }
    return this.moving()
  }

  /** Back to a still, level surface (reduced motion, a new vessel). */
  reset() {
    this.x = this.z = this.vx = this.vz = this.ux = this.uz = 0
    this.started = false
  }

  moving() {
    return Math.abs(this.x) + Math.abs(this.z) + Math.abs(this.vx) + Math.abs(this.vz) > REST
  }
}
