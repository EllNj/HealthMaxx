import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/src/features/auth/useAuth';
import { useActiveSession } from './useSessions';
import { useLiveWorkout } from './useLiveWorkout';
import { useRestTimer } from './useRestTimer';
import { liveActivity } from './liveActivity';

export function LiveWorkoutManager() {
  const { session, loading } = useAuth();
  const { data: active, isSuccess } = useActiveSession(session?.user.id);
  const { plan, enabled, hydrated, setStatus } = useLiveWorkout();
  const { rest, notificationId, updatedAt } = useRestTimer();
  const userId = session?.user.id;
  const qc = useQueryClient();
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    if (!liveActivity || !userId) return;
    let mounted = true;
    const reconcile = async () => {
      try {
        const state = await liveActivity!.readState();
        if (!mounted || state.userId !== userId) return;
        if (state.sessionId && state.nextSetLabel && state.updatedAt) {
          const current = useRestTimer.getState();
          if (current.updatedAt < state.updatedAt) {
            current.adoptRest(state.endsAt ? { sessionId: state.sessionId, endsAt: state.endsAt,
              nextSetLabel: state.nextSetLabel, updatedAt: state.updatedAt } : null,
            state.notificationId || null, state.updatedAt);
          }
        }
        // Native App Intents save outside React Query; refresh when the app resumes.
        for (const key of ['session_sets', 'session_blocks', 'workout_session', 'session_detail', 'session_history', 'logged_exercises',
          'exercise_progress', 'weekly_volume']) qc.invalidateQueries({ queryKey: [key] });
      } catch { /* The in-app workout remains usable if the extension is unavailable. */ }
    };
    reconcile();
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') reconcile(); });
    return () => { mounted = false; listener.remove(); };
  }, [userId, qc]);

  useEffect(() => {
    const native = liveActivity;
    if (!native) { setStatus('unavailable'); return; }
    if (loading || !hydrated) return;
    let obsolete = false;
    // Serialize bridge calls so an older snapshot cannot replace a newer one.
    queue.current = queue.current.catch(() => {}).then(async () => {
      if (obsolete) return;
      if (!session || !enabled || (isSuccess && !active)) {
        // Turning off the display must not cancel the workout's rest notification.
        await native.stop(!session || (isSuccess && !active));
        setStatus(enabled ? 'waiting' : 'disabled');
        return;
      }
      if (!active || !plan || plan.userId !== session.user.id || plan.sessionId !== active.id) return;
      const matchingRest = rest?.sessionId === plan.sessionId ? rest : null;
      const result = await native.sync(JSON.stringify({ ...plan,
        restEndsAt: matchingRest?.endsAt ?? null,
        restUpdatedAt: updatedAt,
        notificationId: matchingRest ? notificationId : null,
      }), JSON.stringify({ userId: session.user.id, accessToken: session.access_token,
        expiresAt: session.expires_at ?? 0,
        url: process.env.EXPO_PUBLIC_SUPABASE_URL,
        anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
      }));
      if (!obsolete) setStatus(result === 'active' || result === 'saving' ? 'active'
        : result === 'disabled' ? 'disabled' : 'unavailable');
    }).catch(() => { if (!obsolete) setStatus('error'); });
    return () => { obsolete = true; };
  }, [session, loading, active, isSuccess, enabled, hydrated, plan, rest, notificationId, updatedAt, setStatus]);
  return null;
}
