import { NativeModules, Platform } from 'react-native';
import type { SuggestedSet } from './nextSet';

export type LiveWorkoutPlan = {
  sessionId: string;
  userId: string;
  workoutName: string;
  startedAt: number;
  sets: SuggestedSet[];
};
export type NativeWorkoutState = {
  sessionId?: string;
  userId?: string;
  endsAt?: number | null;
  updatedAt?: number;
  notificationId?: string;
  nextSetLabel?: string;
};
type NativeBridge = {
  sync: (snapshotJSON: string, authJSON: string) => Promise<string>;
  stop: (cancelNotification: boolean) => Promise<void>;
  readState: () => Promise<NativeWorkoutState>;
};
export const liveActivity: NativeBridge | null = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 17
  ? NativeModules.HealthMaxxLiveActivity ?? null : null;
