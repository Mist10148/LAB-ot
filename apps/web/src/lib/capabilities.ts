/**
 * Device capability detection. Decides which modes and fallbacks to offer.
 * Spec: docs/ARCHITECTURE.md §6, PRD FR-02
 */
import { create } from 'zustand'

export interface Capabilities {
  camera: boolean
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
  return { camera, webgpu, webxrAR, speechRecognition, speechSynthesis, voices, checked: true }
}

export const useCapabilities = create<CapState>()((set) => ({
  camera: false,
  webgpu: false,
  webxrAR: false,
  speechRecognition: false,
  speechSynthesis: false,
  voices: [],
  checked: false,
  detect: async () => set(await detectCapabilities()),
}))
