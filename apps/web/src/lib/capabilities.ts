/**
 * Device capability detection. Decides which modes and fallbacks to offer.
 * Spec: docs/ARCHITECTURE.md §6, PRD FR-02
 */
import { create } from 'zustand'

export interface Capabilities {
  camera: boolean
  /** WebGL 2 works, which three.js (the 3D bench) needs. Without it the 2D bench is used. */
  webgl: boolean
  /** Best WebGL version this browser gives a canvas: 2, 1 (too old for three.js) or 0. */
  webglVersion: WebGLVersion
  webgpu: boolean
  webxrAR: boolean
  speechRecognition: boolean
  speechSynthesis: boolean
  voices: string[]
  checked: boolean
}

interface CapState extends Capabilities {
  detect: () => Promise<void>
}

type SpeechWindow = Window & {
  SpeechRecognition?: unknown
  webkitSpeechRecognition?: unknown
}

export type WebGLVersion = 0 | 1 | 2

type CanvasLike = { getContext: (id: string) => unknown }

/**
 * Probe WebGL on throwaway canvases: webgl2, then webgl, then experimental-webgl. Each
 * context is released at once (WEBGL_lose_context) so the probe doesn't hold a GPU
 * context the 3D bench will need later. Never throws.
 */
export function detectWebGL(
  createCanvas: () => CanvasLike = () => document.createElement('canvas'),
): WebGLVersion {
  const tryContext = (...ids: string[]) => {
    for (const id of ids) {
      try {
        const gl = createCanvas().getContext(id) as {
          getExtension?: (name: string) => { loseContext?: () => void } | null
        } | null
        if (gl) {
          gl.getExtension?.('WEBGL_lose_context')?.loseContext?.()
          return true
        }
      } catch {
        // A blocked or crashed GPU process can throw; treat it as "no WebGL".
      }
    }
    return false
  }
  if (tryContext('webgl2')) return 2
  if (tryContext('webgl', 'experimental-webgl')) return 1
  return 0
}

/** Chrome fills the voice list asynchronously; wait briefly for `voiceschanged`. */
function loadVoices(timeoutMs = 1500): Promise<string[]> {
  const synth = window.speechSynthesis
  const now = synth.getVoices()
  if (now.length) return Promise.resolve(now.map((v) => v.lang))
  return new Promise((resolve) => {
    const done = () => {
      synth.removeEventListener?.('voiceschanged', done)
      clearTimeout(timer)
      resolve(synth.getVoices().map((v) => v.lang))
    }
    const timer = setTimeout(done, timeoutMs)
    synth.addEventListener?.('voiceschanged', done)
  })
}

export async function detectCapabilities(): Promise<Capabilities> {
  const nav = navigator as Navigator & {
    gpu?: { requestAdapter: () => Promise<unknown> }
    xr?: { isSessionSupported: (mode: string) => Promise<boolean> }
  }
  const camera = !!nav.mediaDevices?.getUserMedia
  // jsdom (unit tests) has a getContext stub that only logs "not implemented".
  const webglVersion = /jsdom/i.test(nav.userAgent) ? 0 : detectWebGL()
  const safe = async (fn: () => Promise<unknown>) => {
    try {
      return !!(await fn())
    } catch {
      return false
    }
  }
  const webgpu = await safe(async () => nav.gpu && (await nav.gpu.requestAdapter()))
  const webxrAR = await safe(
    async () => nav.xr && (await nav.xr.isSessionSupported('immersive-ar')),
  )
  const w = window as SpeechWindow
  const speechRecognition = !!(w.SpeechRecognition || w.webkitSpeechRecognition)
  const speechSynthesis = 'speechSynthesis' in window
  const voices = speechSynthesis ? await loadVoices() : []
  return {
    camera,
    webgl: webglVersion === 2,
    webglVersion,
    webgpu,
    webxrAR,
    speechRecognition,
    speechSynthesis,
    voices,
    checked: true,
  }
}

export const useCapabilities = create<CapState>()((set) => ({
  camera: false,
  // Assume 3D until detection says otherwise, so capable devices never flash the 2D bench.
  webgl: true,
  webglVersion: 2,
  webgpu: false,
  webxrAR: false,
  speechRecognition: false,
  speechSynthesis: false,
  voices: [],
  checked: false,
  detect: async () => set(await detectCapabilities()),
}))
