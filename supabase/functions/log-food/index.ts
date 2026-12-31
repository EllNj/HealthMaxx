import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { analyseFood } from '../_shared/foodAnalysis.ts';
import { GeminiError } from '../_shared/gemini.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Older installed builds use this synchronous route. Apply the same prompt and
// numeric validation as queued analysis while retaining their response shape.
serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) throw new GeminiError('Food analysis is not configured.', 503);
    const input = await req.json().catch(() => { throw new GeminiError('Invalid request.', 400); });
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new GeminiError('Invalid request.', 400);
    const result = await analyseFood(apiKey, input, true);
    return new Response(JSON.stringify(result), { headers: { ...CORS, 'Content-Type': 'application/json' } });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof GeminiError ? error.message : 'Food analysis is unavailable. Please try again.' }), {
      status: error instanceof GeminiError ? error.status : 500,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
});
