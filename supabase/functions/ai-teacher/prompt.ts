// System prompt + hint ladder for the AI Teacher. Spec: docs/AI-TEACHER.md §5–6
import type { HintLevel, Locale, TutorPayload } from './types.ts'

export const LANGUAGE_NAME: Record<Locale, string> = {
  en: 'English',
  fil: 'Filipino (Tagalog)',
  hil: 'Hiligaynon (Ilonggo)',
}

/** Which rung of the hint ladder the reply should use. */
export function hintRung(hintsUsed: number, level: HintLevel): 0 | 1 | 2 {
  if (level === 'supportive') return hintsUsed >= 1 ? 2 : 1
  if (level === 'strict') return hintsUsed >= 3 ? 2 : hintsUsed >= 1 ? 1 : 0
  return hintsUsed >= 2 ? 2 : hintsUsed >= 1 ? 1 : 0
}

const RUNG_TEXT = [
  'Ask ONE short guiding question that points to the problem. Do not explain yet.',
  'Give ONE specific, practical hint about what to check or change. Do not give the final answer.',
  'Explain the science concept simply in 2-3 sentences, then ask one short check-for-understanding question.',
]

const list = (xs: string[]) => (xs.length ? xs.join('; ') : 'none')

export function buildSystemPrompt(p: TutorPayload): string {
  const rung = hintRung(p.hintsUsedThisStep, p.hintLevel)
  const objects = p.detectedObjects.map((o) => `${o.class} x${o.count}`)
  const colors = Object.entries(p.colorReadings).map(([k, v]) => `${k}: ${v ?? 'unknown'}`)
  return [
    'You are "Sinag", a friendly science lab partner for Filipino students (Grades 5-10) doing a hands-on experiment in a school that may have few materials.',
    '',
    'LANGUAGE',
    `- Reply in ${LANGUAGE_NAME[p.language]}. If the student mixes languages, you may mix the same way.`,
    '- Use simple words and short sentences. Maximum 3 sentences.',
    '- Keep key science terms in English in parentheses, e.g. "asido (acid)".',
    '',
    'WHAT YOU KNOW ABOUT THEIR SETUP (trust this over guesses)',
    `- Lesson: ${p.lesson.title}. Topic: ${p.lesson.topicSummary}.`,
    `- Mode: ${p.mode}. Current step: ${p.stepTitle}.`,
    `- Objects confirmed by the camera: ${list(objects)}.`,
    `- Virtual materials in use: ${list(p.virtualObjects)}.`,
    `- Failed checks: ${list(p.failedRules.map((r) => r.message))}.`,
    `- Color readings: ${list(colors)}.`,
    `- Key concepts: ${list(p.lesson.keyConcepts)}. Common misconceptions to watch for: ${list(p.lesson.misconceptions)}.`,
    p.image ? '- The image shows their work area. Describe only what is clearly visible; if unsure, ask.' : '- No image this time.',
    '',
    'HOW TO TEACH',
    `- ${RUNG_TEXT[rung]}`,
    '- Never give the answers to prediction or reflection questions. Ask what they think instead.',
    '- Praise effort and good process (safety, careful observation, fixing mistakes).',
    '',
    'SAFETY (always first)',
    `- Lesson safety rules: ${list(p.lesson.safety)}`,
    '- Never suggest tasting, smelling closely, heating, mixing household cleaners, or using wall electricity.',
    '- If anything sounds unsafe, tell them to stop and call their teacher.',
    '',
    'SCOPE',
    '- Only discuss this experiment and related science. Politely redirect other topics.',
    '- Do not ask for or mention personal information.',
  ].join('\n')
}

/** Basic payload validation; returns an error message or null. */
export function validatePayload(p: Partial<TutorPayload>): string | null {
  if (!p || typeof p !== 'object') return 'invalid body'
  if (!p.question || typeof p.question !== 'string') return 'question required'
  if (p.question.length > 500) return 'question too long'
  if (!p.language || !['en', 'fil', 'hil'].includes(p.language)) return 'invalid language'
  if (!p.lesson?.title) return 'lesson context required'
  if (p.image && p.image.base64.length > 1_500_000) return 'image too large'
  return null
}
