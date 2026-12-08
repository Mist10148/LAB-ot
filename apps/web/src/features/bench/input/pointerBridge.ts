/**
 * Hand mode drives the bench through the same pointer path as Touch & mouse (P8-180): a
 * pinch is a press where the hand cursor is, moving the hand drags, letting go lifts, a
 * fist or a lost hand cancels, and a wrist tilt lifts right there (so a bottle over a cup
 * pours into it, as a near miss does on touch). The benches cannot tell the difference,
 * so pouring, knocking, standing up, scoring and Shared AR rules stay the same.
 *
 * Events go to the element under the cursor at the press and then to that same element,
 * as pointer capture would send them.
 */
import type { BenchIntent } from './intents'

/** The mouse's pointer id: always an active pointer, so benches may capture it. */
export const HAND_POINTER_ID = 1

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
