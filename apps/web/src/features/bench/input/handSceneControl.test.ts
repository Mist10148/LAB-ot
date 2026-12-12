import { describe, expect, it, vi } from 'vitest'
import { driveHandScene } from './handSceneControl'

describe('camera hand scene control', () => {
  it('starts a drag, moves by the hand position, tilts and releases', () => {
    let active = false
    const drag = {
      dragging: () => active,
      begin: vi.fn(() => {
        active = true
      }),
      move: vi.fn(),
      tilt: vi.fn(),
      end: vi.fn(() => {
        active = false
      }),
      cancel: vi.fn(),
    }
    driveHandScene(
      [
        { type: 'carry', sourceId: 'cabbage', at: { x: 10, z: 20 } },
        { type: 'move', at: { x: 40, z: 50 } },
        { type: 'tilt', deg: 80 },
        { type: 'release' },
        { type: 'move', at: { x: 60, z: 70 } },
      ],
      drag,
      (x, y) => ({ x, y }),
    )
    expect(drag.begin).toHaveBeenCalledWith('cabbage')
    expect(drag.move).toHaveBeenCalledExactlyOnceWith({ x: 40, y: 50 })
    expect(drag.tilt).toHaveBeenCalledWith(80)
    expect(drag.end).toHaveBeenCalledOnce()
  })
})
