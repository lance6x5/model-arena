/**
 * "Exactly what will be sent" preview for bring-your-own-key requests.
 * Uses the provider's own request builder, so the preview is the real request
 * (URL, headers, body). The API key is shown masked: the real key is never
 * put into the preview.
 */
import { maskKey } from './keyStore.js';

const SECRET_HEADERS = /^(x-api-key|authorization|x-goog-api-key)$/i;

/** Mask any credential header value, keeping only the last 4 characters. */
export function maskHeaders(headers = {}) {
  const out = {};
  for (const [k, v] of Object.entries(headers)) {
    if (!SECRET_HEADERS.test(k)) out[k] = v;
    else {
      const m = String(v).match(/^(Bearer\s+)(.*)$/i);
      out[k] = m ? `${m[1]}${maskKey(m[2])}` : maskKey(v);
    }
  }
  return out;
}

/**
 * @returns {{ url, host, method, headers, body, bodyText, chars }}
 */
export function buildPreview(provider, { key, model, maxTokens, system, prompt }) {
  // The builder only formats strings; no request is made here.
  const { url, init } = provider.buildRequest({ key: key || '', model, maxTokens, system, prompt });
  let body = null;
  try {
    body = JSON.parse(init.body);
  } catch {
    body = init.body;
  }
  const bodyText = typeof body === 'string' ? body : JSON.stringify(body, null, 2);
  return {
    url,
    host: new URL(url).host,
    method: init.method,
    headers: maskHeaders(init.headers),
    body,
    bodyText,
    chars: String(system || '').length + String(prompt || '').length,
  };
}
