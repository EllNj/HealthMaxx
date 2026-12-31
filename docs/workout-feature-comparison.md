# Workout feature comparison

Scope: the five apps selected for this project, not an independently verified market ranking. Official product pages were reviewed; packaging can change. This is a feature-family comparison, not a claim of complete parity or a plan to copy proprietary algorithms, content, branding or screens.

| App and official source | Advertised paid feature families | HealthMaxx implementation / remaining scope |
| --- | --- | --- |
| [Hevy Pro](https://help.hevyapp.com/hc/en-us/articles/35119778922263-Hevy-Pro-Subscription-How-to-get-Pro-and-What-Does-It-Include) | More routines/custom exercises/history; monthly muscle-set reports; warm-up tool; Trainer | No subscription caps on routines/custom exercises. Full paginated exercise history; new working-set report and warm-up tool. No Trainer equivalent, social leaderboard or body heatmap. |
| [Strong Pro](https://help.strongapp.io/article/132-strong-pro) | Unlimited routines, body-part measurements, all charts, plate/warm-up tools, themes/icons | Routines, exercise history/charts and new training calculators. Bodyweight exists; body-part measurements and selectable icons/themes beyond system light/dark remain open. |
| [Fitbod](https://fitbod.me/faqs/) | Personalized plans based on goals/experience/equipment; progressive overload and muscle-recovery algorithm | Four original editable example programs, manual substitutions and transparent rep-range progression suggestions. Adaptive plan generation, recovery modelling and equivalent instruction library remain open. |
| [Boostcamp Pro](https://www.boostcamp.app/pro) | Personalized plans, automatic progression, strength analytics, muscle tracking, exclusive coach programs | Editable starters, opt-in progression targets, existing exercise PR/chart views and new primary-muscle working-set totals. No Strength Score equivalent, adaptive missed-rep programming or licensed coach library. |
| [Alpha Progression Pro](https://alphaprogression.com/en/glossary/alpha-progression-pro) | Plan generation, per-set progression, gym profiles, advanced charts, optional RIR/periodization/deload, calculators | Rep-range editing, simple same-load progression, plate/warm-up tools and report/export. Gym profiles, per-set RIR adaptation, periodized blocks and deload scheduling remain open. |

Some useful patterns are free in comparable apps: Boostcamp lists supersets/RPE/basic reports as free; Alpha lists measurements, sharing and CSV export as free. They are still useful product references, but should not all be described as paid exclusives.

## Added in this implementation

- Four original programs: two-day foundation, three-day full-body, three-day dumbbell essentials and four-day upper/lower. Three suit beginners; the four-day example is labelled intermediate. No text, tables or full programming from the supplied commercial PDF are distributed.
- Preview/filter before installation; atomic and idempotent installation preserves existing edits. Missing exercise names block incomplete installs.
- Routine rep ranges and editable progression suggestions. Progression requires a complete previous set prescription with a consistent working weight; it is a simple rule, not an adaptive coaching algorithm.
- A new workout freezes its starting routine prescription. Historical sets remain intact if a routine is later edited.
- Device-local, account/session-scoped drafts retain added/removed exercises, order, pairs, extra rows and explicit target edits across navigation/restarts. These drafts are not cross-device sync.
- Exercise swapping and reordering; pair two exercises into a superset. The shared next-set queue alternates paired rounds and rests after the pair, including notification/Live Activity suggestions.
- Reusable plate loading and warm-up calculations, with editable bar/plate inputs. Plate quantities are assumed unlimited; custom nonstandard combinations may leave a remainder. Tools do not yet save gym profiles.
- Seven-day, 28-day and all-history reports plus CSV export. Reports count completed workouts with sets and direct working sets by assigned primary muscle. No fractional secondary-muscle credit or recovery claim. On iOS, CSV uses the share sheet; Android currently shares CSV text.

## Remaining product backlog

1. Persist session plan edits on the server for cross-device continuation and audit history.
2. Typed warm-up/drop sets, convenient RPE/RIR entry and user-configured load increments, shared with native set confirmation.
3. Body-part measurements and saved gym profiles with actual available loads/plate counts.
4. Multiweek blocks, calendar scheduling, deloads and explainable goal/equipment-based plan generation.
5. Routine sharing/import previews, richer strength analytics and configurable reports.
6. Watch/Health integrations and original or licensed exercise demonstrations.

Each needs its own acceptance checks and device validation. This pass does not complete every paid feature in all five apps.
