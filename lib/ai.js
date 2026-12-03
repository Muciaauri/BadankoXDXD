import { OPENING_MESSAGES, buildSystemPrompt, ensureFinalSentence } from './prompts.js';

const PROVIDER = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

function makeError(message, code, retryable = false) {
  const error = new Error(message);
  error.code = code;
  error.retryable = retryable;
  return error;
}

function buildHistory(history, userContent) {
  const previousTurns = history
    .filter((message) => Number(message.exchangeNo) > 0)
    .map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    }));
  return [...previousTurns, { role: 'user', parts: [{ text: userContent }] }];
}

async function getGeminiReply({ condition, exchangeNumber, history, userContent }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw makeError('Brak konfiguracji Gemini API.', 'AI_NOT_CONFIGURED');

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const system = `${buildSystemPrompt(condition, exchangeNumber)}\n\nPierwsza wiadomość tej rozmowy, którą uczestnik już zobaczył, brzmiała:\n${OPENING_MESSAGES[condition]}`;
  const startedAt = Date.now();
  const url = `${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`;

  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45_000);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: buildHistory(history, userContent),
          generationConfig: {
            maxOutputTokens: 420,
            temperature: condition === 'emotional' ? 0.75 : 0.35,
          },
        }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        const detail = String(data.error?.message || 'Brak opisu błędu').split(apiKey).join('[REDACTED]').replace(/AIza[\w-]+/g, '[REDACTED]').slice(0, 800);
        console.warn('[Gemini]', JSON.stringify({ model, httpStatus: response.status, status: data.error?.status, message: detail, attempt: attempt + 1 }));
        const error = makeError(`Gemini API odpowiedziało statusem ${response.status}.`, `AI_HTTP_${response.status}`, response.status === 429 || response.status >= 500);
        throw error;
      }

      const text = data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text || '')
        .join('\n')
        .trim();
      if (!text) throw makeError('Gemini nie zwróciło treści odpowiedzi.', 'AI_EMPTY_RESPONSE');

      return {
        content: exchangeNumber === 6 ? ensureFinalSentence(text) : text,
        model: data.modelVersion || model,
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      lastError = error;
      if (attempt < 2 && (error.retryable || error.name === 'AbortError')) {
        await new Promise((resolve) => setTimeout(resolve, 1500 * 2 ** attempt));
        continue;
      }
      break;
    } finally {
      clearTimeout(timeout);
    }
  }
  if (lastError?.name === 'AbortError') lastError.code = 'AI_TIMEOUT';
  throw lastError;
}

// Provider switch: AI_PROVIDER=gemini now; later add/select claude without changing survey code.
export async function getAIReply(args) {
  if (PROVIDER === 'gemini') return getGeminiReply(args);
  if (PROVIDER === 'claude') {
    const { getClaudeReply } = await import('./claude.js');
    return getClaudeReply(args);
  }
  throw makeError(`Nieobsługiwany dostawca AI: ${PROVIDER}`, 'AI_PROVIDER_INVALID');
}
