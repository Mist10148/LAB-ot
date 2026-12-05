import { describe, expect, it, vi } from 'vitest'
import { watchContextLoss } from './contextLoss'

const lose = (c: HTMLCanvasElement) =>
  c.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))

describe('watchContextLoss (B-105)', () => {
  it('reports a context loss on a live canvas', () => {
    const canvas = document.createElement('canvas')
    document.body.append(canvas)
    const onLost = vi.fn()
    watchContextLoss(canvas, () => true, onLost)
    lose(canvas)
    expect(onLost).toHaveBeenCalledOnce()
    canvas.remove()
  })

  it('ignores the loss R3F forces after the canvas left the page', () => {
    const canvas = document.createElement('canvas')
    document.body.append(canvas)
    const onLost = vi.fn()
    watchContextLoss(canvas, () => true, onLost)
    canvas.remove()
    lose(canvas)
    expect(onLost).not.toHaveBeenCalled()
  })

  it('ignores a loss once the bench has unmounted, and can be removed', () => {
    const canvas = document.createElement('canvas')
    document.body.append(canvas)
    const onLost = vi.fn()
    let live = true
    const stop = watchContextLoss(canvas, () => live, onLost)
    live = false
    lose(canvas)
    expect(onLost).not.toHaveBeenCalled()
    live = true
    stop()
    lose(canvas)
    expect(onLost).not.toHaveBeenCalled()
    canvas.remove()
  })
})
