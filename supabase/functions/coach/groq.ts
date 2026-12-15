export type Message = { role: 'user' | 'assistant'; content: string };

export class CoachError extends Error {
  constructor(message: string, public status = 500) { super(message); }
}

export function parseMessages(body: unknown): Message[] {
  const messages = (body as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 100) {
    throw new CoachError('Send between 1 and 100 chat messages.', 400);
  }
  if (messages.some((m) => !m || !['user', 'assistant'].includes(m.role)
    || typeof m.content !== 'string' || !m.content.trim() || m.content.length > 12000)) {
    throw new CoachError('Each message needs a valid role and text of up to 12,000 characters.', 400);
  }
  if (messages[messages.length - 1].role !== 'user') {
    throw new CoachError('The last message must be your question.', 400);
  }
  // Bound repeated history to leave room for the data summary and model output.
  const recent: Message[] = [];
  let characters = 0;
  for (const message of messages.slice().reverse()) {
    if (recent.length >= 12 || characters + message.content.length > 16000) break;
    recent.unshift({ role: message.role, content: message.content.trim() });
    characters += message.content.length;
  }
  while (recent[0]?.role === 'assistant') recent.shift();
  return recent;
}

export async function askGroq(apiKey: string, systemPrompt: string, messages: Message[]) {
  let response: Response;
  try {
    response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'openai/gpt-oss-120b',
        messages: [{ role: 'system', content: systemPrompt }, ...messages],
        reasoning_effort: 'low',
        include_reasoning: false,
        max_completion_tokens: 2048,
      }),
      signal: AbortSignal.timeout(45000),
    });
  } catch {
    throw new CoachError('The coach could not connect. Please try again shortly.', 503);
  }
  if (!response.ok) {
    if (response.status === 429) throw new CoachError('The free coach allowance is temporarily exhausted. Please try again later.', 429);
    if ([401, 403].includes(response.status)) throw new CoachError('The coach API key needs attention in Supabase secrets.', 503);
    throw new CoachError('The coach provider is unavailable. Please try again shortly.', 502);
  }
  const data = await response.json().catch(() => null);
  const choice = data?.choices?.[0];
  const reply = choice?.message?.content;
  if (typeof reply !== 'string' || !reply.trim()) throw new CoachError('The coach returned no answer. Please try again.', 502);
  if (choice.finish_reason === 'length') {
    return `${reply.trim()}\n\n*This answer reached its length limit. Ask me to continue if needed.*`;
  }
  return reply.trim();
}
