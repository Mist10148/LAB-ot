import { describe, expect, it } from 'vitest'
import { detectorModelUrls } from './modelUrl'

describe('detectorModelUrls (B-148)', () => {
  it('loads both bundled models with their hashes when there is no override', () => {
    expect(detectorModelUrls(undefined, 'aa', 'bb')).toEqual([
      '/models/sinag-detector-v0-coco-320.onnx?v=aa',
      '/models/sinag-detector-lab-320.onnx?v=bb',
    ])
  })
  it('treats an empty or blank override as no override', () => {
    expect(detectorModelUrls('', 'aa', 'bb')).toHaveLength(2)
    expect(detectorModelUrls('  ', 'aa', 'bb')).toHaveLength(2)
  })
  it('uses a custom model alone', () => {
    expect(detectorModelUrls('/models/custom.onnx', 'aa', 'bb')).toEqual(['/models/custom.onnx'])
  })
})
