// Chromium flags shared by the files that set their own launch args (a test file's
// `launchOptions` replaces the project's, it does not merge with it).

/** A fake camera that grants itself, for the camera and overlay tests. */
export const FAKE_CAMERA = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
