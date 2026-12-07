/**
 * Paper Mode setup recognition client (P7-04, P7-23).
 *
 * Privacy: only called after the students tap "Send for AI analysis". It sends one
 * straightened page image (downscaled to at most 768 px, faces covered where the browser
 * can find them), the lesson id, the id of the lesson step the session is on, and the
 * language. No names, group, class or session
 * identifiers are in the request body; the sign-in token in the header is only used by
 * the server to check access and apply the rate limit. Nothing is stored here or on the
 * server, and the live camera stream is never sent.
 */
import { functionsUrl, getAccessToken } from '@/lib/supabase'
import { fitWithin } from '@/features/ai/context'
import {
  SETUP_LIMITS,
  stepSpec,
  validateStepSetup,
  type PaperSetup,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'
import type { PaperSetupPayload } from '../../../../../supabase/functions/ai-teacher/paper-setup.ts'
import type { PixelImage } from './scan'

export type RecognitionFailure =
  | 'offline'
  | 'not_configured'
  | 'not_enabled'
  | 'unauthorized'
  | 'rate_limited'
  | 'provider'
  | 'invalid_output'
  | 'image'
  /** The lesson step has no drawable setup (refused here or by the server). */
  | 'unsupported_step'

export class RecognitionError extends Error {
  readonly reason: RecognitionFailure
  constructor(reason: RecognitionFailure, detail?: string) {
    super(detail ? `${reason}: ${detail}` : reason)
    this.name = 'RecognitionError'
    this.reason = reason
  }
}

/** Largest response body read from the server, characters. */
const MAX_RESPONSE_CHARS = 32_000
/** Same cap the server applies to images (base64 characters). */
const MAX_IMAGE_BASE64 = 1_500_000

type FaceDetectorCtor = new (opts?: { fastMode?: boolean }) => {
  detect: (src: CanvasImageSource) => Promise<{ boundingBox: DOMRectReadOnly }[]>
}

/**
 * Turn the straightened page into a base64 JPEG (no data: prefix) for sending: at most
 * 768 px on the longest side, like the AI Lab Guide, with any face the browser finds
 * covered. Runs on the device only.
 */
export async function encodePage(page: PixelImage): Promise<string> {
  const full = document.createElement('canvas')
  full.width = page.width
  full.height = page.height
  const fctx = full.getContext('2d')
  if (!fctx || typeof ImageData === 'undefined') throw new RecognitionError('image')
  fctx.putImageData(new ImageData(new Uint8ClampedArray(page.data), page.width, page.height), 0, 0)
  const { w, h } = fitWithin(page.width, page.height)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new RecognitionError('image')
  ctx.drawImage(full, 0, 0, w, h)
  const FD = (window as unknown as { FaceDetector?: FaceDetectorCtor }).FaceDetector
  if (FD) {
    try {
      for (const f of await new FD({ fastMode: true }).detect(canvas)) {
        const b = f.boundingBox
        ctx.fillStyle = 'rgb(120,120,120)'
        ctx.fillRect(b.x, b.y, b.width, b.height)
      }
    } catch {
      /* FaceDetector unavailable at runtime: the page crop already excludes the room */
    }
  }
  const base64 = canvas.toDataURL('image/jpeg', 0.8).split(',')[1] ?? ''
  if (!base64 || base64.length > MAX_IMAGE_BASE64) throw new RecognitionError('image')
  return base64
}

export interface Recognized {
  /** The drawn setup, only the active step's apparatus, for the students to review. */
  setup: PaperSetup
  /** Drawn items that belong to other steps and were left out. */
  ignored: number
}

/**
 * Ask the server to name the apparatus for the lesson step the session is on; the reply is
 * validated again here against that step. The result is only a draft for the students to
 * review: it never passes the step by itself.
 */
export async function recognizeSetup(
  args: {
    lessonId: string
    stepId: string
    language: PaperSetupPayload['language']
    imageBase64: string
  },
  signal?: AbortSignal,
): Promise<Recognized> {
  if (!stepSpec(args.lessonId, args.stepId)) throw new RecognitionError('unsupported_step')
  const url = functionsUrl('ai-teacher')
  if (!url) throw new RecognitionError('not_configured')
  if (!navigator.onLine) throw new RecognitionError('offline')
  const payload: PaperSetupPayload = {
    kind: 'paper_setup',
    lessonId: args.lessonId,
    stepId: args.stepId,
    language: args.language,
    image: { mimeType: 'image/jpeg', base64: args.imageBase64 },
  }
  const token = await getAccessToken()
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
      },
      body: JSON.stringify(payload),
      signal,
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new RecognitionError(navigator.onLine ? 'provider' : 'offline')
  }
  if (res.status === 404) throw new RecognitionError('not_enabled')
  if (res.status === 401 || res.status === 403) throw new RecognitionError('unauthorized')
  if (res.status === 429) throw new RecognitionError('rate_limited')
  const text = await res.text()
  if (text.length > MAX_RESPONSE_CHARS) throw new RecognitionError('invalid_output', 'too long')
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    throw new RecognitionError(res.ok ? 'invalid_output' : 'provider', String(res.status))
  }
  if (!res.ok) {
    const error = (body as { error?: unknown } | null)?.error
    throw new RecognitionError(
      error === 'invalid_output'
        ? 'invalid_output'
        : error === 'unsupported step'
          ? 'unsupported_step'
          : 'provider',
      String(res.status),
    )
  }
  const reply = (body ?? {}) as { setup?: unknown; ignored?: unknown }
  const checked = validateStepSetup(reply.setup, args.lessonId, args.stepId)
  if (!checked.ok) throw new RecognitionError('invalid_output', checked.errors[0])
  const fromServer =
    Number.isInteger(reply.ignored) &&
    (reply.ignored as number) >= 0 &&
    (reply.ignored as number) <= SETUP_LIMITS.apparatus
      ? (reply.ignored as number)
      : 0
  return { setup: checked.setup, ignored: fromServer + checked.ignored }
}
