/**
 * Price maths shared by the arena (per-response cost) and the cost calculator.
 * The ONLY source of prices is /data/pricing.json (public/data/pricing.json);
 * nothing here hard-codes a price. See README "Updating prices".
 */

export const PRICING_PATH = 'data/pricing.json';
export const DAYS_PER_MONTH = 30;
const MILLION = 1_000_000;

const isPrice = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isHttps = (v) => {
  try {
    return new URL(v).protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Validate pricing.json. Returns a normalised copy or throws an Error listing
 * every problem (used by the unit tests to guard edits to the file).
 */
export function validatePricing(data) {
  const errors = [];
  if (!data || typeof data !== 'object') throw new Error('pricing.json must be a JSON object');
  if (data.schemaVersion !== 1) errors.push('schemaVersion must be 1');
  if (!isDate(data.lastUpdated)) errors.push('lastUpdated must be a YYYY-MM-DD date');
  if (data.currency !== 'USD') errors.push('currency must be "USD"');
  if (!Array.isArray(data.providers) || !data.providers.length) errors.push('providers must be a non-empty array');
  const providers = [];
  const seen = new Set();
  for (const [i, p] of (data.providers || []).entries()) {
    const where = `providers[${i}]`;
    if (!p || typeof p !== 'object') {
      errors.push(`${where} must be an object`);
      continue;
    }
    if (!p.id || typeof p.id !== 'string') errors.push(`${where}.id is required`);
    if (seen.has(p.id)) errors.push(`${where}.id "${p.id}" is duplicated`);
    seen.add(p.id);
    if (!p.name) errors.push(`${where}.name is required`);
    if (!isHttps(p.officialPricingUrl)) errors.push(`${where}.officialPricingUrl must be an https URL`);
    if (!Array.isArray(p.models)) errors.push(`${where}.models must be an array`);
    if ((p.models || []).length && !isDate(p.verifiedOn)) errors.push(`${where}.verifiedOn must be a date when models are listed`);
    const models = [];
    const mseen = new Set();
    for (const [j, m] of (p.models || []).entries()) {
      const mw = `${where}.models[${j}]`;
      if (!m || typeof m.id !== 'string' || !m.id) {
        errors.push(`${mw}.id is required`);
        continue;
      }
      if (mseen.has(m.id)) errors.push(`${mw}.id "${m.id}" is duplicated`);
      mseen.add(m.id);
      if (!isPrice(m.input)) errors.push(`${mw}.input must be a non-negative number`);
      if (!isPrice(m.output)) errors.push(`${mw}.output must be a non-negative number`);
      const tiers = Array.isArray(m.tiers) ? m.tiers : [];
      for (const [k, t] of tiers.entries()) {
        if (!(Number.isInteger(t?.aboveInputTokens) && t.aboveInputTokens > 0)) errors.push(`${mw}.tiers[${k}].aboveInputTokens must be a positive integer`);
        if (!isPrice(t?.input) || !isPrice(t?.output)) errors.push(`${mw}.tiers[${k}] needs numeric input and output`);
      }
      models.push({
        id: m.id,
        name: String(m.name || m.id),
        input: m.input,
        output: m.output,
        tiers: [...tiers].sort((a, b) => a.aboveInputTokens - b.aboveInputTokens),
        tierNote: m.tierNote ? String(m.tierNote) : '',
      });
    }
    providers.push({
      id: p.id,
      name: String(p.name || p.id),
      officialPricingUrl: p.officialPricingUrl,
      verifiedOn: p.verifiedOn || null,
      notes: String(p.notes || ''),
      models,
    });
  }
  if (errors.length) throw new Error(`Invalid pricing.json:\n- ${errors.join('\n- ')}`);
  return { lastUpdated: data.lastUpdated, currency: data.currency, note: String(data.note || ''), providers };
}

/** Find the price entry for a provider + model id (exact match), or null. */
export function findModelPrice(pricing, providerId, modelId) {
  if (!pricing || !providerId || !modelId) return null;
  const p = pricing.providers.find((x) => x.id === providerId);
  const m = p?.models.find((x) => x.id === String(modelId).trim());
  return m ? { ...m, providerId: p.id, providerName: p.name, officialPricingUrl: p.officialPricingUrl } : null;
}

/** The per-1M rates that apply to a request with `inputTokens` prompt tokens (tiered models). */
export function ratesFor(price, inputTokens = 0) {
  let rate = { input: price.input, output: price.output, tier: null };
  for (const t of price.tiers || []) {
    if (inputTokens > t.aboveInputTokens) rate = { input: t.input, output: t.output, tier: t };
  }
  return rate;
}

/** Cost in USD of one request. */
export function costFor(price, inputTokens = 0, outputTokens = 0) {
  if (!price) return null;
  const inT = Math.max(0, Number(inputTokens) || 0);
  const outT = Math.max(0, Number(outputTokens) || 0);
  const r = ratesFor(price, inT);
  return (inT * r.input + outT * r.output) / MILLION;
}

/**
 * Rough token estimate for text when a provider does not report usage:
 * about 4 characters per token for English. Real tokenizers differ by model
 * (newer Claude models produce roughly 30% more tokens for the same text), so
 * the UI always labels these numbers as estimates.
 */
export function estimateTokens(text) {
  const s = String(text || '');
  if (!s.trim()) return 0;
  return Math.max(1, Math.ceil(s.length / 4));
}

/** Format USD with enough precision for tiny per-request costs. */
export function formatUsd(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  if (n === 0) return '$0.00';
  const abs = Math.abs(n);
  let digits = 2;
  if (abs < 0.01) digits = 6;
  else if (abs < 1) digits = 4;
  const s = n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: digits });
  return `$${s}`;
}

/** Format a per-1M price, e.g. 0.1 -> "$0.10". */
export function formatRate(n) {
  return `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}`;
}

/**
 * Rows for the cost calculator table: every priced model with cost per
 * request, per day and per month (30 days), sorted cheapest first.
 */
export function calculatorRows(pricing, { inputTokens = 0, outputTokens = 0, requestsPerDay = 1 } = {}) {
  const inT = Math.max(0, Math.round(Number(inputTokens) || 0));
  const outT = Math.max(0, Math.round(Number(outputTokens) || 0));
  const perDayCount = Math.max(0, Number(requestsPerDay) || 0);
  const rows = [];
  for (const p of pricing?.providers || []) {
    for (const m of p.models) {
      const rate = ratesFor(m, inT);
      const perRequest = costFor(m, inT, outT);
      rows.push({
        providerId: p.id,
        providerName: p.name,
        officialPricingUrl: p.officialPricingUrl,
        modelId: m.id,
        modelName: m.name,
        inputRate: rate.input,
        outputRate: rate.output,
        tierApplied: Boolean(rate.tier),
        perRequest,
        perDay: perRequest * perDayCount,
        perMonth: perRequest * perDayCount * DAYS_PER_MONTH,
      });
    }
  }
  return rows.sort((a, b) => a.perRequest - b.perRequest || a.modelName.localeCompare(b.modelName));
}

/** Load pricing.json from the site (same origin). Resolves with validated data or rejects. */
export async function loadPricing(baseUrl = '/', fetchImpl = globalThis.fetch?.bind(globalThis)) {
  const res = await fetchImpl(`${baseUrl}${PRICING_PATH}`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load prices (HTTP ${res.status}).`);
  return validatePricing(await res.json());
}
