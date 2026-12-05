import { detectWebGL } from './capabilities'

const canvasWith =
  (supported: string[], onLose = vi.fn()) =>
  () => ({
    getContext: (id: string) =>
      supported.includes(id)
        ? {
            getExtension: (n: string) =>
              n === 'WEBGL_lose_context' ? { loseContext: onLose } : null,
          }
        : null,
  })

describe('detectWebGL (P8-12)', () => {
  it('reports WebGL 2 and releases the probe context', () => {
    const lose = vi.fn()
    expect(detectWebGL(canvasWith(['webgl2', 'webgl'], lose))).toBe(2)
    expect(lose).toHaveBeenCalledTimes(1)
  })
  it('reports WebGL 1 (too old for three.js) when only webgl works', () => {
    expect(detectWebGL(canvasWith(['webgl']))).toBe(1)
    expect(detectWebGL(canvasWith(['experimental-webgl']))).toBe(1)
  })
  it('reports 0 when there is no WebGL', () => {
    expect(detectWebGL(canvasWith([]))).toBe(0)
  })
  it('treats a throwing getContext as no WebGL', () => {
    const boom = () => ({
      getContext: () => {
        throw new Error('GPU process crashed')
      },
    })
    expect(detectWebGL(boom)).toBe(0)
  })
})
