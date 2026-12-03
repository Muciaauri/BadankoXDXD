import { OPENING_MESSAGES, buildSystemPrompt, ensureFinalSentence } from './prompts.js';

const API_URL = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2023-06-01';

export async function getClaudeReply({ condition, exchangeNumber, history, userContent }) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    const error = new Error('Brak konfiguracji Claude API.');
    error.code = 'CLAUDE_NOT_CONFIGURED';
    throw error;
  }

  const model = process.env.CLAUDE_MODEL || 'claude-sonnet-4-6';
  const previousTurns = history
    .filter((message) => Number(message.exchangeNo) > 0)
    .map((message) => ({ role: message.role, content: message.content }));
  const messages = [...previousTurns, { role: 'user', content: userContent }];
  const system = `${buildSystemPrompt(condition, exchangeNumber)}\n\nPierwsza wiadomość tej rozmowy, którą uczestnik już zobaczył, brzmiała:\n${OPENING_MESSAGES[condition]}`;
  const startedAt = Date.now();
  let lastError;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45_000);
    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': API_VERSION,
        },
        body: JSON.stringify({
          model,
          max_tokens: 420,
          temperature: condition === 'emotional' ? 0.75 : 0.35,
          system,
          messages,
        }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        const error = new Error(`Claude API odpowiedziało statusem ${response.status}.`);
        error.code = `CLAUDE_HTTP_${response.status}`;
        error.retryable = response.status === 429 || response.status >= 500;
        throw error;
      }

      const text = data.content
        ?.filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('\n')
        .trim();
      if (!text) {
        const error = new Error('Claude nie zwrócił treści odpowiedzi.');
        error.code = 'CLAUDE_EMPTY_RESPONSE';
        throw error;
      }

      return {
        content: exchangeNumber === 6 ? ensureFinalSentence(text) : text,
        model: data.model || model,
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      lastError = error;
      if (attempt === 0 && (error.retryable || error.name === 'AbortError')) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        continue;
      }
      break;
    } finally {
      clearTimeout(timeout);
    }
  }

  if (lastError?.name === 'AbortError') lastError.code = 'CLAUDE_TIMEOUT';
  throw lastError;
}
