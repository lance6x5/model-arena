/**
 * Registry of bring-your-own-key AI providers (adapted from Promptvault).
 * Every provider exports:
 *   { id, label, shortLabel, needsKey, keyHelpUrl, origin, defaultModels, defaultModel,
 *     buildRequest(args), listModels(key), stream({ key, model, maxTokens, system?, prompt, signal, onText }),
 *     mapError(res | status | err, body?) }
 * A key is only ever passed to its own provider, which only talks to its own origin.
 *
 * The "custom" provider (OpenAI-compatible base URL) is built on demand from
 * the user's settings - see ./custom.js.
 */
import anthropic from './anthropic.js';
import openai from './openai.js';
import gemini from './gemini.js';
import openrouter from './openrouter.js';
import { createCustomProvider } from './custom.js';

export { ApiError, clampMaxTokens, DEFAULT_MAX_TOKENS, MAX_TOKENS_LIMIT } from './common.js';
export { createCustomProvider, normalizeBaseUrl } from './custom.js';

/** Built-in providers with a fixed origin. */
export const PROVIDERS = [anthropic, openai, gemini, openrouter];
export const PROVIDER_IDS = PROVIDERS.map((p) => p.id);
export const KEYED_PROVIDERS = PROVIDERS.filter((p) => p.needsKey);
export const CUSTOM_ID = 'custom';
/** Every provider id a contestant can use, including the custom endpoint. */
export const ALL_PROVIDER_IDS = [...PROVIDER_IDS, CUSTOM_ID];
/** Key slots: one per built-in provider plus the (optional) custom endpoint key. */
export const KEY_SLOT_IDS = [...KEYED_PROVIDERS.map((p) => p.id), CUSTOM_ID];
export const DEFAULT_PROVIDER = 'anthropic';

export const KEY_NOTICE = 'Your keys are stored only in your browser and sent only to the AI provider you choose.';

/**
 * Look up a provider. `custom` is the user's custom-endpoint settings
 * ({ baseUrl, label, includeUsage }), needed only for id "custom".
 */
export function getProvider(id, custom) {
  if (id === CUSTOM_ID) return createCustomProvider(custom || {});
  return PROVIDERS.find((p) => p.id === id) || PROVIDERS.find((p) => p.id === DEFAULT_PROVIDER);
}
