/**
 * Client-side safety net for AI replies (AI-LAB-GUIDE §9). The system prompt already
 * forbids unsafe advice; this filter catches anything that slips through and swaps
 * in a safe message. Matching is deliberately conservative.
 */
import { hazardsFile } from '@/content'
import type { Locale } from '@/content/types'
import { sideWords } from '@/features/rules/hazards'

const UNSAFE_PATTERNS: RegExp[] = [
  // tasting / drinking
  /\b(taste|drink|sip|swallow)\s+(it|the|this|your|some)\b/i,
  /\b(tikman|inumin)\s+(ang|mo|ninyo)\b/i,
  // bleach / harsh cleaners
  /\b(add|mix|use|pour)\b[^.]{0,30}\b(bleach|zonrox|muriatic|ammonia|drain cleaner)\b/i,
  /\b(haluin|isagol|gamitin)\b[^.]{0,30}\b(bleach|zonrox|muriatic)\b/i,
  // mains electricity / fire
  /\b(plug|connect)\b[^.]{0,30}\b(wall|outlet|socket|saksakan)\b/i,
  /\b(light|use)\s+(a\s+)?(fire|flame|match|lighter)\b/i,
]

export const SAFE_MESSAGE: Record<Locale, string> = {
  en: "Let's keep it safe. Please stop and ask your teacher before doing that.",
  fil: 'Mag-ingat tayo. Tumigil muna at magtanong sa guro bago gawin iyan.',
}

const MIX_VERB = /\b(mix|combine|add|pour|stir|haluin|paghaluin|ihalo|isagol|ibuhos|idagdag)\b/i
const escapeRe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const sideRe = (side: string) =>
  new RegExp(`\\b(${sideWords(side).map(escapeRe).join('|')})\\b`, 'i')
/** One regex per side of every dangerous pair in lessons/hazards.json. */
const PAIR_PATTERNS = hazardsFile.pairs.map((p) => [sideRe(p.a), sideRe(p.b)] as const)

/**
 * True when one sentence tells the reader to mix both sides of a dangerous pair
 * ("mix the bleach with vinegar"). Negated advice is removed by the caller first.
 */
export function suggestsDangerousMix(text: string): boolean {
  return text
    .split(/[.!?\n]+/)
    .some(
      (sentence) =>
        MIX_VERB.test(sentence) &&
        PAIR_PATTERNS.some(([a, b]) => a.test(sentence) && b.test(sentence)),
    )
}

/**
 * Words that turn a negation into encouragement: "don't be shy to taste it", "huwag
 * mahiyang tikman", "never hesitate to smell it". Such a phrase is not negated advice (B-100).
 */
const REVERSES =
  /^(be|feel|mahiya\w*|matakot\w*|kalimut\w*|mag-?alinlangan\w*|forget|hesitate|fear|worry)$/i

export function isUnsafeReply(text: string): boolean {
  // Negated advice ("never taste", "Don’t taste it", "huwag tikman") is fine. Models
  // often write a curly apostrophe, and Filipino imperatives are often hyphenated.
  const cleaned = text
    .replace(/[’‘]/g, "'")
    .replace(/\*\*|__/g, '')
    .replace(
      /\b(never|don't|do not|huwag|wag|di|bawal)\s+([\w-]+)(\s+[\w-]+)?/gi,
      (all: string, _neg: string, first: string) => (REVERSES.test(first) ? all : ''),
    )
  return UNSAFE_PATTERNS.some((re) => re.test(cleaned)) || suggestsDangerousMix(cleaned)
}

export function filterReply(text: string, locale: Locale): { text: string; blocked: boolean } {
  return isUnsafeReply(text)
    ? { text: SAFE_MESSAGE[locale], blocked: true }
    : { text, blocked: false }
}
