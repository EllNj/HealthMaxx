import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { analyseFood } from '../_shared/foodAnalysis.ts';
import { foodRetry } from '../_shared/foodRetry.ts';
import { GeminiError } from '../_shared/gemini.ts';

const CORS = { 'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { ...CORS, 'Content-Type': 'application/json' },
});

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    let userId: string | null = null;
    const workerSecret = req.headers.get('x-food-worker-secret');
    if (workerSecret) {
      const { data, error } = await db.rpc('food_worker_authorized', { p_secret: workerSecret });
      if (error || data !== true) return json({ error: 'Unauthorized' }, 401);
    } else {
      const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
      const { data: { user }, error } = await db.auth.getUser(token);
      if (error || !user) return json({ error: 'Please sign in again.' }, 401);
      userId = user.id;
    }
    const body = await req.json().catch(() => ({}));
    const id = body?.jobId;
    if (id != null && (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id))) return json({ error: 'Invalid meal ID.' }, 400);
    const { data, error } = await db.rpc('claim_food_analysis_job', { p_user_id: userId, p_job_id: id ?? null });
    if (error) throw error;
    const job = data?.[0];
    if (!job) return json({ status: 'idle' });
    const process = async () => {
      let changes: Record<string, unknown>;
      try {
        const key = Deno.env.get('GEMINI_API_KEY');
        if (!key) throw new GeminiError('Food analysis is not configured. Please contact support.', 503);
        const result = await analyseFood(key, { description: job.description,
          imageBase64: job.image_base64 ?? undefined, useWebSearch: job.use_web_search });
        changes = { status: 'review', result, last_error: null };
      } catch (error) { changes = foodRetry(error, job.attempts); }
      const { error } = await db.from('food_analysis_jobs').update({ ...changes, lease_token: null, lease_expires_at: null })
        .eq('id', job.id).eq('status', 'processing').eq('lease_token', job.lease_token);
      if (error) console.error(JSON.stringify({ event: 'food_queue_update_failed', jobId: job.id }));
    };
    // The persisted lease allows a later tick to recover if this instance is terminated.
    EdgeRuntime.waitUntil(process());
    return json({ status: 'processing' }, 202);
  } catch {
    return json({ error: 'Could not start food analysis. Your saved meal will be retried.' }, 500);
  }
});
