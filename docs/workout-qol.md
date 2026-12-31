# Workout quality-of-life review

Reviewed the official Hevy, Strong, and Fitbod documentation while improving the workout flow.
These are familiar interaction patterns; keep HealthMaxx's own layout and wording.

| Pattern | Reference | HealthMaxx status |
| --- | --- | --- |
| Previous performance beside each set, tap to reuse | [Hevy previous values](https://www.hevyapp.com/features/track-exercises/) | Added explicit per-set previous values and a Use action; existing automatic prefill stays available. |
| Keep screen awake while training | [Hevy workout settings](https://www.hevyapp.com/features/workout-settings/) | Added an optional remembered setting, active only while viewing an unfinished workout. |
| Plate loading help | [Strong plate calculator](https://help.strongapp.io/article/169-plate-calculator) | Existing hints now restricted to barbell exercises. Custom bars and plate inventories are future work. |
| Exercise and pinned notes | [Strong notes](https://help.strongapp.io/article/134-adding-notes) | Existing routine exercise notes are now visible during training. Session notes and pinned exercise cues with cloud persistence are future work. |
| Replace and reorder exercises during training | [Fitbod editing workouts](https://help.fitbod.me/hc/en-us/articles/360006335593-Editing-Workouts-in-Fitbod) | Candidate: persist session exercise order and replacements independently of routine order. Preserve all previously logged sets. |
| Supersets and warm-up set types | [Hevy exercise options](https://www.hevyapp.com/features/exercise-programming-options/) | Candidate: explicit set types and groups, with progress statistics that distinguish warm-ups. |

Update: local workout drafts, swapping/reordering and paired supersets are now implemented.
The [expanded five-app comparison](workout-feature-comparison.md) is the current status record;
it supersedes the candidate statuses above. Server synchronization of draft edits, typed warm-up/
drop sets and saved gym profiles remain future work.

Also fixed: weight-change badges now convert to the exercise's display unit before showing a
change in pounds; decimal-comma input is handled consistently in plate hints.
