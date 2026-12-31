# Architecture decisions

HealthMaxx separates screens, account-scoped data hooks, shared workout rules and native integrations. Reuse is driven by actual callers rather than inheritance across unrelated features.

```mermaid
flowchart LR
  Screens[Expo Router screens] --> Hooks[React Query hooks]
  Screens --> Drafts[Account/session local drafts]
  Hooks --> DB[Supabase with row ownership policies]
  Screens --> Rules[Training calculators and shared next-set queue]
  Rules --> Native[Notifications and iOS Live Activities]
  Capture[Food screen / Siri / Photos share] --> Jobs[Durable analysis jobs]
  Jobs --> Worker[Leased background worker]
  Worker --> AI[Versioned prompt and validated model response]
  AI --> Review[Human review]
  Review --> Approval[Transactional approval]
  Approval --> DB
```

## Useful object orientation

`AuthSessionStore` owns one SDK auth listener and exposes a shared snapshot through React's `useSyncExternalStore`. It ignores stale startup responses after a newer auth event and clears account-derived UI state on account changes. `PlateCalculator` encapsulates reusable bar/plate configuration. These classes represent real ownership or configuration.

Screens remain React functions, network state uses React Query and local persisted state uses Zustand. A base screen, abstract repository per table or generic service factory would add layers without improving these flows. Database constraints, row policies and transaction boundaries remain authoritative rather than being duplicated in a client object hierarchy.

## Workout consistency

The same ordered target queue drives next-set notifications and Live Activities. Supersets interleave rounds there, rather than each integration independently selecting its next exercise. Server-confirmed sets and editable local targets are distinct. Starting a new session snapshots its routine prescription; existing completed workouts without a snapshot derive exercise history from their actual logged sets. Historical prescriptions cannot be reconstructed reliably from today's routine.

Starter installation and routine reordering are database functions with ownership validation and atomic updates. Library/history/report queries use stable pagination where needed to avoid silently truncating long histories.

## Known limits

- Local workout drafts survive navigation/restart on the same device; they do not synchronize across devices or provide a general offline write queue.
- The initial prescription snapshot does not record every subsequent local swap/pair/order edit. Logged sets remain the historical record.
- Reports join current exercise metadata, so renaming/reclassifying an exercise changes its report label.
- Legacy session/weekly summary hooks still have separate aggregation code; consolidating their queries is a follow-up, with pagination verification.
- Windows validates TypeScript, bundling and generated target configuration. Swift compilation requires the macOS build workflow; native behavior/signing requires a device.
- Hosted runner queue time is controlled by GitHub. The workflow does not buy a larger runner to promise immediate startup.
