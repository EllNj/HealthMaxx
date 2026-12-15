import { generateContent, GeminiError } from '../_shared/gemini.ts';
export type Message = { role: 'user' | 'assistant'; content: string };

export { GeminiError as CoachError };
const CoachError = GeminiError;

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

export async function askGemini(apiKey: string, systemPrompt: string, messages: Message[]) {
  const result = await generateContent(apiKey, {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: messages.map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    })),
    generationConfig: { maxOutputTokens: 8192, thinkingConfig: { thinkingLevel: 'MEDIUM' } },
  });
  return result.truncated
    ? `${result.text}\n\n*This answer reached its length limit. Ask me to continue if needed.*`
    : result.text;
}
