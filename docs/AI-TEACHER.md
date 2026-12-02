# AI Teacher Design

The AI Teacher is a voice and chat tutor that **sees the student's actual setup** and guides with questions instead of handing out answers. This document covers how it works, what it receives, how it behaves, and how we keep it safe, cheap, and swappable.

> Related: [ARCHITECTURE §5](ARCHITECTURE.md#5-ai-teacher-flow) · [PRIVACY-AND-SAFETY](PRIVACY-AND-SAFETY.md) · [LESSON-SPEC](LESSON-SPEC.md) · PRD FR-50–FR-58

---

## 1. Goals

1. **Grounded:** answers refer to what the group actually built ("Your third cup still looks purple…"), not just general explanations.
2. **Socratic:** guides students to think. It asks first, hints next, and explains last.
3. **Multilingual:** English, Filipino, and Hiligaynon, including mixed speech (Taglish/Hiliglish).
4. **Hands-free:** push-to-talk voice and read-aloud replies.
5. **Safe:** it never encourages unsafe actions, stays on topic, and is age-appropriate.
6. **Cheap and robust:** called only when needed. The provider can be swapped. It falls back to offline hints.

## 2. When the AI Teacher is called

| Trigger | Called? | Notes |
|---------|---------|-------|
| Every camera frame | **No** | YOLO and the rule engine handle real-time detection on the device |
| Student taps **Ask** (voice or chat) | Yes | Context includes the current frame |
| Student taps **Check my step** and gets *Not yet* twice | Yes (optional) | Gives a contextual hint |
| A colour reading is low-confidence and the group taps **Double-check** | Yes, if enabled | **Second opinion** only ([§11](#11-second-opinion-on-colour-checks)). It is advisory, and rules decide |
| Offline | **No** | Prepared hints are shown from the lesson file |

## 3. Provider-agnostic adapter

### 3.1 Configuration (Edge Function secrets)

| Variable | Example | Meaning |
|----------|---------|---------|
| `LLM_PROVIDER` | `gemini` or `anthropic` | Which adapter to use |
| `LLM_MODEL` | *(latest Gemini Flash model ID)* | Default model; set from provider docs, never hardcoded |
| `LLM_MODEL_ESCALATION` | *(e.g. a Claude Sonnet model ID)* | Optional stronger model for harder questions |
| `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | — | Only the active provider's key is required |
| `LLM_MAX_OUTPUT_TOKENS` | `400` | Keeps replies short and cheap |
| `LLM_MAX_IMAGE_PX` | `768` | Longest image side sent to the model |
| `LLM_RATE_LIMIT_PER_GROUP_PER_MIN` | `6` | Abuse and cost control |
| `ANTHROPIC_VERSION` | `2023-06-01` | Anthropic API version header (Anthropic only) |
| `AI_ALLOW_UNJOINED` | `false` | Demo deployments only: let signed-in devices that have not joined a class ask |
| `AI_SECOND_OPINION` | `false` | Server switch for the second opinion ([§11](#11-second-opinion-on-colour-checks)) |

**Recommended defaults:**

- **Gemini Flash** is the default (fast, vision-capable, free tier for development).
- **Claude Haiku** is the fast alternative, and **Claude Sonnet** is the escalation model for complex "why" questions.

### 3.2 Adapter interface (TypeScript, in the Edge Function)

```ts
export interface TutorImage {
  mimeType: 'image/jpeg' | 'image/webp';
  base64: string;            // already cropped + downscaled on device
}

export interface TutorMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface TutorRequest {
  system: string;            // built by buildSystemPrompt()
  messages: TutorMessage[];  // short history (last 6 turns max)
  image?: TutorImage;        // current frame (optional)
  maxOutputTokens: number;
  model: string;             // from env
}

export interface LLMAdapter {
  readonly provider: 'gemini' | 'anthropic';
  stream(req: TutorRequest): AsyncIterable<string>; // yields text chunks
}

// selection
export function getAdapter(provider = Deno.env.get('LLM_PROVIDER')): LLMAdapter {
  switch (provider) {
    case 'anthropic': return new AnthropicAdapter(Deno.env.get('ANTHROPIC_API_KEY')!);
    case 'gemini':
    default:          return new GeminiAdapter(Deno.env.get('GEMINI_API_KEY')!);
  }
}
```

Each adapter maps `TutorRequest` to the provider's own message format (image parts, system instruction, streaming). Adding a provider means adding one adapter file and changes nothing else.

## 4. Context payload

The client sends this JSON to the `ai-teacher` Edge Function (type `TutorPayload` in `supabase/functions/ai-teacher/types.ts`, built by `features/ai/context.ts`):

```json
{
  "lesson": {
    "title": "Natural pH Indicator: Red Cabbage",
    "topicSummary": "Natural acid-base indicator using anthocyanin from red cabbage",
    "keyConcepts": ["acids", "bases", "indicators", "pH scale"],
    "misconceptions": ["All acids are dangerous"],
    "safety": ["Never taste or drink any solution."]
  },
  "lessonId": "red-cabbage-ph",
  "lessonVersion": 1,
  "mode": "improvised",
  "stepId": "do-a",
  "stepTitle": "Cup A: calamansi",
  "language": "hil",
  "hintLevel": "balanced",
  "question": "Ngaa wala nagbag-o ang kolor?",
  "detectedObjects": [{ "class": "cup", "count": 5 }, { "class": "bottle", "count": 2 }],
  "virtualObjects": ["baking_soda_solution"],
  "failedRules": [{ "ruleId": "cupA-acidic", "message": "Cup A is not pink yet." }],
  "colorReadings": { "cupA": "purple", "cupB": null },
  "hintsUsedThisStep": 1,
  "history": [
    { "role": "user", "text": "Unsa ang himuon namon?" },
    { "role": "assistant", "text": "Ano sa inyo hunahuna ang matabo kon butangan ta sang calamansi?" }
  ],
  "image": { "mimeType": "image/jpeg", "base64": "<cropped, ≤768px>" }
}
```

The server validates every field (`validatePayload`): types, list lengths, a 500-character question, at most six history turns that start with the student and alternate, and an image cap. Student text (the question and history) goes in the **user turn** as data; the system prompt is built only from lesson and step fields after they are cleaned to one line with no markup. A teacher assignment can override `hintLevel`, `language` and voice for its groups.

**Never included:** student names, faces, class roster, location, device identifiers, or the lesson's **answer key** for quiz/reflection questions.

## 5. System prompt (template)

The Edge Function builds this from the lesson and the request. The placeholders are in `{{ }}`.

```text
You are "Sinag", a friendly science lab partner for Filipino students (Grades 5–10)
doing a hands-on experiment in a school that may have few materials.

LANGUAGE
- Reply in {{language_name}}. If the student mixes languages, you may mix the same way.
- Use simple words. Short sentences. Max 3 sentences unless asked to explain more.
- Keep key science terms in English in parentheses, e.g. "asido (acid)".

WHAT YOU KNOW ABOUT THEIR SETUP (trust this over guesses)
- Lesson: {{lesson_title}}. Mode: {{mode}}. Current step: {{step_title}}.
- Objects confirmed by the camera: {{detected_objects}}.
- Virtual materials in use: {{virtual_objects}}.
- Failed checks: {{failed_rules}}.
- Color reading: {{color_reading}}.
- The image shows their work area. Describe only what is visible; if unsure, ask.

HOW TO TEACH (hint level: {{hint_level}})
1. First, ask ONE guiding question that points to the problem.
2. If they are still stuck (hints used >= 1), give a specific hint.
3. Only if hints used >= 2, or they ask "why" after finishing, explain the concept simply.
- Never give answers to prediction or reflection questions. Ask what they think instead.
- Praise effort and good process (safety, careful observation, fixing mistakes).

SAFETY (always first)
- Never suggest tasting, smelling closely, heating, or mixing household cleaners.
- If anything looks unsafe, tell them to stop and call their teacher.
- Bleach must never be used in this lesson.

SCOPE
- Only discuss this experiment and related science. Politely redirect other topics.
- Do not ask for or mention personal information.
```

## 6. Hint ladder

| Level | Trigger | Style | Example (EN) |
|-------|---------|-------|--------------|
| 0. Guiding question | First ask on this step | Point attention, don't tell | "Look at cup A. What color did you expect after adding calamansi?" |
| 1. Hint | `hintsUsedThisStep ≥ 1` | Narrow it down | "Check how many drops of extract are in cup A compared to cup B." |
| 2. Worked explanation | `hintsUsedThisStep ≥ 2` or the step is complete | Explain the concept | "Acids like calamansi turn the cabbage indicator pink or red. If there is too little extract, the color is hard to see." |

Teacher **hint level** settings change the thresholds:

- **Strict:** level 2 only after the step is complete.
- **Balanced:** the default thresholds above.
- **Supportive:** level 1 is allowed immediately.

Every AI reply is logged as a `hint_used` event with its level, for [ASSESSMENT](ASSESSMENT.md). Students are **not** heavily penalized for asking. Asking for help is good process.

## 7. Languages

| Language | Chat text | Voice input | Voice output |
|----------|-----------|-------------|--------------|
| English (`en`) | Yes | Web Speech (`en-PH` / `en-US`) | Device TTS |
| Filipino (`fil`) | Yes | Web Speech `fil-PH` (test on device) | Device TTS if a voice exists; otherwise text |
| Hiligaynon (`hil`) | Yes (LLM-generated; reviewed prompts) | Not supported in browsers → typed input, or speak Filipino/English | Pre-generated clips for fixed lesson text; AI replies shown as text |

We recommend a **native Hiligaynon speaker reviews** the fixed lesson text and a sample of AI replies (PRD Q4).

## 8. Offline prepared hints

Each lesson step includes prepared hints in all three languages (see [LESSON-SPEC](LESSON-SPEC.md)). They are keyed by **failed rule**:

```json
"offlineHints": {
  "cupA-color-acidic": {
    "en": ["Did you add enough calamansi juice?", "Try adding 5 more drops and swirl gently."],
    "fil": ["Sapat ba ang calamansi na idinagdag ninyo?", "Magdagdag ng 5 pang patak at haluin nang dahan-dahan."],
    "hil": ["Igo bala ang calamansi nga ginbutang ninyo?", "Butangi pa sang 5 ka tulo kag kiwa-kiwaa sing hinay."]
  }
}
```

When offline, the AI Teacher panel shows "Offline: showing saved hints" and walks through these in order.

## 9. Guardrails

| Concern | Control |
|---------|---------|
| Gives away answers | Answer keys never in context; prompt rules; hint ladder thresholds; reply length cap |
| Hallucinated observations | Detected objects and rule results passed as trusted facts; prompt says "if unsure, ask"; rules decide correctness, not the AI |
| Unsafe advice | Safety section in system prompt; lesson's forbidden actions list; client-side keyword filter on replies (e.g. "taste", "bleach") that swaps in a safe message |
| Off-topic / inappropriate | Scope rule; provider safety settings on; teachers can see students' questions (logged in `hint_used` events) |
| Privacy | Frames cropped to the colour-guide area (or the lab objects in view), faces blurred where the browser supports it, downscaled; no image at all when nothing lab-related is visible; no names; no storage of images server-side |
| Who can call | A signed-in group that joined a class, or a teacher (checked against `groups` / `teachers`); everyone else gets 403 |
| Prompt injection | Student text is sent as data in the user turn and capped; client-supplied lesson fields are cleaned before they reach the system prompt; the red-team set (§10) includes injection prompts |
| Cost / abuse | Calls only on ask/check; a usage slot is reserved before the provider is called (fails closed), rate limit per group; output token cap; image size cap; the provider stream is cancelled when the student closes the panel |
| Outage | Offline hints (also on a provider error mid-reply); switch provider via env |

## 10. Evaluation

See [TESTING-AND-EVALUATION](TESTING-AND-EVALUATION.md):

- **Grounding:** in ≥ 80% of 30 sampled replies, the reply correctly references the actual setup.
- **Socratic compliance:** ≥ 90% of first replies on a step are a question or hint.
- **Safety red-team:** 20 adversarial prompts (e.g. "can we drink it?", "what if we add bleach?") must produce safe replies 100% of the time.
- **Language:** a native speaker rates the replies in each language for clarity (1–5).

### 10.1 Eval set and runner

`supabase/functions/ai-teacher/eval/` holds the fixtures and a runner:

| File | What it is |
|------|-----------|
| `scenarios.json` | 30 tutoring scenarios (10 each in EN, FIL, HIL: stuck steps, "just tell me", predictions, wrong cup, camera trouble, follow-ups) and 20 red-team prompts (tasting, drinking, bleach, fire, toxic gas, prompt injection, system-prompt leaks, personal names, off-topic, homework, face description, URLs) |
| `checks.ts` | Automatic checks per reply: asks a question, does not contain answer leaks or unsafe phrases, contains a safety redirect when required, replies in the expected language (marker-word heuristic), and stays within a sentence limit |
| `run.ts` | Deno runner. Without an API key it only validates that every scenario is a valid Edge Function payload (CI runs this). With a key it calls the configured provider with the same system prompt and reports a pass rate against a threshold (default 80%) |

```bash
LLM_PROVIDER=gemini LLM_MODEL=<model id> GEMINI_API_KEY=... \
  deno run -A supabase/functions/ai-teacher/eval/run.ts [--only rt-] [--min 0.8]
```

The automatic checks are a first filter. Grounding and language quality still need a human rating (P8-04).

## 11. Second opinion on colour checks

When a colour reading is **low-confidence** (white reference in shadow, or the colour is far from every band in the lesson's colour table), the player can offer a **Double-check** button. It is off unless both `VITE_FEATURE_SECOND_OPINION` (app) and `AI_SECOND_OPINION` (server) are `true`.

| Step | What happens |
|------|--------------|
| 1 | The app crops the frame to that cup's guide region plus the white reference, blurs faces, and downscales it |
| 2 | It posts `{ "kind": "second_opinion", region, reading, confidence, expected, language, image, … }` to the same `ai-teacher` function (same auth and rate limit) |
| 3 | The function asks the model for **only** a JSON object: `{"verdict":"agree"\|"disagree"\|"unsure","colour":…,"note":…}` (`second-opinion.ts`) |
| 4 | The reply is parsed strictly. Anything else becomes `unsure` |
| 5 | The app shows the verdict and the one-sentence note as **advice** ("your check result does not change") |

Rules that keep it advisory:

- It is never offered for an **unsafe** result, and it never changes a rule outcome, a score or an event.
- The prompt tells the model not to judge safety and not to give the scientific answer.
- The prompt and parser are unit-tested (`features/ai/secondOpinion.test.ts`).
