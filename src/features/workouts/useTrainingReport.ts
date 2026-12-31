import { useQuery } from '@tanstack/react-query';
import { fetchAllPages } from '@/src/lib/fetchAllPages';
import { supabase } from '@/src/lib/supabase';
import type { ReportRow } from './trainingReport';

export function useTrainingReport(userId: string | undefined, days: number | null) {
  return useQuery({
    queryKey: ['training_report', userId, days],
    enabled: !!userId,
    queryFn: async ({ signal }) => {
      const since = new Date();
      if (days) since.setDate(since.getDate() - days);
      return fetchAllPages<ReportRow>(async (from, to) => {
        let query = supabase
          .from('workout_sets')
          .select(
            'id,session_id,set_number,reps,weight_kg,rpe,is_warmup,exercise:exercises!inner(name,muscle_group),session:workout_sessions!inner(name,started_at,ended_at,notes)',
          )
          .eq('session.user_id', userId!)
          .not('session.ended_at', 'is', null);
        if (days) query = query.gte('session.started_at', since.toISOString());
        const { data, error } = await query.order('id').range(from, to).abortSignal(signal);
        return { data: data as unknown as ReportRow[] | null, error };
      });
    },
    staleTime: 0,
  });
}
