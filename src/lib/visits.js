// Anonymous page-load counter via the open-source Abacus service (https://github.com/JasonLovesDoggo/abacus).
// One /hit per browser session, /get afterwards. No cookies, no keys, no app or user data is sent: never prompts, responses or keys.
// Skipped on localhost and when Do Not Track / Global Privacy Control is on. Fails silently (returns null).

export const COUNTER_ORIGIN = 'https://abacus.jasoncameron.dev';
export const COUNTER_KEY = 'lance6x5.github.io/model-arena';
export const SESSION_FLAG = 'model-arena:visit-counted';
/** The cost calculator page has its own count so its search traffic is visible separately. */
export const CALC_COUNTER_KEY = 'lance6x5.github.io/model-arena-cost-calculator';
export const CALC_SESSION_FLAG = 'model-arena:calc-visit-counted';
const TIMEOUT_MS = 4000;

const DEV_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/** True when the browser asks not to be tracked (DNT or Global Privacy Control). */
export function prefersNoTracking(nav) {
  if (!nav) return false;
  return nav.doNotTrack === '1' || nav.globalPrivacyControl === true;
}

function readFlag(storage, flag) {
  try {
    return storage?.getItem(flag) === '1';
  } catch {
    return false;
  }
}

function writeFlag(storage, flag) {
  try {
    storage?.setItem(flag, '1');
  } catch {
    /* storage unavailable (private mode, disabled): ignore */
  }
}

async function request(fetchImpl, path, key) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null;
  try {
    const res = await fetchImpl(`${COUNTER_ORIGIN}/${path}/${key}`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller?.signal
    });
    if (!res || !res.ok) return null;
    const data = await res.json();
    const n = Number(data?.value);
    return Number.isFinite(n) && n >= 0 ? n : null;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Format a count for display, e.g. 12345 -> "12,345". */
export function formatVisits(n, locale) {
  try {
    return new Intl.NumberFormat(locale).format(n);
  } catch {
    return String(n);
  }
}

/**
 * Count this page load (once per session) and return the total, or null on any failure / when skipped.
 * Dependencies are injectable for tests; they default to browser globals.
 * @returns {Promise<number|null>}
 */
export async function fetchVisits({
  key = COUNTER_KEY,
  flag = SESSION_FLAG,
  fetchImpl = typeof fetch !== 'undefined' ? fetch : undefined,
  storage = safeSessionStorage(),
  nav = typeof navigator !== 'undefined' ? navigator : undefined,
  hostname = typeof location !== 'undefined' ? location.hostname : ''
} = {}) {
  try {
    if (typeof fetchImpl !== 'function') return null;
    if (DEV_HOSTS.has(hostname)) return null;
    if (nav && nav.onLine === false) return null;
    if (prefersNoTracking(nav) || readFlag(storage, flag)) return await request(fetchImpl, 'get', key);
    const value = await request(fetchImpl, 'hit', key);
    if (value !== null) writeFlag(storage, flag);
    return value;
  } catch {
    return null;
  }
}

function safeSessionStorage() {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : undefined;
  } catch {
    return undefined;
  }
}
