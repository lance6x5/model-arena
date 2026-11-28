/**
 * Content Security Policy connect-src lists (used by vite.config.js and by
 * the app to explain blocked custom endpoints).
 *
 * STRICT (the main app at /model-arena/ and /model-arena/cost-calculator/):
 *   'self', exactly the built-in bring-your-own-key providers, local
 *   OpenAI-compatible servers on this computer (localhost / 127.0.0.1, any
 *   port) and the anonymous Abacus visit counter. No wildcard hosts.
 *
 * OPEN (only /model-arena/open/): same as strict plus any https: origin, so a
 *   user-entered remote custom endpoint can be reached. This is a deliberate,
 *   clearly labelled trade-off - see README "Security".
 *
 * Add a host here only together with the code that needs it.
 */
export const PROVIDER_ORIGINS = [
  'https://api.anthropic.com',
  'https://api.openai.com',
  'https://generativelanguage.googleapis.com',
  'https://openrouter.ai',
];

export const LOCAL_ORIGINS = ['http://localhost:*', 'http://127.0.0.1:*'];

export const COUNTER_ORIGIN = 'https://abacus.jasoncameron.dev';

export const CONNECT_SRC = ["'self'", ...PROVIDER_ORIGINS, ...LOCAL_ORIGINS, COUNTER_ORIGIN];

export const OPEN_CONNECT_SRC = [...CONNECT_SRC, 'https:'];

/** Path (relative to the base) of the permissive build. */
export const OPEN_BUILD_PATH = 'open/';

/**
 * Would a page with the given build mode be allowed to connect to `origin`?
 * mode: 'strict' | 'open' | 'dev' (dev server has no CSP).
 */
export function isOriginAllowed(origin, mode = 'strict') {
  if (mode === 'dev') return true;
  let u;
  try {
    u = new URL(origin);
  } catch {
    return false;
  }
  if (PROVIDER_ORIGINS.includes(u.origin) || u.origin === COUNTER_ORIGIN) return true;
  if (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname)) return true;
  if (mode === 'open' && u.protocol === 'https:') return true;
  return false;
}

/** Build mode of the current page, read from <meta name="duelbench-build"> (set at build time). */
export function currentBuildMode(doc = typeof document !== 'undefined' ? document : null) {
  const v = doc?.querySelector?.('meta[name="duelbench-build"]')?.getAttribute('content');
  return v === 'strict' || v === 'open' ? v : 'dev';
}
