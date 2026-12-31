# HealthMaxx

A personal workout and nutrition app built to make everyday tracking easier: resume an unfinished workout, see the next set on your Lock Screen, and save a meal even when its AI analysis is temporarily unavailable.

Built with Expo / React Native, TypeScript and Supabase, with native Swift extensions for iOS. This is an actively developed portfolio project, not a claim of parity with established commercial fitness apps.

## Product walkthrough

1. **Start training:** choose one of four original example programs or create a routine. Preview equipment, weekly frequency, sets and rep ranges before installing editable routines.
2. **Keep moving:** reuse previous sets, swap/reorder exercises, pair supersets and use plate/warm-up tools. The next-set queue also drives rest notifications and Live Activity targets.
3. **Resume:** local workout drafts preserve explicit target edits and exercise changes across navigation/restarts. Rest timing includes overtime after the countdown ends.
4. **Review progress:** explore exercise history/charts, inspect training totals by primary muscle, and export the selected reporting period as CSV.
5. **Capture food:** enter a description/photo, use a Siri shortcut or share from Photos on supported iOS builds. Background analysis retries temporary failures; review nutrition before approving it into totals.

Starter programs are original examples. The repository does not distribute the commercial workout PDF discussed during development, paid coach programs or competitors' assets.

## Engineering highlights

| Problem | Implementation | Evidence |
| --- | --- | --- |
| AI unavailable after a meal is captured | Durable jobs, worker leases, bounded retry/backoff and manual review | [AI design and evaluation scope](docs/ai-engineering.md), queue integration scripts |
| Invalid model output | Shared runtime validation, explicit unknown nutrients, versioned prompt | `scripts/food-analysis.test.cjs` |
| Missing exercises in long histories | Stable pagination with regression fixtures beyond 1,000 sets | `scripts/workout-history.test.cjs` |
| Routine edits changing an active workout | Snapshot the starting prescription; atomic starter installation | `scripts/programs.integration.sql` |
| Screen/native targets disagree | Shared ordered next-set queue with superset round handling | `scripts/next-set.test.cjs` |
| Multiple auth listeners / stale account data | A shared auth store consumed with `useSyncExternalStore` | `scripts/auth-session.test.cjs` |
| Useful object orientation without extra layers | State-owning auth store and configured plate calculator; functional React screens | [Architecture decisions](docs/architecture.md) |

The AI checks are offline contract/failure tests, not a published nutrition-accuracy benchmark. No usage metrics, accuracy figures or device-test results are fabricated.

## Run locally

Use Node.js 20 or newer and install dependencies:

```powershell
npm ci
```

Create `.env.local` locally with your own Supabase project's public client configuration:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_public_client_key
```

```powershell
npm start
```

Basic screens can run through Expo. Live Activities, Siri and the photo share extension require a native iOS build and suitable device capabilities. Provider/service credentials belong in server-side Supabase secrets, never `EXPO_PUBLIC_*` variables or the repository. The native photo share shortcut accepting a typed file requires iOS 18; see [native setup](docs/siri-and-sharing.md).

Database files live in `supabase/migrations`. For a fresh development project, review and apply migrations in order and configure function secrets/scheduling from the feature docs. The existing hosted project's schema predates its migration history: **do not blindly run `db push` against it**. Reconcile history or apply only the reviewed new migration. Use a separate development project for experiments.

## Verification

```powershell
node --test scripts/*.test.cjs
npx tsc --noEmit
npm run lint
npx expo export --platform ios --output-dir .expo/ios-export
```

`scripts/programs.integration.sql` exercises installation, ownership, idempotency, snapshots and atomic reorder. Run it against a seeded development database inside `BEGIN` / `ROLLBACK`. Integration scripts need a test account/system exercises; they are not a production test-data installer.

## Build and install on iPhone

Use **Actions → Build iOS IPA → Run workflow** in GitHub. The workflow generates the native project, compiles an unsigned archive and uploads the IPA artifact. Download/extract the artifact and sign/install it through your chosen sideloading setup. An unsigned workflow success does not prove signing, App Store distribution or device behavior. Rebuild/reinstall to receive bundled screen changes.

GitHub controls hosted runner availability; queue startup is not guaranteed to be instant. See [Live Activities](docs/live-activities.md) and [Siri/photo sharing](docs/siri-and-sharing.md) for native setup and limitations.

## Scope and next work

The [five-app feature comparison](docs/workout-feature-comparison.md) records implemented features and outstanding work. Cross-device workout draft sync, configurable gym profiles, convenient set-type/RIR editing, body-part measurements, adaptive multiweek plans, Watch/Health integrations and an original/licensed demonstration library remain open. Pricing and feature packaging of comparable apps can change.
