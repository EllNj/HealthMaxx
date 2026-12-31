import { formatWeight } from '@/src/utils/units';
import type { SessionExerciseBlock, WorkoutSet } from './types.session';

export type SetTarget = { reps: number | null; weight_kg: number | null };
export type SetTargetMap = Map<string, Map<number, SetTarget>>;
export type SuggestedSet = {
  key: string;
  exerciseId: string;
  exerciseName: string;
  setNumber: number;
  reps: number | null;
  weightKg: number | null;
  setLabel: string;
  targetLabel: string;
  restSeconds: number;
  supersetGroup?: string;
};

/** Follow the visible exercise order, skip completed sets, and include added rows. */
export function nextSetLabel(
  blocks: SessionExerciseBlock[],
  sets: WorkoutSet[],
  completed: WorkoutSet,
  targets: SetTargetMap,
): string {
  const next = suggestedSets(blocks, [...sets, completed], targets, completed.exercise_id)[0];
  return next
    ? `${next.exerciseName} · ${next.setLabel} · ${next.targetLabel}`
    : 'All planned sets complete. Finish your workout when ready.';
}

/** The same ordered targets drive notifications, Live Activities, and set confirmation. */
export function suggestedSets(
  blocks: SessionExerciseBlock[],
  sets: WorkoutSet[],
  targets: SetTargetMap,
  anchorExerciseId?: string,
): SuggestedSet[] {
  const anchor = blocks.find((block) => block.exercise.id === anchorExerciseId);
  const index = Math.max(
    0,
    blocks.findIndex((block) =>
      anchor?.superset_group
        ? block.superset_group === anchor.superset_group
        : block.exercise.id === anchorExerciseId,
    ),
  );
  const ordered = [...blocks.slice(index), ...blocks.slice(0, index)];
  const result: SuggestedSet[] = [];
  for (const block of ordered) {
    const exerciseId = block.exercise.id;
    const logged = new Set(
      sets.filter((set) => set.exercise_id === exerciseId).map((set) => set.set_number),
    );
    const drafts = targets.get(exerciseId);
    const numbers = new Set([
      ...Array.from({ length: block.target_sets }, (_, i) => i + 1),
      ...(drafts?.keys() ?? []),
      ...logged,
    ]);
    for (const next of [...numbers].sort((a, b) => a - b).filter((number) => !logged.has(number))) {
      const target = drafts?.get(next);
      const reps = target?.reps != null ? `${target.reps} reps` : 'Reps not set';
      const weight =
        target?.weight_kg != null
          ? target.weight_kg === 0
            ? 'bodyweight'
            : formatWeight(target.weight_kg, block.exercise.display_unit)
          : 'weight not set';
      result.push({
        key: `${exerciseId}:${next}`,
        exerciseId,
        exerciseName: block.exercise.name,
        setNumber: next,
        reps: target?.reps ?? null,
        weightKg: target?.weight_kg ?? null,
        setLabel: `Set ${next} of ${Math.max(...numbers)}`,
        targetLabel: `${reps} × ${weight}`,
        restSeconds: block.rest_seconds ?? 90,
        supersetGroup: block.superset_group,
      });
    }
  }
  const grouped: SuggestedSet[] = [];
  const seen = new Set<string>();
  for (const block of ordered) {
    const group = block.superset_group;
    if (!group) {
      grouped.push(...result.filter((set) => set.exerciseId === block.exercise.id));
      continue;
    }
    if (seen.has(group)) continue;
    seen.add(group);
    const members = blocks
      .filter((block) => block.superset_group === group)
      .map((block) => block.exercise.id);
    grouped.push(
      ...result
        .filter((set) => set.supersetGroup === group)
        .sort(
          (a, b) =>
            a.setNumber - b.setNumber ||
            members.indexOf(a.exerciseId) - members.indexOf(b.exerciseId),
        ),
    );
  }
  return grouped.map((set, index) => ({
    ...set,
    restSeconds:
      set.supersetGroup &&
      set.supersetGroup === grouped[index + 1]?.supersetGroup &&
      set.setNumber === grouped[index + 1]?.setNumber
        ? 0
        : set.restSeconds,
  }));
}
