import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LiveWorkoutPlan } from './liveActivity';

export const useLiveWorkout = create<{
  plan: LiveWorkoutPlan | null;
  enabled: boolean;
  keepAwake: boolean;
  setKeepAwake: (enabled: boolean) => void;
  hydrated: boolean;
  setHydrated: () => void;
  status: 'waiting' | 'active' | 'disabled' | 'unavailable' | 'error';
  setPlan: (plan: LiveWorkoutPlan) => void;
  setEnabled: (enabled: boolean) => void;
  setStatus: (status: 'waiting' | 'active' | 'disabled' | 'unavailable' | 'error') => void;
}>()(persist((set) => ({
  plan: null, enabled: true, keepAwake: false, status: 'waiting', hydrated: false,
  setKeepAwake: (keepAwake) => set({ keepAwake }),
  setHydrated: () => set({ hydrated: true }),
  setPlan: (plan) => set({ plan }),
  setEnabled: (enabled) => set({ enabled }),
  setStatus: (status) => set({ status }),
}), {
  name: 'healthmaxx.live-activity-preferences',
  storage: createJSONStorage(() => AsyncStorage),
  partialize: (state) => ({ enabled: state.enabled, keepAwake: state.keepAwake }),
  onRehydrateStorage: (state) => () => state.setHydrated(),
}));
