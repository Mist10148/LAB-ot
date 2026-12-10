import { describe, expect, it } from 'vitest'
import {
  BENCH_TILT_EVENT,
  HAND_POINTER_ID,
  PointerBridge,
  scenePointerCapture,
  type BenchTiltDetail,
} from './pointerBridge'

function setup() {
  const a = document.createElement('div')
  const b = document.createElement('div')
  document.body.append(a, b)
  const log: string[] = []
  for (const [name, el] of [
    ['a', a],
    ['b', b],
  ] as const)
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'])
      el.addEventListener(type, (e) => {
        const p = e as MouseEvent & { pointerId: number }
        log.push(`${name}:${type}@${p.clientX},${p.clientY}#${p.pointerId}`)
      })
  // `a` fills x < 100; `b` the rest.
  const bridge = new PointerBridge((x) => (x < 100 ? a : b))
  return { bridge, log }
}

describe('PointerBridge (P8-180)', () => {
  it('allows R3F capture to continue when the browser rejects a simulated hand pointer', () => {
    const target = {
      setPointerCapture: () => {
        throw new DOMException('not active', 'NotFoundError')
      },
      releasePointerCapture: () => {
        throw new DOMException('not active', 'NotFoundError')
      },
    }
    expect(() => scenePointerCapture(target, HAND_POINTER_ID, 'set', false)).not.toThrow()
    expect(() => scenePointerCapture(target, HAND_POINTER_ID, 'release', false)).not.toThrow()
    expect(() => scenePointerCapture(target, HAND_POINTER_ID, 'set', true)).toThrow()
  })
  it('a pinch presses where the cursor is, then moves and lifts on that element', () => {
    const { bridge, log } = setup()
    bridge.apply([
      { type: 'carry', sourceId: 'bench', at: { x: 10, z: 20 } },
      { type: 'move', at: { x: 150, z: 25 } },
      { type: 'release' },
    ])
    expect(log).toEqual([
      `a:pointerdown@10,20#${HAND_POINTER_ID}`,
      `a:pointermove@150,25#${HAND_POINTER_ID}`,
      `a:pointerup@150,25#${HAND_POINTER_ID}`,
    ])
    expect(bridge.pressed).toBe(false)
  })
  it('a wrist tilt tips the held source and keeps it held (P8-202)', () => {
    const { bridge, log } = setup()
    const tilts: number[] = []
    const on = (e: Event) => void tilts.push((e as CustomEvent<BenchTiltDetail>).detail.deg)
    window.addEventListener(BENCH_TILT_EVENT, on)
    bridge.apply([
      { type: 'carry', sourceId: 'bench', at: { x: 10, z: 20 } },
      { type: 'move', at: { x: 160, z: 20 } },
      { type: 'tilt', deg: 80 },
      { type: 'move', at: { x: 170, z: 20 } },
      { type: 'release' },
      { type: 'tilt', deg: 90 }, // nothing held: nothing to tip
    ])
    window.removeEventListener(BENCH_TILT_EVENT, on)
    expect(tilts).toEqual([80])
    expect(log.map((l) => l.split('@')[0])).toEqual([
      'a:pointerdown',
      'a:pointermove',
      'a:pointermove',
      'a:pointerup',
    ])
  })
  it('a fist or lost hand cancels instead of lifting', () => {
    const { bridge, log } = setup()
    bridge.apply([{ type: 'carry', sourceId: 'bench', at: { x: 120, z: 5 } }, { type: 'cancel' }])
    expect(log.map((l) => l.split('@')[0])).toEqual(['b:pointerdown', 'b:pointercancel'])
  })
  it('moves with nothing pressed send nothing', () => {
    const { bridge, log } = setup()
    bridge.apply([{ type: 'move', at: { x: 1, z: 1 } }, { type: 'release' }, { type: 'cancel' }])
    expect(log).toEqual([])
  })
})
