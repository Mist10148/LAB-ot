/**
 * The MediaPipe hand landmarker (P8-179), in its own lazy chunk: only Hand mode imports
 * it, and only in a build with `VITE_FEATURE_HAND_TRACKING` on. Everything is served by
 * LAB-ot itself (no CDN): the wasm from public/mediapipe/<version>/ (scripts/sync-assets),
 * the model from public/models/. The service worker caches them the first time, so Hand
 * mode works offline after one use. Frames go in and 21 points come out; nothing is kept.
 */
import { HandLandmarker } from '@mediapipe/tasks-vision'
import { MP_VERSION } from './handAssets'

export type Delegate = 'GPU' | 'CPU'

export async function createHandLandmarker(delegate: Delegate): Promise<HandLandmarker> {
  const base = `${import.meta.env.BASE_URL}mediapipe/${MP_VERSION}/`
  return HandLandmarker.createFromOptions(
    {
      wasmLoaderPath: `${base}vision_wasm_internal.js`,
      wasmBinaryPath: `${base}vision_wasm_internal.wasm`,
    },
    {
      baseOptions: {
        modelAssetPath: `${import.meta.env.BASE_URL}models/hand-landmarker-float16-v1.task`,
        delegate,
      },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    },
  )
}
