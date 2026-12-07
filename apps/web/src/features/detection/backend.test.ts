import { backendLabel } from './backend'

describe('backendLabel (B-163)', () => {
  it('names one runtime when both models share it', () => {
    expect(backendLabel(['webgpu', 'webgpu'])).toBe('webgpu')
    expect(backendLabel(['wasm'])).toBe('wasm')
  })
  it('names both when the models landed on different runtimes', () => {
    expect(backendLabel(['webgpu', 'wasm'])).toBe('webgpu+wasm')
  })
  it('says none before any model loaded', () => {
    expect(backendLabel([])).toBe('none')
  })
})
