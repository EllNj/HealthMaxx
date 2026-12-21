import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/src/features/auth/useAuth';
import { supabase } from '@/src/lib/supabase';
import { captureNeedsRegistration, foodCapture, useFoodCaptureStatus } from './foodCapture';

export function FoodCaptureManager() {
  const { session, loading } = useAuth();
  const userId = session?.user.id;
  const qc = useQueryClient();
  const queue = useRef(Promise.resolve());
  const previous = useRef<{ userId: string; deviceId: string; accessToken: string } | null>(null);
  const update = useFoodCaptureStatus((state) => state.set);

  useEffect(() => {
    const native = foodCapture;
    if (!native || loading) return;
    let obsolete = false;
    let enqueued = false;
    const sync = () => {
      if (enqueued || obsolete) return;
      enqueued = true;
      queue.current = queue.current.catch(() => {}).then(async () => {
        if (obsolete) return;
        const old = previous.current;
        if (old && old.userId !== userId) {
          await native.clear();
          previous.current = null;
          // Best effort remote revocation using the prior user's token, never a new account's session.
          try { await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/rest/v1/rpc/revoke_food_capture_device`, {
            method: 'POST', headers: { 'Content-Type': 'application/json',
              apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${old.accessToken}` },
            body: JSON.stringify({ p_device_id: old.deviceId }), signal: AbortSignal.timeout(10000),
          }); } catch { /* Clearing local access below still prevents future shares from this app. */ }
        }
        if (!userId) {
          await native.clear();
          if (!obsolete) update({ ready: false, userId: null, pending: 0, message: '' });
          return;
        }
        if (useFoodCaptureStatus.getState().userId !== userId) update({ userId, ready: false, pending: 0, message: '' });
        const state = await native.status();
        previous.current = { userId, deviceId: state.deviceId, accessToken: session!.access_token };
        if (captureNeedsRegistration(state, userId)) {
          const { data, error } = await supabase.rpc('register_food_capture_device', { p_device_id: state.deviceId });
          if (error) throw error;
          if (obsolete) return;
          await native.configure(JSON.stringify({ ...data, deviceId: state.deviceId, userId,
            url: process.env.EXPO_PUBLIC_SUPABASE_URL, anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY }));
        }
        if (obsolete) return;
        const result = await native.flush(userId);
        if (obsolete) return;
        update({ ready: true, userId, pending: result.pending, message: result.message ?? '' });
        qc.invalidateQueries({ queryKey: ['food_analysis', userId] });
      }).catch((error) => {
        if (!obsolete) update({ ready: false, userId: userId ?? null,
          message: error instanceof Error ? error.message : 'Could not connect food sharing.' });
      }).finally(() => { enqueued = false; });
    };
    sync();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') sync(); });
    const interval = setInterval(() => { if (AppState.currentState === 'active') sync(); }, 30000);
    return () => { obsolete = true; subscription.remove(); clearInterval(interval); };
  }, [userId, session, loading, qc, update]);
  return null;
}
