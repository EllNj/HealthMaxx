import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/src/lib/supabase';
import type { ParsedMeal } from '@/src/lib/gemini';

export type FoodAnalysisJob = {
  id: string; user_id: string; logged_for_date: string; input_type: 'text' | 'photo';
  description: string; status: 'pending' | 'processing' | 'review' | 'paused' | 'approved';
  attempts: number; next_attempt_at: string; result: ParsedMeal | null; last_error: string | null; created_at: string;
  image_base64?: string | null;
};
// Do not download large base64 photos while polling review status.
const FIELDS = 'id,user_id,logged_for_date,input_type,description,status,attempts,next_attempt_at,result,last_error,created_at';

function kick(jobId: string) {
  // Failure does not discard the persisted meal. The server scheduler will pick it up.
  supabase.functions.invoke('process-food-queue', { body: { jobId } }).catch(() => {});
}

export function useFoodAnalysisJobs(userId: string | undefined, date?: string) {
  return useQuery({
    queryKey: ['food_analysis', userId, date], enabled: !!userId,
    queryFn: async () => {
      let query = supabase.from('food_analysis_jobs').select(FIELDS).eq('user_id', userId!).neq('status', 'approved')
        .order('created_at', { ascending: true });
      if (date) query = query.eq('logged_for_date', date);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as FoodAnalysisJob[];
    },
    refetchInterval: (query) => query.state.data?.some((job) => job.status === 'processing') ? 8000 : 30000,
  });
}

export function useFoodAnalysisJob(userId: string | undefined, id: string | undefined) {
  return useQuery({
    queryKey: ['food_analysis_job', userId, id], enabled: !!userId && !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('food_analysis_jobs').select(`${FIELDS},image_base64`).eq('id', id!).eq('user_id', userId!).single();
      if (error) throw error;
      return data as FoodAnalysisJob;
    },
  });
}

export function useQueueFoodAnalysis() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (input: { userId: string; description: string; imageBase64?: string;
    useWebSearch: boolean; requestId: string; loggedForDate: string }) => {
    const { data, error } = await supabase.from('food_analysis_jobs').insert({ id: input.requestId,
      user_id: input.userId, logged_for_date: input.loggedForDate,
      input_type: input.imageBase64 ? 'photo' : 'text', description: input.description,
      image_base64: input.imageBase64 ?? null, use_web_search: input.useWebSearch,
    }).select(FIELDS).single();
    if (error) {
      // An uncertain response can be retried with the same ID without creating two meals.
      if (error.code !== '23505') throw error;
      const existing = await supabase.from('food_analysis_jobs').select(FIELDS)
        .eq('id', input.requestId).eq('user_id', input.userId).single();
      if (existing.error) throw existing.error;
      return existing.data as FoodAnalysisJob;
    }
    return data as FoodAnalysisJob;
  }, onSuccess: (job) => { qc.invalidateQueries({ queryKey: ['food_analysis', job.user_id] }); kick(job.id); } });
}

export function useApproveFoodAnalysis() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (input: { id: string; userId: string; description: string; parsed: ParsedMeal }) => {
    const { error } = await supabase.rpc('approve_food_analysis', { p_id: input.id,
      p_description: input.description, p_total: input.parsed.total });
    if (error) throw error;
  }, onSuccess: (_data, input) => {
    for (const key of ['food_analysis', 'food_analysis_job', 'food_entries', 'food_entries_recent', 'weekly_nutrition'])
      qc.invalidateQueries({ queryKey: [key, input.userId] });
  } });
}

export function useRetryFoodAnalysis() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (input: { id: string; userId: string }) => {
    const { error } = await supabase.rpc('retry_food_analysis', { p_id: input.id });
    if (error) throw error;
  }, onSuccess: (_data, input) => { qc.invalidateQueries({ queryKey: ['food_analysis', input.userId] }); kick(input.id); } });
}

export function useDiscardFoodAnalysis() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (input: { id: string; userId: string }) => {
    const { error } = await supabase.from('food_analysis_jobs').delete().eq('id', input.id).eq('user_id', input.userId);
    if (error) throw error;
  }, onSuccess: (_data, input) => { qc.invalidateQueries({ queryKey: ['food_analysis', input.userId] }); } });
}
