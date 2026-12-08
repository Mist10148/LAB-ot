import { describe, expect, it } from 'vitest'
import mpPackage from '../../../../../../node_modules/@mediapipe/tasks-vision/package.json?raw'
import appPackage from '../../../../package.json?raw'
import { hasWasmSimd, MP_VERSION } from './handAssets'

describe('hand mode assets (P8-179)', () => {
  it('MP_VERSION is the installed @mediapipe/tasks-vision, pinned exactly', () => {
    expect(JSON.parse(mpPackage).version).toBe(MP_VERSION)
    expect(JSON.parse(appPackage).dependencies['@mediapipe/tasks-vision']).toBe(MP_VERSION)
  })
  it('WebAssembly SIMD is there in Node, so the check says yes', () => {
    expect(hasWasmSimd()).toBe(true)
  })
})
