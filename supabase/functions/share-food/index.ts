import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Gateway JWT verification stays enabled. Native clients additionally present an enqueue-only credential.
serve(async (req) => {
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const text = await req.text();
    if (text.length > 8_010_000) return json({ error: 'Photo too large.' }, 413);
    const body = JSON.parse(text);
    if (typeof body.deviceToken !== 'string' || !/^[a-f0-9]{64}$/i.test(body.deviceToken)
      || typeof body.id !== 'string' || typeof body.date !== 'string'
      || typeof body.description !== 'string' || body.description.length > 4000
      || (body.imageBase64 != null && typeof body.imageBase64 !== 'string')) return json({ error: 'Invalid food capture.' }, 400);
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data, error } = await db.rpc('enqueue_food_capture', { p_token: body.deviceToken, p_id: body.id,
      p_date: body.date, p_description: body.description, p_image: body.imageBase64 ?? null });
    if (error) return json({ error: error.code === '28000' ? 'Open HealthMaxx to reconnect.' :
      error.code === '54000' ? 'Food import limit reached. Try again tomorrow.' : 'Could not save this capture.' },
    error.code === '28000' ? 401 : error.code === '54000' ? 429 : 400);
    // Cron picks up this saved job even after the share extension closes.
    return json({ id: data, status: 'pending' }, 202);
  } catch { return json({ error: 'Could not save this capture. Try again.' }, 400); }
});
