import { GeminiError } from './gemini.ts';

export function foodRetry(error: unknown, attempts: number, now = Date.now(), jitter = Math.random()) {
  const transient = error instanceof GeminiError && error.retryable;
  const paused = !transient || attempts >= 12;
  const delay = Math.max(error instanceof GeminiError ? error.retryAfterSeconds : 0,
    Math.min(1800, 30 * 2 ** Math.max(0, attempts - 1)) * (1 + Math.max(0, Math.min(1, jitter)) * 0.2));
  return { status: paused ? 'paused' : 'pending',
    next_attempt_at: new Date(now + delay * 1000).toISOString(),
    last_error: error instanceof GeminiError ? error.message : 'Analysis could not complete. Please retry.',
  };
}
