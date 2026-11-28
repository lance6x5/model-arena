import { describe, it, expect } from 'vitest';
import {
  normalizeContestants,
  shuffledOrder,
  timingFrom,
  resolveUsage,
  resolveCost,
  buildLeaderboard,
  formatMs,
  formatTokens,
  modelKey,
  MAX_CONTESTANTS,
} from '../src/lib/arena.js';
import { validatePricing } from '../src/lib/pricing.js';
import {
  parsePromptvaultExport,
  mergePrompts,
  buildBackup,
  parseBackup,
  normalizeComparison,
  comparisonToMarkdown,
  comparisonsToMarkdown,
  mergeById,
  sortComparisons,
} from '../src/lib/history.js';
import { extractVariables, fillTemplate, humanizeVariable } from '../src/lib/template.js';
import { migrateSettings, DEFAULT_CONTESTANTS, providerFor, defaultModelFor } from '../src/lib/settings.js';
import { buildPreview, maskHeaders } from '../src/lib/preview.js';
import { getProvider } from '../src/lib/providers/index.js';

const PRICING = validatePricing({
  schemaVersion: 1,
  lastUpdated: '2026-11-27',
  currency: 'USD',
  providers: [{ id: 'anthropic', name: 'Anthropic', officialPricingUrl: 'https://example.test', verifiedOn: '2026-11-27', models: [{ id: 'm1', name: 'M1', input: 2, output: 10 }] }],
});

describe('contestants', () => {
  it('keeps 2-4 well-formed contestants', () => {
    expect(normalizeContestants([], DEFAULT_CONTESTANTS)).toEqual(DEFAULT_CONTESTANTS);
    const five = Array.from({ length: 5 }, (_, i) => ({ providerId: 'openai', model: ` m${i} ` }));
    const out = normalizeContestants(five, DEFAULT_CONTESTANTS);
    expect(out).toHaveLength(MAX_CONTESTANTS);
    expect(out[0].model).toBe('m0');
    expect(normalizeContestants([{ providerId: 'openai', model: 'x' }, null, 5], DEFAULT_CONTESTANTS)).toHaveLength(2);
  });
  it('shuffles deterministically with an injected random', () => {
    expect(shuffledOrder(4, () => 0)).toEqual([1, 2, 3, 0]);
    expect(shuffledOrder(3, () => 0.999).sort()).toEqual([0, 1, 2]);
  });
});

describe('panel stats', () => {
  it('timing: time to first token and total', () => {
    expect(timingFrom({ startedAt: 100, firstTokenAt: 350.4, endedAt: 1100 })).toEqual({ ttftMs: 250, totalMs: 1000 });
    expect(timingFrom({ startedAt: 100, firstTokenAt: null, endedAt: 200 })).toEqual({ ttftMs: null, totalMs: 100 });
  });
  it('usage: provider counts win; missing counts are estimated and labelled', () => {
    expect(resolveUsage({ usage: { inputTokens: 10, outputTokens: 20 }, prompt: 'x', output: 'y' })).toEqual({
      inputTokens: 10,
      outputTokens: 20,
      inputEstimated: false,
      outputEstimated: false,
    });
    expect(resolveUsage({ usage: null, system: 'abcd', prompt: 'efgh', output: 'x'.repeat(40) })).toEqual({
      inputTokens: 3,
      outputTokens: 10,
      inputEstimated: true,
      outputEstimated: true,
    });
    expect(resolveUsage({ usage: { inputTokens: 5 }, prompt: 'p', output: 'abcdefgh' })).toMatchObject({ inputEstimated: false, outputEstimated: true, outputTokens: 2 });
  });
  it('cost: provider-reported, priced from pricing.json, or unknown', () => {
    expect(resolveCost({ pricing: PRICING, providerId: 'openrouter', model: 'x', usage: { cost: 0.002 } })).toEqual({ usd: 0.002, source: 'provider', estimated: false });
    const priced = resolveCost({ pricing: PRICING, providerId: 'anthropic', model: 'm1', usage: {}, tokens: { inputTokens: 1000, outputTokens: 100, inputEstimated: false, outputEstimated: true } });
    expect(priced.source).toBe('pricing');
    expect(priced.estimated).toBe(true);
    expect(priced.usd).toBeCloseTo(0.003, 9);
    expect(resolveCost({ pricing: PRICING, providerId: 'custom', model: 'm1', tokens: { inputTokens: 1, outputTokens: 1 } })).toEqual({ usd: null, source: null, estimated: false });
    expect(resolveCost({ pricing: null, providerId: 'anthropic', model: 'm1', tokens: { inputTokens: 1, outputTokens: 1 } }).usd).toBeNull();
  });
  it('formats ms and tokens', () => {
    expect(formatMs(null)).toBe('—');
    expect(formatMs(845)).toBe('845 ms');
    expect(formatMs(1234)).toBe('1.23 s');
    expect(formatMs(12345)).toBe('12.3 s');
    expect(formatTokens(1234)).toBe('1,234');
    expect(formatTokens(12, true)).toBe('~12');
    expect(formatTokens(undefined)).toBe('—');
  });
});

describe('leaderboard', () => {
  const panel = (slot, providerId, model) => ({ slot, providerId, providerLabel: providerId, model });
  const cmp = (winner, blind = true) => ({ blind, vote: winner ? { winner } : null, panels: [panel('A', 'anthropic', 'm1'), panel('B', 'openai', 'm2')] });
  it('counts blind votes only: wins, losses and ties', () => {
    const rows = buildLeaderboard([cmp('A'), cmp('A'), cmp('B'), cmp('tie'), cmp('A', false), cmp(null)]);
    const a = rows.find((r) => r.key === modelKey('anthropic', 'm1'));
    const b = rows.find((r) => r.key === 'openai:m2');
    expect(a).toMatchObject({ wins: 2, losses: 1, ties: 1, games: 4 });
    expect(b).toMatchObject({ wins: 1, losses: 2, ties: 1, games: 4 });
    expect(rows[0].key).toBe('anthropic:m1');
    expect(a.winRate).toBeCloseTo(0.625, 9);
  });
  it('ignores votes for unknown slots and malformed entries', () => {
    expect(buildLeaderboard([{ blind: true, vote: { winner: 'D' }, panels: [panel('A', 'x', 'y')] }, null, {}])).toEqual([]);
  });
});

describe('Promptvault import', () => {
  const exportFile = {
    format: 'promptvault.prompts',
    schemaVersion: 1,
    appVersion: '1.2.0',
    exportedAt: '2026-01-01T00:00:00.000Z',
    prompts: [
      { id: 'p1', title: 'Summarise', body: 'Summarise {{text}} for {{audience}}', tags: ['writing'], category: 'Writing', model: '', notes: 'n', favorite: false, createdAt: 1, updatedAt: 1, usageCount: 0, lastUsedAt: null, history: [] },
      { id: 'p2', title: 'Empty', body: '   ' },
      'junk',
    ],
  };
  it('reads the Promptvault export schema and bare arrays', () => {
    const list = parsePromptvaultExport(exportFile, 5);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'p1', title: 'Summarise', tags: ['writing'], category: 'Writing', source: 'promptvault', importedAt: 5 });
    expect(parsePromptvaultExport([{ body: 'Just a body' }])[0].title).toBe('Just a body');
  });
  it('rejects other formats and newer schemas with friendly messages', () => {
    expect(() => parsePromptvaultExport({ format: 'other', prompts: [] })).toThrow(/not a Promptvault export/);
    expect(() => parsePromptvaultExport({ format: 'promptvault.prompts', schemaVersion: 2, prompts: [] })).toThrow(/schema version 2/);
    expect(() => parsePromptvaultExport({ hello: 1 })).toThrow(/prompts/);
  });
  it('merges without duplicates (same id or same title + body)', () => {
    const existing = parsePromptvaultExport(exportFile);
    const incoming = [...existing, { ...existing[0], id: 'other' }, { ...existing[0], id: 'p9', title: 'New' }];
    const { added, skipped } = mergePrompts(existing, incoming);
    expect(added.map((p) => p.id)).toEqual(['p9']);
    expect(skipped).toBe(2);
  });
  it('supports {{variables}}', () => {
    const body = 'Summarise {{text}} for {{ audience }} ({{text}})';
    expect(extractVariables(body)).toEqual(['text', 'audience']);
    expect(fillTemplate(body, { text: 'X', audience: '' })).toBe('Summarise X for {{ audience }} (X)');
    expect(humanizeVariable('target_audience')).toBe('Target audience');
  });
});

describe('history backup and markdown', () => {
  const c = normalizeComparison({
    id: 'c1',
    createdAt: Date.UTC(2026, 10, 27, 12, 0),
    system: 'Be brief',
    prompt: 'Say ``` hi',
    blind: true,
    panels: [
      { slot: 'A', providerId: 'anthropic', providerLabel: 'Anthropic', model: 'm1', text: 'Hi!', ttftMs: 300, totalMs: 900, inputTokens: 10, outputTokens: 3, costUsd: 0.0001, costSource: 'pricing' },
      { slot: 'B', providerId: 'openai', providerLabel: 'OpenAI', model: 'm2', status: 'error', error: 'Rate limit', inputTokens: 9, inputEstimated: true },
    ],
    vote: { winner: 'A', at: 1 },
  });
  it('normalises comparisons and drops invalid votes', () => {
    expect(c.panels[1].status).toBe('error');
    expect(normalizeComparison({ panels: [{ slot: 'A', providerId: 'x' }], vote: { winner: 'C' } }).vote).toBeNull();
    expect(normalizeComparison({ panels: [] })).toBeNull();
    expect(normalizeComparison(null)).toBeNull();
  });
  it('round-trips a backup and never includes keys', () => {
    const backup = buildBackup({ comparisons: [c], prompts: [] }, '1.0.0', new Date('2026-11-27T00:00:00Z'));
    expect(backup).toMatchObject({ format: 'duelbench.backup', schemaVersion: 1, appVersion: '1.0.0' });
    expect(JSON.stringify(backup)).not.toMatch(/key|authorization/i);
    const back = parseBackup(JSON.parse(JSON.stringify(backup)));
    expect(back.comparisons[0]).toEqual(c);
    expect(() => parseBackup({ format: 'promptvault.prompts', prompts: [] })).toThrow(/Prompts page/);
    expect(() => parseBackup({ format: 'duelbench.backup', schemaVersion: 9 })).toThrow(/schema version 9/);
    expect(() => parseBackup([])).toThrow();
  });
  it('exports Markdown with stats, labels and safe code fences', () => {
    const md = comparisonToMarkdown(c);
    expect(md).toContain('## Comparison - 2026-11-27 12:00 UTC (blind)');
    expect(md).toContain('````\nSay ``` hi\n````');
    expect(md).toContain('**Vote:** Model A - Anthropic / m1');
    expect(md).toContain('| A | Anthropic | `m1` | 300 ms | 900 ms | 10 | 3 | $0.0001 |');
    expect(md).toContain('| ~9 |');
    expect(md).toContain('_Error: Rate limit_');
    expect(comparisonsToMarkdown([c, c], '1.0.0')).toContain('# Duelbench comparisons');
  });
  it('merges and sorts', () => {
    const older = { ...c, id: 'c0', createdAt: 1 };
    expect(sortComparisons([older, c]).map((x) => x.id)).toEqual(['c1', 'c0']);
    expect(mergeById([older, c], [{ ...older, prompt: 'new' }]).find((x) => x.id === 'c0').prompt).toBe('new');
  });
});

describe('settings', () => {
  it('migrates garbage to safe defaults', () => {
    const s = migrateSettings({ theme: 'neon', contestants: 'x', custom: { baseUrl: 5, includeUsage: false }, blind: 1, apiKey: 'nope' });
    expect(s.theme).toBe('system');
    expect(s.contestants).toEqual(DEFAULT_CONTESTANTS);
    expect(s.custom).toEqual({ baseUrl: '5', label: '', includeUsage: false });
    expect(s.blind).toBe(true);
    expect('apiKey' in s).toBe(false);
    expect(migrateSettings({ contestants: [{ providerId: 'evil', model: 'x' }, { providerId: 'custom', model: 'y' }] }).contestants.map((c) => c.providerId)).toEqual([
      'anthropic',
      'custom',
    ]);
  });
  it('builds the custom provider from settings', () => {
    const s = migrateSettings({ custom: { baseUrl: 'http://localhost:11434/v1', label: 'Ollama' } });
    expect(providerFor(s, 'custom').origin).toBe('http://localhost:11434');
    expect(providerFor(s, 'openai').id).toBe('openai');
    expect(defaultModelFor(s, 'anthropic')).toBe('claude-sonnet-5-5');
    expect(defaultModelFor(s, 'custom')).toBe('');
  });
});

describe('send preview', () => {
  it('shows the real request with the key masked', () => {
    const pv = buildPreview(getProvider('openai'), { key: 'test-openai-not-real-zzzz', model: 'gpt-6.2-sol', maxTokens: 10, system: 's', prompt: 'p' });
    expect(pv.url).toBe('https://api.openai.com/v1/chat/completions');
    expect(pv.headers.authorization).toBe('Bearer ••••zzzz');
    expect(JSON.stringify(pv)).not.toContain('test-openai-not-real');
    expect(maskHeaders({ 'x-api-key': 'abcdefgh', 'content-type': 'x' })).toEqual({ 'x-api-key': '••••efgh', 'content-type': 'x' });
  });
});

describe('finalizePanel', () => {
  it('computes timing, tokens and cost for a finished panel', async () => {
    const { finalizePanel } = await import('../src/lib/arena.js');
    const out = finalizePanel(
      { slot: 'A', providerId: 'anthropic', providerLabel: 'Anthropic', model: 'm1', text: 'hello', status: 'done', startedAt: 0, firstTokenAt: 120, endedAt: 900, usage: { inputTokens: 1000, outputTokens: 100 } },
      { pricing: PRICING, system: '', prompt: 'p' }
    );
    expect(out).toMatchObject({ ttftMs: 120, totalMs: 900, inputTokens: 1000, outputTokens: 100, inputEstimated: false, costSource: 'pricing', costEstimated: false });
    expect(out.costUsd).toBeCloseTo(0.003, 9);
  });
  it('does not invent tokens or cost for an error before any output', async () => {
    const { finalizePanel } = await import('../src/lib/arena.js');
    const out = finalizePanel({ slot: 'B', providerId: 'anthropic', model: 'm1', text: '', status: 'error', error: 'Invalid key', startedAt: 0, endedAt: 50, usage: null }, { pricing: PRICING, prompt: 'p' });
    expect(out).toMatchObject({ status: 'error', inputTokens: null, outputTokens: null, costUsd: null, ttftMs: null, totalMs: 50 });
  });
});
