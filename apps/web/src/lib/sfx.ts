import { useSettings } from './settings'

/**
 * Short bench and lesson sounds (CC0 packs, CREDITS.md), played with Web Audio and loaded
 * on first use. Silent when sounds are off, the page is hidden, or the browser has no audio.
 */
export type Sfx =
  'pour' | 'splash' | 'pickup' | 'putdown' | 'bubble' | 'success' | 'complete' | 'error'

/** Each file is peak-normalised; these set how loud each sits under the voice. */
const GAIN: Record<Sfx, number> = {
  pour: 0.35,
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

function load(c: AudioContext, name: Sfx) {
  let p = buffers.get(name)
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
  useSettings.getState().sounds && typeof document !== 'undefined' && !document.hidden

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

/** Play a sound once. */
export function playSfx(name: Sfx, opts?: { seconds?: number; delay?: number }) {
  if (enabled()) void start(name, opts)
}

let loop: ReturnType<typeof start> | null = null

/** The hand-poured stream's sound: on while liquid flows, off (with a short fade) after. */
export function pourLoop(on: boolean) {
  if (on && !loop && enabled()) loop = start('pour', { loop: true })
  else if (!on && loop) {
    const l = loop
    loop = null
    void l.then((n) => n && fadeOut(n.c, n.src, n.gain, n.c.currentTime))
  }
}
