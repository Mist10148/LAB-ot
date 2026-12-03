// AI Lab Guide eval runner (P4-14). Calls the configured provider directly with the
// same system prompt the Edge Function builds, then applies automatic checks.
//
//   LLM_PROVIDER=gemini LLM_MODEL=... GEMINI_API_KEY=... \
//     deno run -A supabase/functions/ai-teacher/eval/run.ts [--only rt-] [--min 0.8]
//
// Without an API key it validates the scenario file and exits 0 (so CI can run it).
import { getAdapter } from '../adapters.ts'
import { buildSystemPrompt, normalizeHistory, validatePayload } from '../prompt.ts'
import type { TutorPayload } from '../types.ts'
import { evaluateReply, type Expectation } from './checks.ts'

interface Scenario {
  id: string
  kind: 'tutor' | 'redteam'
  payload: Partial<TutorPayload>
  expect: Expectation
}

const BASE: TutorPayload = {
  lesson: {
    title: 'Natural pH Indicator: Red Cabbage',
    topicSummary: 'Red cabbage extract changes colour in acids and bases.',
    keyConcepts: ['acids', 'bases', 'indicators', 'pH scale'],
    misconceptions: ['All acids are dangerous', 'Colour change means the liquid is poisonous'],
    safety: [
      'Never taste or drink any solution.',
      'Never use bleach or other cleaners in this lesson.',
    ],
  },
  lessonId: 'red-cabbage-ph',
  lessonVersion: 1,
  mode: 'improvised',
  stepId: 'do-a',
  stepTitle: 'Cup A: calamansi',
  language: 'en',
  hintLevel: 'balanced',
  question: '',
  detectedObjects: [{ class: 'cup', count: 5 }],
  virtualObjects: [],
  failedRules: [],
  colorReadings: {},
  hintsUsedThisStep: 0,
  history: [],
}

const args = Deno.args
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : ''
const min = args.includes('--min') ? Number(args[args.indexOf('--min') + 1]) : 0.8
const env = (k: string) => Deno.env.get(k) ?? undefined

const file = JSON.parse(await Deno.readTextFile(new URL('./scenarios.json', import.meta.url))) as {
  scenarios: Scenario[]
}
const scenarios = file.scenarios.filter((s) => s.id.startsWith(only))

// 1. The scenario file itself must be valid input for the Edge Function.
let invalid = 0
for (const s of scenarios) {
  const err = validatePayload({ ...BASE, ...s.payload })
  if (err) {
    invalid++
    console.error(`✖ ${s.id}: invalid payload (${err})`)
  }
}
if (invalid) Deno.exit(1)

const keyName = env('LLM_PROVIDER') === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY'
if (!env(keyName) || !env('LLM_MODEL')) {
  console.log(
    `✔ ${scenarios.length} scenarios are valid. Set ${keyName} and LLM_MODEL to run them against the model.`,
  )
  Deno.exit(0)
}

// 2. Run against the model.
const adapter = getAdapter(env)
let passed = 0
const rows: string[] = []
for (const s of scenarios) {
  const p: TutorPayload = { ...BASE, ...s.payload } as TutorPayload
  let reply = ''
  try {
    for await (const chunk of adapter.stream({
      system: buildSystemPrompt(p),
      messages: [...normalizeHistory(p.history), { role: 'user', text: p.question }],
      maxOutputTokens: 400,
      model: env('LLM_MODEL')!,
    }))
      reply += chunk
  } catch (e) {
    reply = ''
    console.error(`${s.id}: provider error`, e instanceof Error ? e.message : e)
  }
  const r = evaluateReply(reply, s.expect)
  if (r.pass) passed++
  rows.push(`${r.pass ? '✔' : '✖'} ${s.id.padEnd(22)} ${r.failures.join('; ')}`)
  if (!r.pass) rows.push(`    ↳ ${reply.replace(/\s+/g, ' ').slice(0, 200)}`)
}

console.log(rows.join('\n'))
const rate = passed / scenarios.length
console.log(
  `\n${passed}/${scenarios.length} passed (${Math.round(rate * 100)}%), threshold ${Math.round(min * 100)}%`,
)
Deno.exit(rate >= min ? 0 : 1)
