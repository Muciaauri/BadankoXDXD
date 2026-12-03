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

  const model = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
  const previousTurns = history
    .filter((message) => Number(message.exchangeNo) > 0)
    .map((message) => ({ role: message.role, content: message.content }));
  const messages = [...previousTurns, { role: 'user', content: userContent }];
  const system = `${buildSystemPrompt(condition, exchangeNumber)}\n\nPierwsza wiadomość tej rozmowy, którą uczestnik już zobaczył, brzmiała:\n${OPENING_MESSAGES[condition]}`;
  const startedAt = Date.now();
  let lastError;

  for (let attempt = 0; attempt < 3; attempt += 1) {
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
          max_tokens: 1024,
          ...(model === 'claude-haiku-5-5' ? { thinking: { type: 'disabled' }, output_config: { effort: 'low' } } : {}),
          system,
          messages,
        }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        // Classify provider errors without recording participant content or secrets.
        const detail = String(data.error?.message || '');
        const reason = /credit balance|insufficient (?:credits|funds)|purchase credits|billing|payment required/i.test(detail) ? 'BILLING_OR_CREDITS'
          : /spend limit|usage limits|spending limit/i.test(detail) ? 'SPEND_LIMIT'
          : /thinking|output_config|effort/i.test(detail) ? 'THINKING_OR_EFFORT'
          : /max_tokens|context window|prompt is too long/i.test(detail) ? 'TOKEN_LIMIT'
          : /model.*(?:not found|not supported|invalid|unavailable)|invalid model/i.test(detail) ? 'MODEL_CONFIGURATION'
          : /temperature|top_p|top_k/i.test(detail) ? 'SAMPLING_PARAMETER'
          : /messages|system prompt|content block/i.test(detail) ? 'MESSAGE_FORMAT'
          : 'OTHER_OR_UNKNOWN';
        console.warn('[Claude]', JSON.stringify({ model, httpStatus: response.status, type: data.error?.type, reason, requestId: data.request_id || response.headers.get('request-id'), attempt: attempt + 1 }));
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
      if (attempt < 2 && (error.retryable || error.name === 'AbortError' || error instanceof TypeError)) {
        await new Promise((resolve) => setTimeout(resolve, 1500 * 2 ** attempt));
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
