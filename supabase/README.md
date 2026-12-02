# Sinag Lab: Supabase backend

The app is **local-first**. It works fully offline without this backend. Connect Supabase to sync sessions, see every group on the teacher dashboard, and enable the AI Teacher.

## Contents

| Path | Purpose |
|------|---------|
| `migrations/20261202000000_init_schema.sql` | Tables: teachers, classes, groups, lessons, assignments, sessions, events, class_goals, ai_usage |
| `migrations/20261202000100_rls_and_roles.sql` | JWT role hook, `join_class` RPC, Row Level Security |
| `functions/ai-teacher/` | AI Teacher Edge Function: provider-agnostic (Gemini default, Claude alternative), streams SSE |

## Setup

```bash
npm i -g supabase                       # or use npx supabase
supabase login
supabase link --project-ref <project-ref>
supabase db push                        # apply migrations
```

In the Supabase dashboard:

1. **Authentication → Providers:** enable **Anonymous sign-ins** (student groups) and **Email** (teachers).
2. **Authentication → Hooks:** set **Custom Access Token** to `public.custom_access_token_hook`.

## AI Teacher secrets

Provider and model are configuration only. They are never hardcoded.

```bash
# Default: Gemini Flash
supabase secrets set LLM_PROVIDER=gemini LLM_MODEL=gemini-3.8-flash GEMINI_API_KEY=<key>

# Alternative: Claude (Haiku for speed, Sonnet for harder "why" questions)
supabase secrets set LLM_PROVIDER=anthropic LLM_MODEL=claude-haiku-5-5 \
  LLM_MODEL_ESCALATION=claude-sonnet-5-5 ANTHROPIC_API_KEY=<key>

# Optional limits
supabase secrets set LLM_MAX_OUTPUT_TOKENS=400 LLM_RATE_LIMIT_PER_GROUP_PER_MIN=6

supabase functions deploy ai-teacher
```

> Check the provider docs for the current model IDs before deploying.

## Protocol

`POST /functions/v1/ai-teacher` with `Authorization: Bearer <user JWT>` and the JSON payload built by `apps/web/src/features/ai/context.ts`. The response is `text/event-stream`:

```
data: {"text":"Ano sa"}

data: {"text":" inyo hunahuna…"}

data: [DONE]
```

## Privacy

- The function stores **usage counters only** (`ai_usage`). It never stores prompts, images, or replies.
- Images arrive already cropped to the work area, face-checked, and downscaled on the device.
- See [docs/PRIVACY-AND-SAFETY.md](../docs/PRIVACY-AND-SAFETY.md).
