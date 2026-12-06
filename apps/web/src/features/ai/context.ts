/**
 * Builds the AI Lab Guide context payload (AI-LAB-GUIDE §4). Privacy rules:
 *  - crop the frame to the work area (union of lab-object boxes, or the colour guide)
 *  - blur faces when the browser FaceDetector API is available
 *  - downscale to ≤ 768 px; no names, class codes or group names are included
 */
import type { Lesson, Locale, Rect, Step } from '@/content/types'
import type { Detection } from '@/features/detection/decode'
import type { CheckResult } from '@/features/rules/engine'
import type { HintLevel } from '@/lib/settings'

export interface TutorTurn {
  role: 'user' | 'assistant'
  text: string
}

export interface TutorPayload {
  /** Non-secret lesson context for the system prompt (no answer keys). */
  lesson: {
    title: string
    topicSummary: string
    keyConcepts: string[]
    misconceptions: string[]
    safety: string[]
  }
  lessonId: string
  lessonVersion: number
  mode: string
  stepId: string
  stepTitle: string
  language: Locale
  hintLevel: HintLevel
  question: string
  detectedObjects: { class: string; count: number }[]
  virtualObjects: string[]
  failedRules: { ruleId: string; message: string }[]
  colorReadings: Record<string, string | null>
  hintsUsedThisStep: number
  history: TutorTurn[]
  image?: { mimeType: 'image/jpeg'; base64: string }
  /** Sandbox mode (P8-73): what the student did, ≤ 20 lines of ≤ 80 characters. */
  sandboxLog?: string[]
}

export const MAX_IMAGE_PX = 768

export interface Box {
  x1: number
  y1: number
  x2: number
  y2: number
}

/** Union of detection boxes (lab objects only) with a margin, clamped to the frame. */
export function workArea(dets: readonly Box[], width: number, height: number, margin = 0.08): Box {
  if (!dets.length) return { x1: 0, y1: 0, x2: width, y2: height }
  let x1 = Infinity
  let y1 = Infinity
  let x2 = -Infinity
  let y2 = -Infinity
  for (const d of dets) {
    x1 = Math.min(x1, d.x1)
    y1 = Math.min(y1, d.y1)
    x2 = Math.max(x2, d.x2)
    y2 = Math.max(y2, d.y2)
  }
  const mx = (x2 - x1) * margin
  const my = (y2 - y1) * margin
  return {
    x1: Math.max(0, x1 - mx),
    y1: Math.max(0, y1 - my),
    x2: Math.min(width, x2 + mx),
    y2: Math.min(height, y2 + my),
  }
}

/** Scale (w, h) so the longest side is at most `max`. */
export function fitWithin(w: number, h: number, max = MAX_IMAGE_PX): { w: number; h: number } {
  const s = Math.min(1, max / Math.max(w, h))
  return { w: Math.round(w * s), h: Math.round(h * s) }
}

type FaceDetectorCtor = new (opts?: { fastMode?: boolean }) => {
  detect: (src: CanvasImageSource) => Promise<{ boundingBox: DOMRectReadOnly }[]>
}

/** Normalized rects (0..1) of the colour guide, scaled to pixels and merged into one box. */
export function guideArea(rects: readonly Rect[], width: number, height: number): Box | null {
  if (!rects.length) return null
  return workArea(
    rects.map((r) => ({
      x1: r.x * width,
      y1: r.y * height,
      x2: (r.x + r.w) * width,
      y2: (r.y + r.h) * height,
    })),
    width,
    height,
    0.04,
  )
}

/**
 * Crop + blur faces + downscale a video frame. Returns base64 JPEG (no data: prefix).
 * Privacy: only the work area is sent: the colour guide (when the step uses it) or the
 * lab objects in view. With neither, no image is sent at all (never the full frame).
 */
export async function captureForTutor(
  video: HTMLVideoElement,
  dets: readonly Detection[],
  guide: readonly Rect[] = [],
): Promise<string | null> {
  const W = video.videoWidth
  const H = video.videoHeight
  if (!W || !H) return null
  const lab = dets.filter((d) => d.label !== 'person')
  const area = guideArea(guide, W, H) ?? (lab.length ? workArea(lab, W, H) : null)
  if (!area) return null
  const { w, h } = fitWithin(area.x2 - area.x1, area.y2 - area.y1)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(video, area.x1, area.y1, area.x2 - area.x1, area.y2 - area.y1, 0, 0, w, h)

  const FD = (window as unknown as { FaceDetector?: FaceDetectorCtor }).FaceDetector
  if (FD) {
    try {
      const faces = await new FD({ fastMode: true }).detect(canvas)
      for (const f of faces) {
        const b = f.boundingBox
        ctx.save()
        ctx.filter = 'blur(16px)'
        ctx.drawImage(canvas, b.x, b.y, b.width, b.height, b.x, b.y, b.width, b.height)
        ctx.restore()
        ctx.fillStyle = 'rgba(120,120,120,0.85)'
        ctx.fillRect(b.x, b.y, b.width, b.height)
      }
      // A frame that is mostly a face is not sent at all.
      if (faces.some((f) => (f.boundingBox.width * f.boundingBox.height) / (w * h) > 0.25))
        return null
    } catch {
      /* FaceDetector unavailable at runtime: rely on work-area crop */
    }
  }
  return canvas.toDataURL('image/jpeg', 0.7).split(',')[1] ?? null
}

/** What the sandbox may send about the student's actions (the server checks the same). */
export const SANDBOX_LINES = 20
export const SANDBOX_LINE = 80

export function buildPayload(args: {
  lesson: Lesson
  step: Step
  mode: string
  language: Locale
  hintLevel: HintLevel
  question: string
  confirmed: ReadonlyMap<string, number>
  virtual: string[]
  failed: CheckResult[]
  colors: Record<string, { label: string | null } | undefined>
  hintsUsed: number
  history: TutorTurn[]
  image?: string | null
  /** Sandbox mode: the action log as short lines (material names and engine results). */
  sandboxLog?: readonly string[]
}): TutorPayload {
  const { lesson, step } = args
  return {
    lesson: {
      title: lesson.title.en,
      topicSummary: lesson.aiTeacher.topicSummary,
      keyConcepts: lesson.aiTeacher.keyConcepts,
      misconceptions: lesson.aiTeacher.misconceptions,
      safety: Object.values(lesson.safety.notes).map((n) => n.text.en),
    },
    lessonId: lesson.id,
    lessonVersion: lesson.version,
    mode: args.mode,
    stepId: step.id,
    stepTitle: step.title.en,
    language: args.language,
    hintLevel: args.hintLevel,
    question: args.question.slice(0, 500),
    detectedObjects: [...args.confirmed.entries()]
      .filter(([cls]) => cls !== 'person')
      .map(([cls, count]) => ({ class: cls, count })),
    virtualObjects: args.virtual,
    failedRules: args.failed.map((r) => ({ ruleId: r.check.id, message: r.check.fail.en })),
    colorReadings: Object.fromEntries(
      Object.entries(args.colors).map(([k, v]) => [k, v?.label ?? null]),
    ),
    hintsUsedThisStep: args.hintsUsed,
    history: args.history.slice(-6),
    image: args.image ? { mimeType: 'image/jpeg', base64: args.image } : undefined,
    ...(args.sandboxLog
      ? { sandboxLog: args.sandboxLog.slice(-SANDBOX_LINES).map((l) => l.slice(0, SANDBOX_LINE)) }
      : {}),
  }
}
