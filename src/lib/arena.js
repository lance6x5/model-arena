/**
 * Pure arena logic: contestants, per-panel stats (timing, tokens, cost),
 * blind-mode labels, votes and the local leaderboard. No DOM, no network.
 */
import { costFor, estimateTokens, findModelPrice } from './pricing.js';

export const MIN_CONTESTANTS = 2;
export const MAX_CONTESTANTS = 4;
export const SLOT_LABELS = ['A', 'B', 'C', 'D'];

/** Clamp a contestant list to 2-4 well-formed entries. */
export function normalizeContestants(list, fallback = []) {
  const src = Array.isArray(list) ? list : [];
  const out = src
    .filter((c) => c && typeof c === 'object' && typeof c.providerId === 'string')
    .slice(0, MAX_CONTESTANTS)
    .map((c) => ({ providerId: c.providerId, model: String(c.model ?? '').trim() }));
  for (const f of fallback) {
    if (out.length >= MIN_CONTESTANTS) break;
    out.push({ ...f });
  }
  return out;
}

/** Stable key for a model in the leaderboard. */
export const modelKey = (providerId, model) => `${providerId}:${String(model || '').trim()}`;

/** Fisher-Yates shuffle of 0..n-1 (injectable random for tests). */
export function shuffledOrder(n, random = Math.random) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Timing in ms from timestamps (performance.now() values).
 * ttft = first text chunk - request start; total = end - start.
 */
export function timingFrom({ startedAt, firstTokenAt, endedAt }) {
  const ok = (v) => typeof v === 'number' && Number.isFinite(v);
  return {
    ttftMs: ok(startedAt) && ok(firstTokenAt) ? Math.max(0, Math.round(firstTokenAt - startedAt)) : null,
    totalMs: ok(startedAt) && ok(endedAt) ? Math.max(0, Math.round(endedAt - startedAt)) : null,
  };
}

/**
 * Token counts for a panel: provider-reported usage when present, otherwise a
 * labelled estimate (~4 characters per token) from the text sent / received.
 */
export function resolveUsage({ usage, system = '', prompt = '', output = '' }) {
  const hasIn = usage && Number.isFinite(usage.inputTokens);
  const hasOut = usage && Number.isFinite(usage.outputTokens);
  return {
    inputTokens: hasIn ? usage.inputTokens : estimateTokens(`${system}\n${prompt}`),
    outputTokens: hasOut ? usage.outputTokens : estimateTokens(output),
    inputEstimated: !hasIn,
    outputEstimated: !hasOut,
  };
}

/**
 * Estimated cost for a panel.
 * - OpenRouter (or any provider) that reports its own cost: that value, source "provider".
 * - Otherwise priced from pricing.json, source "pricing" (estimated if tokens were estimated).
 * - No price known: { usd: null, source: null }.
 */
export function resolveCost({ pricing, providerId, model, usage, tokens }) {
  if (usage && Number.isFinite(usage.cost)) return { usd: usage.cost, source: 'provider', estimated: false };
  const price = findModelPrice(pricing, providerId, model);
  if (!price || !tokens) return { usd: null, source: null, estimated: false };
  return {
    usd: costFor(price, tokens.inputTokens, tokens.outputTokens),
    source: 'pricing',
    estimated: Boolean(tokens.inputEstimated || tokens.outputEstimated),
  };
}

/**
 * Leaderboard from saved comparisons. Only blind-mode votes count. A win gives
 * the winner +1 win and every other model in that comparison +1 loss; a tie
 * gives everyone +1 tie. Returns rows sorted by win rate, then games.
 */
export function buildLeaderboard(comparisons = []) {
  const rows = new Map();
  const row = (p) => {
    const key = modelKey(p.providerId, p.model);
    if (!rows.has(key)) rows.set(key, { key, providerId: p.providerId, providerLabel: p.providerLabel || p.providerId, model: p.model, wins: 0, losses: 0, ties: 0 });
    return rows.get(key);
  };
  for (const c of comparisons) {
    if (!c?.blind || !c.vote || !Array.isArray(c.panels)) continue;
    const { winner } = c.vote;
    const panels = c.panels.filter((p) => p && p.providerId);
    if (winner === 'tie') {
      for (const p of panels) row(p).ties++;
      continue;
    }
    const win = panels.find((p) => p.slot === winner);
    if (!win) continue;
    for (const p of panels) {
      if (p === win) row(p).wins++;
      else row(p).losses++;
    }
  }
  return [...rows.values()]
    .map((r) => {
      const games = r.wins + r.losses + r.ties;
      return { ...r, games, winRate: games ? (r.wins + r.ties / 2) / games : 0 };
    })
    .sort((a, b) => b.winRate - a.winRate || b.games - a.games || a.key.localeCompare(b.key));
}

/** Format milliseconds for the stats line. */
export function formatMs(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)} s`;
}

export function formatTokens(n, estimated = false) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return `${estimated ? '~' : ''}${Math.round(n).toLocaleString('en-US')}`;
}

/**
 * Turn a live panel from the runner ({ slot, providerId, providerLabel, model,
 * text, status, error, startedAt, firstTokenAt, endedAt, usage }) into the
 * saved shape with timing, tokens and cost (see history.js).
 */
export function finalizePanel(p, { pricing, system = '', prompt = '' } = {}) {
  const { ttftMs, totalMs } = timingFrom(p);
  const hasOutput = Boolean(p.text);
  const tokens = resolveUsage({ usage: p.usage, system, prompt, output: p.text });
  // An error before any output costs (almost) nothing: don't invent tokens for it.
  const billable = p.status !== 'error' || hasOutput || (p.usage && Number.isFinite(p.usage.inputTokens));
  const cost = billable ? resolveCost({ pricing, providerId: p.providerId, model: p.model, usage: p.usage, tokens }) : { usd: null, source: null, estimated: false };
  return {
    slot: p.slot,
    providerId: p.providerId,
    providerLabel: p.providerLabel || p.providerId,
    model: p.model,
    text: p.text || '',
    status: p.status === 'running' ? 'done' : p.status,
    error: p.error || '',
    ttftMs,
    totalMs,
    inputTokens: billable ? tokens.inputTokens : null,
    outputTokens: billable ? tokens.outputTokens : null,
    inputEstimated: billable ? tokens.inputEstimated : false,
    outputEstimated: billable ? tokens.outputEstimated : false,
    costUsd: cost.usd,
    costSource: cost.source,
    costEstimated: cost.estimated,
  };
}

/**
 * Result of a round in chess notation: "1–0" / "0–1" for a two-model round,
 * "½–½" for a tie, "A wins" (etc.) for 3-4 models, and "*" when no result was
 * recorded (chess notation for a game without a result).
 */
export function resultNotation(c) {
  const winner = c?.vote?.winner;
  if (!winner) return '*';
  if (winner === 'tie') return '½–½';
  const slots = (c.panels || []).map((p) => p.slot);
  if (slots.length === 2 && slots.includes(winner)) return winner === slots[0] ? '1–0' : '0–1';
  return `${winner} wins`;
}

/**
 * Head-to-head crosstable from blind votes (the same votes as the leaderboard).
 * A win beats every other model in that round; a tie is a draw between every
 * pair. Returns { players, cell(rowKey, colKey) } where players follow the
 * leaderboard order and cell gives the row player's record against the column
 * player: { wins, losses, draws, points } (a draw is half a point), or null
 * when they never met.
 */
export function buildCrosstable(comparisons = []) {
  const players = buildLeaderboard(comparisons).map(({ key, model, providerLabel, providerId }) => ({ key, model, providerLabel, providerId }));
  const cells = new Map();
  const add = (a, b, field) => {
    const id = `${a}\u0000${b}`;
    if (!cells.has(id)) cells.set(id, { wins: 0, losses: 0, draws: 0, points: 0 });
    const c = cells.get(id);
    c[field]++;
    c.points = c.wins + c.draws / 2;
  };
  for (const c of comparisons) {
    if (!c?.blind || !c.vote || !Array.isArray(c.panels)) continue;
    const panels = c.panels.filter((p) => p && p.providerId);
    const keys = panels.map((p) => modelKey(p.providerId, p.model));
    if (c.vote.winner === 'tie') {
      for (let i = 0; i < keys.length; i++)
        for (let j = 0; j < keys.length; j++) if (i !== j && keys[i] !== keys[j]) add(keys[i], keys[j], 'draws');
      continue;
    }
    const w = panels.findIndex((p) => p.slot === c.vote.winner);
    if (w < 0) continue;
    keys.forEach((k, i) => {
      if (i === w || k === keys[w]) return;
      add(keys[w], k, 'wins');
      add(k, keys[w], 'losses');
    });
  }
  return { players, cell: (a, b) => cells.get(`${a}\u0000${b}`) || null };
}

/** Slot of the panel that finished fastest (total time), or null if fewer than two finished. */
export function fastestSlot(panels = []) {
  const done = panels.filter((p) => p && p.status === 'done' && Number.isFinite(p.totalMs) && p.text);
  if (done.length < 2) return null;
  return done.reduce((a, b) => (b.totalMs < a.totalMs ? b : a)).slot;
}

/** Contestants (provider + model) to replay a saved comparison, in its column order. */
export function rematchContestants(c, fallback = []) {
  return normalizeContestants((c?.panels || []).map((p) => ({ providerId: p.providerId, model: p.model })), fallback);
}

/** Chess-style points: 1.5 -> "1½", 0.5 -> "½", 2 -> "2". */
export function formatPoints(n) {
  if (!Number.isFinite(n)) return '—';
  const whole = Math.floor(n);
  const half = n - whole >= 0.5;
  if (!half) return String(whole);
  return whole ? `${whole}½` : '½';
}
