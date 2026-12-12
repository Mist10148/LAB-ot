/**
 * Hand mode drives the bench through the same pointer path as Touch & mouse (P8-180): a
 * pinch is a press where the hand cursor is, moving the hand drags, letting go lifts, and
 * a fist or a lost hand cancels. The wrist's tilt goes out as a `BENCH_TILT_EVENT` (the
 * pointer has no tilt of its own), which a bench treats as the wheel or a pulled finger:
 * it tips the held source (P8-202). Pouring, scoring and Shared AR rules stay the same.
 *
 * Events go to the element under the cursor at the press and then to that same element,
 * as pointer capture would send them.
 */
import type { BenchIntent } from './intents'

/** The mouse's pointer id: always an active pointer, so benches may capture it. */
export const HAND_POINTER_ID = 1

/** Sent on `window` with `{ deg }`: tip the held source to `deg` from upright. */
export const BENCH_TILT_EVENT = 'sinag:bench-tilt'
export type BenchTiltDetail = { deg: number }

/** Synchronous hit test supplied by the 3D scene for the camera hand cursor. */
export const HAND_PICK_EVENT = 'sinag:hand-pick'
export type HandPickDetail = { x: number; y: number; source: string | null }
/** Camera hand intents go straight to the 3D drag controller. */
export const HAND_SCENE_EVENT = 'sinag:hand-scene'

/** R3F records its own capture before the browser rejects a simulated pointer. */
export function scenePointerCapture(
  target: Pick<Element, 'setPointerCapture' | 'releasePointerCapture'>,
  pointerId: number,
  action: 'set' | 'release',
  trusted: boolean,
) {
  try {
    if (action === 'set') target.setPointerCapture(pointerId)
    else target.releasePointerCapture(pointerId)
  } catch (error) {
    if (trusted || !(error instanceof DOMException) || error.name !== 'NotFoundError') throw error
  }
}

export class PointerBridge {
  private down: Element | null = null
  private last = { x: 0, y: 0 }

  constructor(private elementAt: (x: number, y: number) => Element | null) {}

  get pressed() {
    return this.down !== null
  }

  /** Carry out hand intents; points (`at`) are client pixels. */
  apply(intents: readonly BenchIntent[]) {
    for (const i of intents) {
      switch (i.type) {
        case 'carry': {
          if (this.down) this.send('pointercancel', this.last)
          const el = this.elementAt(i.at.x, i.at.z)
          this.down = el
          this.last = { x: i.at.x, y: i.at.z }
          if (el) this.send('pointerdown', this.last)
          break
        }
        case 'move':
          this.last = { x: i.at.x, y: i.at.z }
          if (this.down) this.send('pointermove', this.last)
          break
        case 'tilt':
          if (this.down)
            window.dispatchEvent(
              new CustomEvent<BenchTiltDetail>(BENCH_TILT_EVENT, { detail: { deg: i.deg } }),
            )
          break
        case 'release':
          if (this.down) this.send('pointerup', this.last)
          this.down = null
          break
        case 'cancel':
          if (this.down) this.send('pointercancel', this.last)
          this.down = null
          break
        default:
          break
      }
    }
  }

  private send(type: string, p: { x: number; y: number }) {
    const el = this.down
    if (!el) return
    const pressed = type === 'pointerdown' || type === 'pointermove'
    const init: PointerEventInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: p.x,
      clientY: p.y,
      pointerId: HAND_POINTER_ID,
      pointerType: 'mouse',
      isPrimary: true,
      button: type === 'pointermove' ? -1 : 0,
      buttons: pressed ? 1 : 0,
    }
    // jsdom (tests) has no PointerEvent: a MouseEvent with the pointer fields set will do.
    const ev =
      typeof PointerEvent === 'function'
        ? new PointerEvent(type, init)
        : Object.assign(new MouseEvent(type, init), {
            pointerId: HAND_POINTER_ID,
            pointerType: 'mouse',
            isPrimary: true,
          })
    el.dispatchEvent(ev)
  }
}
