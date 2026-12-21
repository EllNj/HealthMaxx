# Food analysis queue

Text, photo, and Gemini barcode fallback now save a durable draft before requesting analysis.
Successful Open Food Facts barcode lookups keep the existing immediate confirmation flow.

The Food screen shows pending, processing, paused, and ready-for-review meals, including drafts
from earlier dates. A ready meal opens the existing editable confirmation screen. Photos remain
available for review. Approval creates a confirmed food entry on the original capture date.
Unapproved drafts never contribute to daily/weekly totals or the Coach's food context.

## Retries and integrity

- Supabase Cron checks every minute and invokes `process-food-queue`, even with the app closed.
  The app also requests a worker run immediately after saving a meal.
- A row lease and `FOR UPDATE SKIP LOCKED` prevent simultaneous workers claiming the same meal.
  A terminated worker's lease can be reclaimed after three minutes.
- Temporary model/network failures back off from 30 seconds to 30 minutes, with jitter. Quota
  failures wait at least an hour. Billing, authentication, and invalid-input errors pause immediately.
- After 12 job attempts, automatic retries pause. The user can retry or discard; the meal stays saved.
  Each job attempt can include the provider's existing one short HTTP retry.
- UUIDs prevent duplicate draft insertion after an uncertain response. Approval locks the job and
  inserts the confirmed entry in one transaction. Repeated approval does not insert another entry.
- Workers update only their current lease token. Discarding a meal cannot be undone by a late response.
- Model numbers are checked for finite, nonnegative values before entering review. The approval RPC
  validates human-edited totals independently. A confidence score is an estimate, not verification.

## Access and retention

Drafts have owner-only row-level security. Clients cannot write worker status/results or claim jobs.
The worker validates the user JWT for app requests or a Vault-held scheduler secret for scheduled
requests. Supabase's gateway JWT verification stays **enabled**. Scheduler calls also carry an
existing server JWT stored in Vault. Keys are never included in client code or repository files.

Photos are stored in the owner-protected draft while pending or awaiting review, omitted from inbox
polling, and fetched only on review. Approval clears the photo; discarding deletes the draft. There
is no automatic deletion of paused drafts. The worker sends submitted food input to Gemini as before.
Optional web lookup gets up to 25 seconds; queued analysis gets up to 85 seconds, leaving time
within the worker's runtime limit. The user does not need to keep the capture screen open.

## Deployment

Apply migrations 0007–0009 to the target project, then deploy `process-food-queue` with JWT verification
enabled. Configure that project's scheduler URL and server JWT through the service-role-only
`set_food_worker_gateway_token(p_token, p_project_url)` RPC over HTTPS; keep values out of logs/files.
The URL must be that target's standard `https://<project-ref>.supabase.co` URL. Rotate the Vault token
when rotating server credentials. A missing scheduler token leaves drafts pending without sending calls.

The current project's older schema was created without CLI migration history. Only the new queue
migrations were applied directly; do not run a blanket `db push` against it without reconciling history.
The existing GEMINI_API_KEY and explicit model selection are reused; no paid fallback is added.

## Verification

```powershell
node --test scripts/food-analysis.test.cjs scripts/gemini-provider.test.cjs
npx.cmd tsc --noEmit
npx.cmd eslint . --no-cache
npx.cmd expo export --platform ios
```

`scripts/food-queue.integration.sql` runs inside an explicit transaction followed by ROLLBACK on
a database with the queue schema and an existing account. It checks RLS, worker-only privileges,
leases, expired-worker recovery, invalid totals, idempotent approval, original-date preservation,
photo clearing, retry cap, and cancellation without retaining fixture meals.

Device checks: save a meal and leave capture; close the app; revisit Food after analysis; inspect
photo/notes/portions and edit totals; approve once; verify the original date's totals. Try offline,
quota/busy errors, repeated taps, an interrupted response, retrying a paused job, and discarding
while processing. Native rebuilding is still needed to install these UI changes on an iPhone.

## Siri and sharing

App Intents and a Photos share extension can feed this same draft queue in a later native change.
They are not implemented by this change. Keep the same review requirement for voice/photo imports.
