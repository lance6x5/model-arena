import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  validatePricing,
  findModelPrice,
  ratesFor,
  costFor,
  estimateTokens,
  formatUsd,
  calculatorRows,
  loadPricing,
  DAYS_PER_MONTH,
} from '../src/lib/pricing.js';
import { PROVIDER_IDS } from '../src/lib/providers/index.js';

const RAW = JSON.parse(readFileSync(new URL('../public/data/pricing.json', import.meta.url), 'utf8'));

const SAMPLE = {
  schemaVersion: 1,
  lastUpdated: '2026-11-27',
  currency: 'USD',
  providers: [
    {
      id: 'p1',
      name: 'Provider One',
      officialPricingUrl: 'https://example.test/pricing',
      verifiedOn: '2026-11-27',
      models: [
        { id: 'big', name: 'Big', input: 4, output: 20 },
        { id: 'tiny', name: 'Tiny', input: 0.1, output: 0.5, tiers: [{ aboveInputTokens: 100000, input: 0.5, output: 2.5 }] },
      ],
    },
    { id: 'p2', name: 'Provider Two', officialPricingUrl: 'https://example.test/p2', verifiedOn: null, models: [] },
  ],
};

describe('public/data/pricing.json (the single price source)', () => {
  it('is valid, dated, and links every provider to an official https pricing page', () => {
    const p = validatePricing(RAW);
    expect(p.lastUpdated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const prov of p.providers) expect(prov.officialPricingUrl).toMatch(/^https:\/\//);
  });
  it('only uses provider ids the arena knows, and every listed model has a positive price', () => {
    const p = validatePricing(RAW);
    for (const prov of p.providers) {
      expect(PROVIDER_IDS).toContain(prov.id);
      for (const m of prov.models) {
        expect(m.input).toBeGreaterThan(0);
        expect(m.output).toBeGreaterThan(0);
        expect(m.output).toBeGreaterThanOrEqual(m.input);
      }
    }
  });
  it('lists only verified models (verifiedOn set) and says why a provider has none', () => {
    for (const prov of RAW.providers) {
      if (prov.models.length) expect(prov.verifiedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      else expect(prov.notes.length).toBeGreaterThan(20);
    }
  });
});

describe('validatePricing', () => {
  it('normalises and sorts tiers', () => {
    const p = validatePricing(SAMPLE);
    expect(p.providers).toHaveLength(2);
    expect(p.providers[0].models[1].tiers[0].aboveInputTokens).toBe(100000);
  });
  it('reports every problem', () => {
    const bad = {
      schemaVersion: 2,
      lastUpdated: 'yesterday',
      currency: 'EUR',
      providers: [{ id: 'x', name: 'X', officialPricingUrl: 'http://insecure.test', models: [{ id: 'm', input: -1, output: 'a' }, { id: 'm', input: 1, output: 1 }] }],
    };
    let msg = '';
    try {
      validatePricing(bad);
    } catch (e) {
      msg = e.message;
    }
    for (const s of ['schemaVersion', 'lastUpdated', 'currency', 'officialPricingUrl', 'input must', 'output must', 'duplicated', 'verifiedOn']) expect(msg).toContain(s);
  });
  it('rejects non-objects', () => {
    expect(() => validatePricing(null)).toThrow();
  });
});

describe('cost maths', () => {
  const pricing = validatePricing(SAMPLE);
  it('finds prices by provider + exact model id', () => {
    expect(findModelPrice(pricing, 'p1', 'big')).toMatchObject({ input: 4, output: 20, providerName: 'Provider One' });
    expect(findModelPrice(pricing, 'p1', 'nope')).toBeNull();
    expect(findModelPrice(pricing, 'p2', 'big')).toBeNull();
    expect(findModelPrice(null, 'p1', 'big')).toBeNull();
  });
  it('computes per-request cost from per-1M prices', () => {
    const big = findModelPrice(pricing, 'p1', 'big');
    expect(costFor(big, 1_000_000, 0)).toBe(4);
    expect(costFor(big, 0, 1_000_000)).toBe(20);
    expect(costFor(big, 1000, 500)).toBeCloseTo(0.004 + 0.01, 9);
    expect(costFor(null, 1, 1)).toBeNull();
    expect(costFor(big, -5, 'x')).toBe(0);
  });
  it('applies the long-prompt tier to the whole request only above the threshold', () => {
    const tiny = findModelPrice(pricing, 'p1', 'tiny');
    expect(ratesFor(tiny, 100000)).toMatchObject({ input: 0.1, output: 0.5, tier: null });
    expect(ratesFor(tiny, 100001)).toMatchObject({ input: 0.5, output: 2.5 });
    expect(costFor(tiny, 200000, 1000)).toBeCloseTo((200000 * 0.5 + 1000 * 2.5) / 1e6, 9);
  });
  it('builds calculator rows per request / day / month, cheapest first', () => {
    const rows = calculatorRows(pricing, { inputTokens: 1000, outputTokens: 1000, requestsPerDay: 100 });
    expect(rows.map((r) => r.modelId)).toEqual(['tiny', 'big']);
    const big = rows[1];
    expect(big.perRequest).toBeCloseTo(0.024, 9);
    expect(big.perDay).toBeCloseTo(2.4, 9);
    expect(big.perMonth).toBeCloseTo(2.4 * DAYS_PER_MONTH, 9);
    expect(calculatorRows(pricing, { inputTokens: 200000, outputTokens: 0 })[0].tierApplied).toBe(true);
    expect(calculatorRows(null)).toEqual([]);
  });
  it('estimates tokens at ~4 characters per token', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('   ')).toBe(0);
    expect(estimateTokens('abc')).toBe(1);
    expect(estimateTokens('x'.repeat(400))).toBe(100);
  });
  it('formats USD with precision for tiny amounts', () => {
    expect(formatUsd(null)).toBe('—');
    expect(formatUsd(0)).toBe('$0.00');
    expect(formatUsd(0.000123)).toBe('$0.000123');
    expect(formatUsd(0.0345)).toBe('$0.0345');
    expect(formatUsd(1234.5)).toBe('$1,234.50');
  });
  it('loads pricing.json from the site', async () => {
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      return { ok: true, json: async () => SAMPLE };
    };
    const p = await loadPricing('/model-arena/', fetchImpl);
    expect(calls).toEqual(['/model-arena/data/pricing.json']);
    expect(p.providers[0].id).toBe('p1');
    await expect(loadPricing('/', async () => ({ ok: false, status: 404 }))).rejects.toMatchObject({ message: 'Could not load prices (HTTP 404).' });
  });
});
