import { useSettings } from './settings'
import { isStageMuted } from './stageMute'

/**
 * Short bench and lesson sounds (CC0 packs, CREDITS.md), played with Web Audio and loaded
 * on first use. Silent when sounds are off, the page is hidden, or the browser has no audio.
 */
export type Sfx =
  'pour' | 'grain' | 'splash' | 'pickup' | 'putdown' | 'bubble' | 'success' | 'complete' | 'error'

/**
 * The sound a stream makes: running liquid, or grains (sand, salt) from a spoon. Decided
 * from how the source goes in, so a solid never sounds like water (P8-238).
 */
export const pourSfx = (action?: string): Extract<Sfx, 'pour' | 'grain'> =>
  action === 'spoon' ? 'grain' : 'pour'

/** Each file is peak-normalised; these set how loud each sits under the voice. */
const GAIN: Record<Sfx, number> = {
  pour: 0.35,
  grain: 0.3,
  splash: 0.35,
  pickup: 0.3,
  putdown: 0.3,
  bubble: 0.35,
  success: 0.45,
  complete: 0.45,
  error: 0.3,
}

let ctx: AudioContext | null | undefined
const buffers = new Map<Sfx, Promise<AudioBuffer | null>>()

function context(): AudioContext | null {
  if (ctx !== undefined) return ctx
  const AC =
    typeof window === 'undefined'
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
  ctx = AC ? new AC() : null
  return ctx
}

/**
 * Grains falling: a second of noise, high-passed and pulsed unevenly so it patters instead
 * of hissing. Made here so it needs no file (and works offline).
 */
function grainBuffer(c: AudioContext): AudioBuffer {
  const seconds = 1
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate)
  const d = buf.getChannelData(0)
  let seed = 12345
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296
  let last = 0
  for (let i = 0; i < d.length; i++) {
    const white = rnd() * 2 - 1
    let hp = white - last * 0.92 // a rough high-pass
    last = white
    // Short random bursts (grains landing) over a quiet floor.
    const burst = rnd() < 0.012 ? 1 : 0
    hp *= 0.15 + burst * 0.85
    d[i] = hp * 0.8
  }
  return buf
}

function load(c: AudioContext, name: Sfx) {
  let p = buffers.get(name)
  if (!p && name === 'grain') {
    p = Promise.resolve(grainBuffer(c))
    buffers.set(name, p)
  }
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}sfx/${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then((b) => c.decodeAudioData(b))
      .catch(() => null)
    buffers.set(name, p)
  }
  return p
}

const enabled = () =>
  useSettings.getState().sounds &&
  !isStageMuted() &&
  typeof document !== 'undefined' &&
  !document.hidden

/** Start a sound; `seconds` cuts it short with a quick fade, `delay` waits first (s). */
async function start(name: Sfx, opts: { seconds?: number; delay?: number; loop?: boolean } = {}) {
  const c = context()
  if (!c) return null
  if (c.state === 'suspended') void c.resume().catch(() => undefined)
  const buf = await load(c, name)
  if (!buf) return null
  const src = c.createBufferSource()
  src.buffer = buf
  if (opts.loop) {
    // Skip the MP3 encoder's padding so the loop does not click.
    src.loop = true
    src.loopStart = 0.05
    src.loopEnd = buf.duration - 0.05
  }
  const gain = c.createGain()
  const at = c.currentTime + (opts.delay ?? 0)
  gain.gain.setValueAtTime(GAIN[name], at)
  src.connect(gain).connect(c.destination)
  src.start(at, opts.loop ? 0.05 : 0)
  if (opts.seconds !== undefined) fadeOut(c, src, gain, at + opts.seconds)
  return { c, src, gain }
}

function fadeOut(c: AudioContext, src: AudioBufferSourceNode, gain: GainNode, at: number) {
  const t = Math.max(at, c.currentTime)
  gain.gain.setValueAtTime(gain.gain.value, t)
  gain.gain.linearRampToValueAtTime(0, t + 0.15)
  src.stop(t + 0.16)
}

/** Haptics for the outcome sounds, so a group with sound off still feels a result. */
const BUZZ: Partial<Record<Sfx, number[]>> = {
  success: [30],
  complete: [30, 60, 30, 60, 80],
  error: [40, 60, 40],
}

/** Vibrate where the device can, and only after a tap (browsers refuse it before one). */
export function buzz(pattern: number[]) {
  const nav = navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }
  if (typeof nav.vibrate !== 'function' || nav.userActivation?.hasBeenActive === false) return
  nav.vibrate(pattern)
}

/** Play a sound once (and its buzz, if it has one). */
export function playSfx(name: Sfx, opts?: { seconds?: number; delay?: number }) {
  const pattern = BUZZ[name]
  if (pattern) buzz(pattern)
  if (enabled()) void start(name, opts)
}

let loop: ReturnType<typeof start> | null = null

/** The hand-poured stream's sound: on while liquid flows, off (with a short fade) after. */
export function pourLoop(on: boolean, name: 'pour' | 'grain' = 'pour') {
  if (on && !loop && enabled()) loop = start(name, { loop: true })
  else if (!on && loop) {
    const l = loop
    loop = null
    void l.then((n) => n && fadeOut(n.c, n.src, n.gain, n.c.currentTime))
  }
}
