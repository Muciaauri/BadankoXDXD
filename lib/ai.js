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

async function getGroqReply({ condition, exchangeNumber, history, userContent }) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw makeError('Brak konfiguracji Groq API.', 'AI_NOT_CONFIGURED');
  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
  const system = `${buildSystemPrompt(condition, exchangeNumber)}\n\nPierwsza wiadomość tej rozmowy, którą uczestnik już zobaczył, brzmiała:\n${OPENING_MESSAGES[condition]}`;
  const messages = [
    { role: 'system', content: system },
    ...history.filter(m => Number(m.exchangeNo) > 0).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content })),
    { role: 'user', content: userContent },
  ];
  const startedAt = Date.now();
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, messages, max_completion_tokens: 2048,
          temperature: condition === 'emotional' ? 0.75 : 0.35,
          ...(model.startsWith('openai/gpt-oss-') ? { reasoning_effort: 'low', include_reasoning: false } : {}) }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        // Log only error type and code, never participant messages or secrets.
        console.warn('[Groq]', JSON.stringify({ model, httpStatus: response.status, type: data.error?.type, code: data.error?.code, attempt: attempt + 1 }));
        throw makeError(`Groq API: ${response.status}`, `AI_HTTP_${response.status}`, response.status === 429 || response.status >= 500);
      }
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) throw makeError('Groq nie zwróciło treści odpowiedzi.', 'AI_EMPTY_RESPONSE');
      return { content: exchangeNumber === 6 ? ensureFinalSentence(text) : text, model: data.model || model, latencyMs: Date.now() - startedAt };
    } catch (error) {
      lastError = error;
      if (attempt < 2 && (error.retryable || error.name === 'AbortError' || error instanceof TypeError)) {
        await new Promise(resolve => setTimeout(resolve, 1500 * 2 ** attempt));
        continue;
      }
      break;
    } finally { clearTimeout(timeout); }
  }
  if (lastError?.name === 'AbortError') lastError.code = 'AI_TIMEOUT';
  throw lastError;
}

async function getOpenRouterReply({ condition, exchangeNumber, history, userContent }) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw makeError('Brak konfiguracji OpenRouter API.', 'AI_NOT_CONFIGURED');
  const model = process.env.OPENROUTER_MODEL || 'nvidia/nemotron-3.5-lightning:free';
  const system = `${buildSystemPrompt(condition, exchangeNumber)}\n\nPierwsza wiadomość tej rozmowy, którą uczestnik już zobaczył, brzmiała:\n${OPENING_MESSAGES[condition]}`;
  const messages = [
    { role: 'system', content: system },
    ...history.filter(m => Number(m.exchangeNo) > 0).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content })),
    { role: 'user', content: userContent },
  ];
  const startedAt = Date.now();
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, messages, max_tokens: 2048,
          temperature: condition === 'emotional' ? 0.75 : 0.35,
          provider: { data_collection: 'deny', zdr: true }, reasoning: { enabled: false } }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        // Log only error type and code, never participant messages or secrets.
        const detail = String(data.error?.message || '');
        const reason = /zero.data.retention|data.policy|data.collection|privacy|\bzdr\b/i.test(detail) ? 'PRIVACY_FILTER' : /data region|region|residency/i.test(detail) ? 'REGION_FILTER' : /no endpoints?|no providers?/i.test(detail) ? 'NO_ELIGIBLE_ENDPOINT' : /model.*(not found|invalid|unknown)|invalid model/i.test(detail) ? 'MODEL_NOT_FOUND' : 'OTHER_OR_UNKNOWN';
        console.warn('[OpenRouter]', JSON.stringify({ model, httpStatus: response.status, code: data.error?.code, reason, attempt: attempt + 1 }));
        throw makeError(`OpenRouter API: ${response.status}`, `AI_HTTP_${response.status}`, response.status >= 500);
      }
      if (data.error || data.choices?.[0]?.error) {
        console.warn('[OpenRouter]', JSON.stringify({ model, code: data.error?.code || data.choices?.[0]?.error?.code }));
        throw makeError('OpenRouter zwrócił błąd generowania.', 'AI_GENERATION_ERROR');
      }
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) throw makeError('OpenRouter nie zwróciło treści odpowiedzi.', 'AI_EMPTY_RESPONSE');
      return { content: exchangeNumber === 6 ? ensureFinalSentence(text) : text, model: data.model || model, latencyMs: Date.now() - startedAt };
    } catch (error) {
      lastError = error;
      if (attempt < 2 && (error.retryable || error.name === 'AbortError' || error instanceof TypeError)) {
        await new Promise(resolve => setTimeout(resolve, 1500 * 2 ** attempt));
        continue;
      }
      break;
    } finally { clearTimeout(timeout); }
  }
  if (lastError?.name === 'AbortError') lastError.code = 'AI_TIMEOUT';
  throw lastError;
}

// Provider switch: select one provider for the entire study.
export async function getAIReply(args) {
  if (PROVIDER === 'openrouter') return getOpenRouterReply(args);
  if (PROVIDER === 'groq') return getGroqReply(args);
  if (PROVIDER === 'gemini') return getGeminiReply(args);
  if (PROVIDER === 'claude') {
    const { getClaudeReply } = await import('./claude.js');
    return getClaudeReply(args);
  }
  throw makeError(`Nieobsługiwany dostawca AI: ${PROVIDER}`, 'AI_PROVIDER_INVALID');
}
