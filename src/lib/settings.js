import { ALL_PROVIDER_IDS, CUSTOM_ID, getProvider, DEFAULT_MAX_TOKENS } from './providers/index.js';
import { normalizeContestants } from './arena.js';

/** Small UI settings kept in localStorage (never an API key - see keyStore.js). */
const KEY = 'duelbench.settings';

export const DEFAULT_CONTESTANTS = [
  { providerId: 'anthropic', model: 'claude-sonnet-5-5' },
  { providerId: 'openai', model: 'gpt-6.2-sol' },
];

export const DEFAULT_CUSTOM = { baseUrl: '', label: '', includeUsage: true };

export const DEFAULT_SETTINGS = {
  theme: 'system', // 'system' | 'light' | 'dark'
  contestants: DEFAULT_CONTESTANTS,
  maxTokens: DEFAULT_MAX_TOKENS,
  blind: false,
  custom: DEFAULT_CUSTOM, // OpenAI-compatible endpoint (base URL + label); its key lives in keyStore
  fetchedModels: {}, // providerId -> [{ id, label }] from "Refresh models"
};

/** Normalise stored settings (unknown fields dropped, maps forced to objects). */
export function migrateSettings(raw) {
  const s = { ...DEFAULT_SETTINGS };
  if (raw && typeof raw === 'object') {
    for (const k of Object.keys(DEFAULT_SETTINGS)) if (k in raw) s[k] = raw[k];
  }
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? { ...v } : {});
  s.fetchedModels = obj(s.fetchedModels);
  const c = obj(s.custom);
  s.custom = {
    baseUrl: String(c.baseUrl ?? '').slice(0, 500),
    label: String(c.label ?? '').slice(0, 40),
    includeUsage: c.includeUsage !== false,
  };
  if (!['system', 'light', 'dark'].includes(s.theme)) s.theme = 'system';
  s.blind = Boolean(s.blind);
  s.contestants = normalizeContestants(s.contestants, DEFAULT_CONTESTANTS).map((x) =>
    ALL_PROVIDER_IDS.includes(x.providerId) ? x : { providerId: 'anthropic', model: getProvider('anthropic').defaultModel }
  );
  return s;
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    return migrateSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return migrateSettings(null);
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or unavailable - settings just won't persist */
  }
}

export function clearSettings() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Provider object for a contestant (builds the custom one from settings). */
export function providerFor(settings, providerId) {
  return getProvider(providerId, providerId === CUSTOM_ID ? settings.custom : undefined);
}

/** Default model id for a newly picked provider. */
export function defaultModelFor(settings, providerId) {
  if (providerId === CUSTOM_ID) return settings.fetchedModels?.custom?.[0]?.id || '';
  return getProvider(providerId).defaultModel;
}
