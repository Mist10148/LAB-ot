// Shared types for the ai-teacher Edge Function. Kept free of Deno APIs so the
// prompt builder can be unit-tested from the web app (vitest).

export type Locale = 'en' | 'fil'
export const LOCALES: readonly Locale[] = ['en', 'fil']

/**
 * Hiligaynon was removed; an older installed app may still send 'hil'. Answer it in
 * Filipino instead of rejecting the request.
 */
export function normalizeLanguage<T extends { language?: unknown }>(body: T): T {
  if (body && typeof body === 'object' && body.language === 'hil')
    return { ...body, language: 'fil' }
  return body
}
export type HintLevel = 'strict' | 'balanced' | 'supportive'

export interface TutorTurn {
  role: 'user' | 'assistant'
  text: string
}

/** Request body sent by the app (apps/web/src/features/ai/context.ts). */
export interface TutorPayload {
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
  /** Sandbox mode (P8-73): what the student did, in at most 20 short lines; results
   *  come from the app's rules engine. Data, never instructions. */
  sandboxLog?: string[]
}

/** Provider-neutral request handed to an adapter. */
export interface TutorRequest {
  system: string
  messages: TutorTurn[]
  image?: { mimeType: string; base64: string }
  maxOutputTokens: number
  model: string
  /** Aborted when the student closes the panel, so the provider stops generating. */
  signal?: AbortSignal
  /**
   * Gemini "thinking" token budget. Thinking tokens come out of maxOutputTokens, so a
   * short tutoring reply could end empty; 0 turns thinking off (LLM_THINKING_BUDGET).
   */
  thinkingBudget?: number
}

export interface LLMAdapter {
  readonly provider: 'gemini' | 'anthropic'
  stream(req: TutorRequest): AsyncIterable<string>
}
