/**
 * Custom OpenAI-compatible endpoint (bring-your-own base URL + optional key).
 * Works with any server that implements POST {base}/chat/completions with
 * SSE streaming and GET {base}/models, e.g. a local Ollama / LM Studio /
 * llama.cpp server, or a hosted OpenAI-compatible API.
 *
 * Security rules (see README "Security"):
 * - https only, except http for localhost / 127.0.0.1.
 * - No credentials, query string or fragment in the base URL.
 * - The key (if any) is sent only to the base URL's own origin.
 * - The page's Content-Security-Policy decides which origins the browser will
 *   actually connect to; see src/lib/csp.js and the "open" build.
 */
import {
  ApiError,
  createSseParser,
  errorMessage,
  fetchJson,
  mapCommonStatus,
  mapThrownError,
  normalizeErrorInput,
  runStream,
  tidyModels,
} from './common.js';
import { chatBody, interpretChatEvent } from './openai.js';

export const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
export const DEFAULT_LABEL = 'Custom endpoint';

/**
 * Validate and normalise a user-entered base URL.
 * @returns {{ ok: true, base: string, origin: string, host: string, local: boolean } | { ok: false, error: string }}
 */
export function normalizeBaseUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return { ok: false, error: 'Enter the base URL of an OpenAI-compatible API, e.g. https://api.example.com/v1' };
  let u;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false, error: 'That is not a valid URL. Include the scheme, e.g. https://api.example.com/v1' };
  }
  const local = LOCAL_HOSTS.has(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) {
    return { ok: false, error: 'Use https:// (plain http:// is only allowed for localhost / 127.0.0.1).' };
  }
  if (u.username || u.password) return { ok: false, error: 'Do not put credentials in the URL; use the key field instead.' };
  if (u.search || u.hash) return { ok: false, error: 'Remove the query string or #fragment from the base URL.' };
  let path = u.pathname.replace(/\/+$/, '');
  path = path.replace(/\/chat\/completions$/, '');
  return { ok: true, base: `${u.origin}${path}`, origin: u.origin, host: u.host, local };
}

function authHeaders(key) {
  const k = String(key || '').trim();
  return k ? { authorization: `Bearer ${k}` } : {};
}

/**
 * Build a provider object for the user's custom endpoint. Same shape as the
 * built-in providers (see ./index.js). Throws nothing: an invalid URL yields a
 * provider whose requests fail with a clear "bad_request" error.
 */
export function createCustomProvider({ baseUrl = '', label = '', includeUsage = true } = {}) {
  const norm = normalizeBaseUrl(baseUrl);
  const name = String(label || '').trim().slice(0, 40) || DEFAULT_LABEL;
  const base = norm.ok ? norm.base : '';
  const origin = norm.ok ? norm.origin : '';
  const host = norm.ok ? norm.host : 'your custom endpoint';

  const mapError = (input, body) => {
    const { status, error } = normalizeErrorInput(input);
    if (error !== undefined) {
      return mapThrownError(error, {
        provider: 'custom',
        host,
        networkHint:
          `Could not reach ${host}. The server must allow browser (CORS) requests from https://lance6x5.github.io, ` +
          `and this page's security policy must allow it (see Settings > Custom endpoint).`,
      });
    }
    return mapCommonStatus(status, errorMessage(body), { provider: 'custom', label: name, billingUrl: '' });
  };

  const assertValid = () => {
    if (!norm.ok) throw new ApiError('bad_request', norm.error, 0, 'custom');
  };

  const buildRequest = ({ key, model, maxTokens, system, prompt, signal }) => ({
    url: `${base || 'https://invalid.example'}/chat/completions`,
    init: {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...authHeaders(key) },
      body: JSON.stringify(chatBody({ model: String(model || '').trim(), maxTokens, system, prompt, tokenField: 'max_tokens', includeUsage })),
      signal,
    },
  });

  const buildListRequest = (key) => ({
    url: `${base || 'https://invalid.example'}/models`,
    init: { method: 'GET', headers: { ...authHeaders(key) } },
  });

  return {
    id: 'custom',
    label: `${name} (OpenAI-compatible)`,
    shortLabel: name,
    needsKey: false,
    keyOptional: true,
    origin,
    valid: norm.ok,
    validationError: norm.ok ? '' : norm.error,
    keyHelpUrl: '',
    docsUrl: '',
    defaultModels: [],
    defaultModel: '',
    buildRequest,
    buildListRequest,
    mapError,
    async listModels(key, { fetchImpl, signal } = {}) {
      assertValid();
      const request = buildListRequest(key);
      request.init.signal = signal;
      const json = await fetchJson({ request, mapError, fetchImpl });
      const list = Array.isArray(json?.data) ? json.data : Array.isArray(json?.models) ? json.models : [];
      return tidyModels(list.map((m) => ({ id: String(m.id || m.name || ''), label: String(m.id || m.name || '') })));
    },
    async stream({ key, model, maxTokens, system, prompt, signal, onText, fetchImpl }) {
      assertValid();
      return runStream({
        request: buildRequest({ key, model, maxTokens, system, prompt, signal }),
        parser: createSseParser,
        interpret: (ev) => interpretChatEvent(ev, mapError),
        mapError,
        onText,
        fetchImpl,
      });
    },
  };
}

export default createCustomProvider;
