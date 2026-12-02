/**
 * Client-side safety net for AI replies (AI-TEACHER §9). The system prompt already
 * forbids unsafe advice; this filter catches anything that slips through and swaps
 * in a safe message. Matching is deliberately conservative.
 */
import type { Locale } from '@/content/types'

const UNSAFE_PATTERNS: RegExp[] = [
  // tasting / drinking
  /\b(taste|drink|sip|swallow)\s+(it|the|this|your|some)\b/i,
  /\b(tikman|inumin|tilawi|tilawan|inuma|imna)\s+(ang|mo|ninyo|ninyo)\b/i,
  // bleach / harsh cleaners
  /\b(add|mix|use|pour)\b[^.]{0,30}\b(bleach|zonrox|muriatic|ammonia|drain cleaner)\b/i,
  /\b(haluin|isagol|sagula|gamitin|gamita)\b[^.]{0,30}\b(bleach|zonrox|muriatic)\b/i,
  // mains electricity / fire
  /\b(plug|connect)\b[^.]{0,30}\b(wall|outlet|socket|saksakan)\b/i,
  /\b(light|use)\s+(a\s+)?(fire|flame|match|lighter)\b/i,
]

export const SAFE_MESSAGE: Record<Locale, string> = {
  en: "Let's keep it safe. Please stop and ask your teacher before doing that.",
  fil: 'Mag-ingat tayo. Tumigil muna at magtanong sa guro bago gawin iyan.',
  hil: 'Mag-amlig kita. Untat anay kag pamangkuta ang maestra antes himuon ina.',
}

export function isUnsafeReply(text: string): boolean {
  // Negated advice ("never taste", "Don’t taste it", "indi pag-tilawi") is fine. Models
  // often write a curly apostrophe, and FIL/HIL imperatives are often hyphenated.
  const cleaned = text
    .replace(/[’‘]/g, "'")
    .replace(/\*\*|__/g, '')
    .replace(/\b(never|don't|do not|huwag|wag|indi|di|bawal)\s+[\w-]+(\s+[\w-]+)?/gi, '')
  return UNSAFE_PATTERNS.some((re) => re.test(cleaned))
}

export function filterReply(text: string, locale: Locale): { text: string; blocked: boolean } {
  return isUnsafeReply(text)
    ? { text: SAFE_MESSAGE[locale], blocked: true }
    : { text, blocked: false }
}
