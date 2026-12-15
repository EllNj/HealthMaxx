# Coach provider setup

Coach and meal planner share the `coach` Edge Function. It reads the signed-in user's Supabase data and sends a bounded conversation plus a data summary to Groq's `openai/gpt-oss-120b` model. Food analysis still uses the separate Gemini `log-food` function.

1. Create a key at https://console.groq.com/keys. Enable Zero Data Retention in Groq's Data Controls before using personal health data.
2. Save `GROQ_API_KEY=your_key` in `.env.groq.local` at the repository root. This filename is ignored by Git. Never use an `EXPO_PUBLIC_` variable for provider secrets.
3. Sign in to the Supabase CLI if needed: `npx.cmd supabase login`.
4. From the repository root, run:

```powershell
npx.cmd supabase secrets set --env-file .env.groq.local
npx.cmd supabase functions deploy coach
```

Use the existing linked project (or pass `--project-ref YOUR_PROJECT_REF` to both commands). Deploy only after the secret is set. The function keeps its existing `{ messages }` request and `{ reply }` response contract, so installed apps can use the new provider without a rebuild.

There is no automatic paid fallback. Groq rate limits produce a retry-later message. Image analysis still needs an eligible Gemini project/key; this deployment does not repair Gemini billing or change that function.
