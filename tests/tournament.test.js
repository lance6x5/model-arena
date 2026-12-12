import { describe, it, expect } from 'vitest';
import { resultNotation, buildCrosstable, fastestSlot, rematchContestants, formatPoints, modelKey } from '../src/lib/arena.js';

const panel = (slot, providerId, model, extra = {}) => ({ slot, providerId, providerLabel: providerId, model, text: 'x', status: 'done', totalMs: 1000, ...extra });
const round = (panels, winner, blind = true) => ({ blind, panels, vote: winner ? { winner, at: 1 } : null });

describe('result notation', () => {
  it('uses chess notation for two-model rounds', () => {
    const two = [panel('A', 'openai', 'a'), panel('B', 'anthropic', 'b')];
    expect(resultNotation(round(two, 'A'))).toBe('1–0');
    expect(resultNotation(round(two, 'B'))).toBe('0–1');
    expect(resultNotation(round(two, 'tie'))).toBe('½–½');
    expect(resultNotation(round(two, null))).toBe('*');
  });
  it('names the winner when more than two models played', () => {
    const three = [panel('A', 'openai', 'a'), panel('B', 'anthropic', 'b'), panel('C', 'gemini', 'c')];
    expect(resultNotation(round(three, 'C'))).toBe('C wins');
  });
});

describe('crosstable', () => {
  const a = modelKey('openai', 'a');
  const b = modelKey('anthropic', 'b');
  const c = modelKey('gemini', 'c');
  const rounds = [
    round([panel('A', 'openai', 'a'), panel('B', 'anthropic', 'b')], 'A'),
    round([panel('A', 'anthropic', 'b'), panel('B', 'openai', 'a')], 'tie'),
    round([panel('A', 'openai', 'a'), panel('B', 'anthropic', 'b'), panel('C', 'gemini', 'c')], 'C'),
    round([panel('A', 'openai', 'a'), panel('B', 'gemini', 'c')], 'A', false), // open round: ignored
  ];
  it('records each pairing from the row player point of view', () => {
    const t = buildCrosstable(rounds);
    expect(t.cell(a, b)).toEqual({ wins: 1, losses: 0, draws: 1, points: 1.5 });
    expect(t.cell(b, a)).toEqual({ wins: 0, losses: 1, draws: 1, points: 0.5 });
    expect(t.cell(c, a)).toEqual({ wins: 1, losses: 0, draws: 0, points: 1 });
    expect(t.cell(a, c)).toEqual({ wins: 0, losses: 1, draws: 0, points: 0 });
  });
  it('lists players in leaderboard order and returns null for pairs that never met', () => {
    const t = buildCrosstable([round([panel('A', 'openai', 'a'), panel('B', 'anthropic', 'b')], 'B')]);
    expect(t.players.map((p) => p.key)).toEqual([b, a]);
    expect(t.cell(b, c)).toBe(null);
    expect(buildCrosstable([]).players).toEqual([]);
  });
});

describe('fastest, rematch, points', () => {
  it('finds the fastest finished panel', () => {
    expect(fastestSlot([panel('A', 'x', 'a', { totalMs: 900 }), panel('B', 'y', 'b', { totalMs: 700 })])).toBe('B');
    expect(fastestSlot([panel('A', 'x', 'a'), panel('B', 'y', 'b', { status: 'error', text: '' })])).toBe(null);
  });
  it('rebuilds the contestants of a saved round', () => {
    expect(rematchContestants({ panels: [panel('A', 'openai', 'gpt-x'), panel('B', 'anthropic', 'claude-y')] })).toEqual([
      { providerId: 'openai', model: 'gpt-x' },
      { providerId: 'anthropic', model: 'claude-y' },
    ]);
  });
  it('formats chess points', () => {
    expect([0, 0.5, 1, 1.5, 3].map(formatPoints)).toEqual(['0', '½', '1', '1½', '3']);
  });
});
