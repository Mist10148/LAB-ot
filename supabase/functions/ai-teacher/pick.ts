// "Which experiment should we try first?" for the Experiment Finder. Pure TypeScript (no
// Deno APIs) so the web app's vitest suite can test it. Spec: docs/EXPERIMENT-FINDER.md §6.
//
// Grounded: the app sends only experiments its own rule-based Finder already found
// (ready / almost / virtual) and the model may only choose among those ids. It never
// invents experiments, materials or steps; anything else in the reply is dropped.
import { clean, LANGUAGE_NAME } from './prompt.ts'
import type { Locale } from './types.ts'

export const PICK_LIMITS = { candidates: 12, inventory: 40, picks: 3, reasonChars: 180 } as const

export interface PickCandidate {
  id: string
  title: string
  tier: 'ready' | 'almost' | 'virtual'
  /** Material names still missing (in English). */
  missing: string[]
  minutes: number
  grades: number[]
}

export interface PickPayload {
  kind: 'pick'
  language: Locale
  grade: number | null
  /** Material names the group has (in English). */
  inventory: string[]
  candidates: PickCandidate[]
}

export interface Pick {
  id: string
  /** One short sentence for the students, in their language. */
  reason: string
}

export const isPick = (b: unknown): b is { kind: 'pick' } =>
  !!b && typeof b === 'object' && (b as { kind?: unknown }).kind === 'pick'

const strings = (x: unknown, max: number) =>
  Array.isArray(x) && x.length <= max && x.every((v) => typeof v === 'string')

export function validatePick(p: Partial<PickPayload>): string | null {
  if (!p || typeof p !== 'object' || p.kind !== 'pick') return 'invalid body'
  if (!p.language || !['en', 'fil', 'hil'].includes(p.language)) return 'invalid language'
  if (p.grade !== null && !(typeof p.grade === 'number' && p.grade >= 1 && p.grade <= 12))
    return 'invalid grade'
  if (!strings(p.inventory, PICK_LIMITS.inventory)) return 'invalid inventory'
  const c = p.candidates
  if (!Array.isArray(c) || c.length === 0 || c.length > PICK_LIMITS.candidates)
    return 'invalid candidates'
  for (const x of c) {
    if (!x || typeof x.id !== 'string' || !/^[a-z0-9-]{1,60}$/.test(x.id)) return 'invalid id'
    if (typeof x.title !== 'string' || !['ready', 'almost', 'virtual'].includes(x.tier))
      return 'invalid candidate'
    if (!strings(x.missing, 20) || typeof x.minutes !== 'number' || !Array.isArray(x.grades))
      return 'invalid candidate'
  }
  return null
}

export function buildPickPrompt(p: PickPayload): string {
  const list = p.candidates
    .slice(0, PICK_LIMITS.candidates)
    .map(
      (c) =>
        `- id=${clean(c.id, 60)} | ${clean(c.title, 100)} | ${c.tier} | ${Number(c.minutes) || 0} min | grades ${c.grades.map(Number).join('/')} | missing: ${c.missing.length ? c.missing.map((m) => clean(m, 40)).join(', ') : 'nothing'}`,
    )
    .join('\n')
  return [
    'You help a group of Filipino students choose which hands-on science experiment to do first with the materials on their table.',
    `Their grade: ${p.grade ?? 'unknown'}. Materials they have: ${p.inventory.length ? p.inventory.map((m) => clean(m, 40)).join(', ') : 'none listed'}.`,
    'Candidates (already checked by the app for materials and safety):',
    list,
    'Choose up to 3 candidates, best first. Prefer: experiments they can do now (ready), a good fit for their grade, a clear and memorable result, and variety of topics.',
    'Only use ids from the list. Never add experiments, materials or steps, and never change any safety level.',
    `For each pick write one short, encouraging sentence (max 20 words) in ${LANGUAGE_NAME[p.language]} saying why it is a good choice for them.`,
    'Reply with ONLY a JSON object, no other text: {"picks":[{"id":"<id from the list>","reason":"<sentence>"}]}',
  ].join('\n')
}

/** Strict parse: only known ids, no duplicates, at most 3, reasons cleaned and capped. */
export function parsePicks(text: string, allowed: readonly string[]): Pick[] {
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return []
  let obj: unknown
  try {
    obj = JSON.parse(match[0])
  } catch {
    return []
  }
  const raw = (obj as { picks?: unknown })?.picks
  if (!Array.isArray(raw)) return []
  const ok = new Set(allowed)
  const seen = new Set<string>()
  const out: Pick[] = []
  for (const r of raw) {
    const id = (r as { id?: unknown })?.id
    const reason = (r as { reason?: unknown })?.reason
    if (typeof id !== 'string' || !ok.has(id) || seen.has(id)) continue
    seen.add(id)
    out.push({
      id,
      reason: clean(typeof reason === 'string' ? reason : '', PICK_LIMITS.reasonChars),
    })
    if (out.length === PICK_LIMITS.picks) break
  }
  return out
}
