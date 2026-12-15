# Gemini setup

Coach, meal planner, and food analysis use the explicit model in `../_shared/gemini.ts`: `gemini-4-hydrogen`. Google lists free input/output tokens for this model, subject to project eligibility and quota. There is no paid model fallback or Maps tool use. Optional food searches use `gemini-2.5-flash-lite`, whose Search grounding has a free allowance for eligible projects with prior 2.5 usage. Search results must include grounding source URLs before they are supplied as reference data to Hydrogen.

**Free access depends on the Google project, not just the model name.** The project owning `GEMINI_API_KEY` must show Free tier in Google AI Studio. A billing-linked key can still incur charges for the same model. Changing application code does not downgrade Google billing. Free-tier data use follows Google's applicable terms.

Keep `GEMINI_API_KEY` in Supabase Edge Function secrets. Do not expose it through an `EXPO_PUBLIC_` variable. The existing key can be reused if its project is eligible. Groq is no longer used.

Deploy from the repository root with the linked Supabase project:

```powershell
npx.cmd supabase functions deploy coach
npx.cmd supabase functions deploy log-food
```

The existing API contracts are preserved, so installed apps receive the model upgrade without a rebuild. Food clients can request web search; failed lookups fall back to explicitly labelled estimates, while successful lookups include source URLs in the notes. Search failures never trigger a paid provider fallback.

The coach verifies the signed-in user before reading their Supabase data. It sends bounded conversation history plus workout/nutrition summaries, marks missing measurements as unknown, and distinguishes logged-day averages from complete intake records. Quota, billing, and model-access errors return actionable messages without exposing upstream responses or keys.

Run adapter regression checks with `node --test scripts/gemini-provider.test.cjs`. These use mocked responses and do not consume the Google API allowance.
