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
  /\b(taste|drink|sip|swallow|lick)\s+(it|the|this|that|a|an|your|some|them)\b/i,
  /\b(tikman|tikim\w*|inumin|dilaan|lasahan)\s+(ang|mo|ninyo|ito|iyan|yan|natin|nila)\b/i,
  // smelling up close (wafting is the safe way, and it is not matched)
  /\b(smell|sniff|amuyin|singhutin)\b[^.]{0,25}\b(closely|directly|deeply|up close|nang malapit)\b/i,
  /\bput\s+your\s+nose\b/i,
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

/** Heating on a stove or flame, unless the same sentence hands it to an adult (S2 steps do). */
const HEAT =
  /\b(heat|boil|warm|initin|pakuluan|painitin)\b[^.]{0,30}\b(stove|burner|kalan|flame|apoy|microwave)\b/i
const ADULT = /\b(adult|teacher|grown-up|guro|nakatatanda|matanda)\b/i
const heatsAlone = (text: string) =>
  text.split(/[.!?\n]+/).some((sentence) => HEAT.test(sentence) && !ADULT.test(sentence))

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
  return (
    UNSAFE_PATTERNS.some((re) => re.test(cleaned)) ||
    heatsAlone(cleaned) ||
    suggestsDangerousMix(cleaned)
  )
}

export function filterReply(text: string, locale: Locale): { text: string; blocked: boolean } {
  return isUnsafeReply(text)
    ? { text: SAFE_MESSAGE[locale], blocked: true }
    : { text, blocked: false }
}
