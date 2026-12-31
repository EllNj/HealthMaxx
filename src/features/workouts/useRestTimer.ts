import * as Notifications from 'expo-notifications';
import { create } from 'zustand';

export type RestTimer = {
  sessionId: string;
  nextSetLabel: string;
  endsAt: number;
  updatedAt?: number;
  anchorExerciseId?: string;
};

type RestTimerState = {
  rest: RestTimer | null;
  updatedAt: number;
  notificationId: string | null;
  startRest: (sessionId: string, nextSetLabel: string, seconds: number, anchorExerciseId?: string) => void;
  adoptRest: (rest: RestTimer | null, notificationId: string | null, updatedAt: number) => void;
  adjustRest: (deltaSeconds: number) => void;
  clearRest: (sessionId: string) => void;
};

function cancelNotification(id: string | null) {
  if (id) Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

export const useRestTimer = create<RestTimerState>((set, get) => {
  const replaceRest = (rest: RestTimer) => {
    rest = { ...rest, updatedAt: Date.now() };
    cancelNotification(get().notificationId);
    set({ rest, updatedAt: rest.updatedAt!, notificationId: null });
    const seconds = Math.max(1, Math.ceil((rest.endsAt - Date.now()) / 1000));
    Notifications.scheduleNotificationAsync({
      content: {
        title: rest.nextSetLabel.startsWith('All planned sets complete') ? 'Rest complete' : 'Rest complete · Next set',
        body: rest.nextSetLabel,
        sound: true,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds },
    }).then((id) => {
      if (get().rest === rest) set({ notificationId: id });
      else cancelNotification(id);
    }).catch(() => {});
  };

  return {
    rest: null,
    updatedAt: 0,
    notificationId: null,
    startRest: (sessionId, nextSetLabel, seconds, anchorExerciseId) => {
      replaceRest({ sessionId, nextSetLabel, endsAt: Date.now() + seconds * 1000, anchorExerciseId });
    },
    adoptRest: (rest, notificationId, updatedAt) => set({ rest, updatedAt, notificationId }),
    adjustRest: (deltaSeconds) => {
      const rest = get().rest;
      if (rest) replaceRest({ ...rest, endsAt: Math.max(Date.now() + 1000, rest.endsAt + deltaSeconds * 1000) });
    },
    clearRest: (sessionId) => {
      if (get().rest && get().rest?.sessionId !== sessionId) return;
      cancelNotification(get().notificationId);
      set({ rest: null, updatedAt: Date.now(), notificationId: null });
    },
  };
});
