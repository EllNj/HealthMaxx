import { formatWeight } from '@/src/utils/units';
import type { SessionExerciseBlock } from './useSessions';
import type { WorkoutSet } from './types.session';

export type SetTarget = { reps: number | null; weight_kg: number | null };
export type SetTargetMap = Map<string, Map<number, SetTarget>>;

/** Follow the visible exercise order, skip completed sets, and include added rows. */
export function nextSetLabel(
  blocks: SessionExerciseBlock[],
  sets: WorkoutSet[],
  completed: WorkoutSet,
  targets: SetTargetMap,
): string {
  const index = Math.max(0, blocks.findIndex((block) => block.exercise.id === completed.exercise_id));
  const ordered = [...blocks.slice(index), ...blocks.slice(0, index)];
  for (const block of ordered) {
    const exerciseId = block.exercise.id;
    const logged = new Set(sets.filter((set) => set.exercise_id === exerciseId).map((set) => set.set_number));
    if (exerciseId === completed.exercise_id) logged.add(completed.set_number);
    const drafts = targets.get(exerciseId);
    const numbers = new Set([
      ...Array.from({ length: block.target_sets }, (_, i) => i + 1),
      ...(drafts?.keys() ?? []),
      ...logged,
    ]);
    const next = [...numbers].sort((a, b) => a - b).find((number) => !logged.has(number));
    if (next == null) continue;
    const target = drafts?.get(next);
    const reps = target?.reps != null ? `${target.reps} reps` : 'Reps not set';
    const weight = target?.weight_kg != null
      ? target.weight_kg === 0 ? 'bodyweight' : formatWeight(target.weight_kg, block.exercise.display_unit)
      : 'weight not set';
    return `${block.exercise.name} · Set ${next} of ${Math.max(...numbers)} · ${reps} × ${weight}`;
  }
  return 'All planned sets complete. Finish your workout when ready.';
}
