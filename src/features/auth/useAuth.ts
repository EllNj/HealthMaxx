import { useSyncExternalStore } from 'react';
import { supabase } from '@/src/lib/supabase';
import { queryClient } from '@/src/lib/queryClient';
import { useRestTimer } from '@/src/features/workouts/useRestTimer';
import { useLiveWorkout } from '@/src/features/workouts/useLiveWorkout';
import { AuthSessionStore } from './AuthSessionStore';

const auth = new AuthSessionStore(supabase.auth, () => {
  queryClient.clear();
  const timer = useRestTimer.getState();
  if (timer.rest) timer.clearRest(timer.rest.sessionId);
  useLiveWorkout.setState({ plan: null, status: 'waiting' });
});

export function useAuth() {
  return useSyncExternalStore(auth.subscribe, auth.getSnapshot, auth.getSnapshot);
}
