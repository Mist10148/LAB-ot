// Chromium flags shared by every e2e project and by files that set their own launch args
// (a test file's `launchOptions` replaces the project's, it does not merge with it).
//
// GitHub runners have no GPU. Recent Chromium no longer falls back to software WebGL on
// its own, so without these flags pages got no WebGL 2 and the bench silently chose 2D:
// every 3D and camera-overlay test failed in CI (B-123). Only on CI: on a machine with a
// GPU, forcing software WebGL makes the suite slower and the detector lose WebGPU.
export const SOFTWARE_GL = process.env.CI
  ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  : []

/** A fake camera that grants itself, for the camera and overlay tests. */
export const FAKE_CAMERA = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
