import type { Session, SupabaseClient } from '@supabase/supabase-js';

/** One app-wide auth lifecycle; React consumers subscribe to the same snapshot. */
export class AuthSessionStore {
  private snapshot: { session: Session | null; loading: boolean } = { session: null, loading: true };
  private listeners = new Set<() => void>();
  private receivedEvent = false;

  constructor(auth: SupabaseClient['auth'], onAccountChange: () => void) {
    const receive = (session: Session | null) => {
      if (!this.snapshot.loading && this.snapshot.session?.user.id !== session?.user.id) onAccountChange();
      this.snapshot = { session, loading: false };
      this.listeners.forEach((listener) => listener());
    };
    auth.onAuthStateChange((_event, session) => { this.receivedEvent = true; receive(session); });
    auth.getSession().then(({ data, error }) => {
      if (!this.receivedEvent) receive(error ? null : data.session);
    }).catch(() => { if (!this.receivedEvent) receive(null); });
  }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
}
