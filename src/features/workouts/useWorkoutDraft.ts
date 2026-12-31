import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Exercise } from './types';
import type { SetTarget } from './nextSet';

type Draft = {
  added: Exercise[];
  removed: string[];
  extraRows: Record<string, number>;
  targets: Record<string, Record<number, SetTarget>>;
  order?: string[];
  groups?: Record<string, string>;
  overrides?: Record<
    string,
    {
      target_sets: number;
      rest_seconds: number;
      reps_min?: number | null;
      reps_max?: number | null;
    }
  >;
};
export const EMPTY_WORKOUT_DRAFT: Draft = { added: [], removed: [], extraRows: {}, targets: {} };
export const useWorkoutDraft = create<{
  drafts: Record<string, Draft>;
  hydrated: boolean;
  patch: (key: string, patch: Partial<Draft>) => void;
  setTarget: (key: string, exerciseId: string, set: number, target: SetTarget) => void;
  clear: (key: string) => void;
}>()(
  persist(
    (set, get) => ({
      drafts: {},
      hydrated: false,
      patch: (key, patch) =>
        set((state) => ({
          drafts: {
            ...state.drafts,
            [key]: { ...(state.drafts[key] ?? EMPTY_WORKOUT_DRAFT), ...patch },
          },
        })),
      setTarget: (key, exerciseId, number, target) => {
        const draft = get().drafts[key] ?? EMPTY_WORKOUT_DRAFT;
        const old = draft.targets[exerciseId]?.[number];
        if (old?.reps === target.reps && old?.weight_kg === target.weight_kg) return;
        get().patch(key, {
          targets: {
            ...draft.targets,
            [exerciseId]: { ...draft.targets[exerciseId], [number]: target },
          },
        });
      },
      clear: (key) =>
        set((state) => ({
          drafts: Object.fromEntries(Object.entries(state.drafts).filter(([id]) => id !== key)),
        })),
    }),
    {
      name: 'healthmaxx.workout-drafts',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ drafts: state.drafts }),
      onRehydrateStorage: () => () => useWorkoutDraft.setState({ hydrated: true }),
    },
  ),
);
