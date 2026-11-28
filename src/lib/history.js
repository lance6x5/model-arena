/**
 * Saved comparisons, imported prompts, and the JSON / Markdown export and
 * import formats. Pure functions; storage lives in db.js.
 *
 * Backup file format (schemaVersion 1):
 * {
 *   "format": "duelbench.backup", "schemaVersion": 1, "appVersion": "1.0.0",
 *   "exportedAt": "ISO date",
 *   "comparisons": [ Comparison ], "prompts": [ SavedPrompt ]
 * }
 * Comparison: { id, createdAt, system, prompt, template, variables, blind, maxTokens,
 *   panels: [ { slot, providerId, providerLabel, model, text, status, error,
 *               ttftMs, totalMs, inputTokens, outputTokens, inputEstimated,
 *               outputEstimated, costUsd, costSource, costEstimated } ],
 *   vote: { winner: "A".."D" | "tie", at } | null }
 * API keys are never part of a comparison or an export.
 */
import { newId } from './id.js';
import { SLOT_LABELS, formatMs, formatTokens } from './arena.js';
import { formatUsd } from './pricing.js';

export const BACKUP_FORMAT = 'duelbench.backup';
export const BACKUP_SCHEMA = 1;
export const PROMPTVAULT_FORMAT = 'promptvault.prompts';
export const PROMPTVAULT_SCHEMA = 1;
const MAX_TEXT = 200_000;

const str = (v, max = MAX_TEXT) => String(v ?? '').slice(0, max);
const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);

export function normalizePanel(p, i = 0) {
  const slot = SLOT_LABELS.includes(p?.slot) ? p.slot : SLOT_LABELS[i] || 'A';
  return {
    slot,
    providerId: str(p?.providerId, 40),
    providerLabel: str(p?.providerLabel, 80),
    model: str(p?.model, 200),
    text: str(p?.text),
    status: ['done', 'stopped', 'error'].includes(p?.status) ? p.status : 'done',
    error: str(p?.error, 500),
    ttftMs: num(p?.ttftMs),
    totalMs: num(p?.totalMs),
    inputTokens: num(p?.inputTokens),
    outputTokens: num(p?.outputTokens),
    inputEstimated: Boolean(p?.inputEstimated),
    outputEstimated: Boolean(p?.outputEstimated),
    costUsd: num(p?.costUsd),
    costSource: ['pricing', 'provider'].includes(p?.costSource) ? p.costSource : null,
    costEstimated: Boolean(p?.costEstimated),
  };
}

export function normalizeComparison(c) {
  if (!c || typeof c !== 'object' || !Array.isArray(c.panels)) return null;
  const panels = c.panels.slice(0, SLOT_LABELS.length).map(normalizePanel);
  if (!panels.length) return null;
  const winner = c.vote?.winner;
  const validWinner = winner === 'tie' || panels.some((p) => p.slot === winner);
  const vars = c.variables && typeof c.variables === 'object' && !Array.isArray(c.variables) ? c.variables : {};
  return {
    id: typeof c.id === 'string' && c.id ? c.id.slice(0, 80) : newId('c'),
    createdAt: num(c.createdAt) ?? Date.now(),
    system: str(c.system),
    prompt: str(c.prompt),
    template: str(c.template),
    variables: Object.fromEntries(Object.entries(vars).slice(0, 50).map(([k, v]) => [str(k, 80), str(v, 5000)])),
    blind: Boolean(c.blind),
    maxTokens: num(c.maxTokens),
    panels,
    vote: validWinner ? { winner, at: num(c.vote.at) ?? Date.now() } : null,
  };
}

export function sortComparisons(list) {
  return [...list].sort((a, b) => b.createdAt - a.createdAt);
}

/** Saved prompt (imported from Promptvault or saved from the arena). */
export function normalizeSavedPrompt(p) {
  if (!p || typeof p !== 'object') return null;
  const body = str(p.body);
  const title = str(p.title, 200).trim() || body.split('\n')[0].slice(0, 60).trim();
  if (!body.trim()) return null;
  return {
    id: typeof p.id === 'string' && p.id ? p.id.slice(0, 80) : newId('p'),
    title: title || 'Untitled prompt',
    body,
    system: str(p.system),
    tags: Array.isArray(p.tags) ? p.tags.filter((t) => typeof t === 'string').slice(0, 20).map((t) => t.slice(0, 40)) : [],
    category: str(p.category, 80),
    notes: str(p.notes, 2000),
    source: p.source === 'promptvault' ? 'promptvault' : str(p.source, 20) || 'duelbench',
    importedAt: num(p.importedAt) ?? Date.now(),
  };
}

/**
 * Parse a Promptvault export ({ format: "promptvault.prompts", schemaVersion: 1,
 * prompts: [...] }) or a bare array of prompts. Throws a friendly Error.
 */
export function parsePromptvaultExport(data, now = Date.now()) {
  let list;
  if (Array.isArray(data)) list = data;
  else if (data && typeof data === 'object' && Array.isArray(data.prompts)) {
    if (data.format && data.format !== PROMPTVAULT_FORMAT) {
      throw new Error(`This file is not a Promptvault export (format "${String(data.format).slice(0, 40)}").`);
    }
    if (Number(data.schemaVersion) > PROMPTVAULT_SCHEMA) {
      throw new Error(`This Promptvault export uses schema version ${data.schemaVersion}; Duelbench supports up to ${PROMPTVAULT_SCHEMA}.`);
    }
    list = data.prompts;
  } else {
    throw new Error('Unrecognised file: expected a Promptvault JSON export with a "prompts" array.');
  }
  return list
    .map((p) => (p && typeof p === 'object' ? normalizeSavedPrompt({ ...p, system: '', source: 'promptvault', importedAt: now }) : null))
    .filter(Boolean);
}

const contentKey = (p) => `${p.title.trim().toLowerCase()}\u0001${p.body.trim()}`;

/** Merge incoming prompts: skip duplicates (same id or same title + body). */
export function mergePrompts(existing, incoming) {
  const ids = new Set(existing.map((p) => p.id));
  const keys = new Set(existing.map(contentKey));
  const added = [];
  let skipped = 0;
  for (const p of incoming) {
    if (ids.has(p.id) || keys.has(contentKey(p))) {
      skipped++;
      continue;
    }
    ids.add(p.id);
    keys.add(contentKey(p));
    added.push(p);
  }
  return { added, skipped };
}

export function buildBackup({ comparisons = [], prompts = [] }, appVersion, now = new Date()) {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA,
    appVersion,
    exportedAt: now.toISOString(),
    comparisons,
    prompts,
  };
}

/** Parse a Duelbench backup. Returns { comparisons, prompts } (normalised). */
export function parseBackup(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Unrecognised file: expected a Duelbench backup.');
  if (data.format === PROMPTVAULT_FORMAT) throw new Error('This is a Promptvault prompt export. Import it from the Prompts page instead.');
  if (data.format !== BACKUP_FORMAT) throw new Error('This file is not a Duelbench backup.');
  if (Number(data.schemaVersion) > BACKUP_SCHEMA) {
    throw new Error(`This backup uses schema version ${data.schemaVersion}; this app supports up to ${BACKUP_SCHEMA}. Please update the app.`);
  }
  const comparisons = (Array.isArray(data.comparisons) ? data.comparisons : []).map(normalizeComparison).filter(Boolean);
  const prompts = (Array.isArray(data.prompts) ? data.prompts : []).map(normalizeSavedPrompt).filter(Boolean);
  return { comparisons, prompts };
}

/** Merge backup items into existing ones by id (incoming wins). */
export function mergeById(existing, incoming) {
  const map = new Map(existing.map((x) => [x.id, x]));
  for (const x of incoming) map.set(x.id, x);
  return [...map.values()];
}

const fence = (text) => {
  const t = String(text || '');
  const ticks = (t.match(/`{3,}/g) || []).reduce((m, s) => Math.max(m, s.length + 1), 3);
  const f = '`'.repeat(ticks);
  return `${f}\n${t}\n${f}`;
};

/** Markdown for one comparison. */
export function comparisonToMarkdown(c) {
  const lines = [];
  const date = new Date(c.createdAt).toISOString().replace('T', ' ').slice(0, 16);
  lines.push(`## Comparison - ${date} UTC${c.blind ? ' (blind)' : ''}`, '');
  if (c.system) lines.push('**System prompt**', '', fence(c.system), '');
  lines.push('**Prompt**', '', fence(c.prompt), '');
  if (c.vote) {
    const w = c.vote.winner === 'tie' ? 'Tie' : c.panels.find((p) => p.slot === c.vote.winner);
    lines.push(`**Vote:** ${w === 'Tie' ? 'Tie' : `Model ${w.slot} - ${w.providerLabel || w.providerId} / ${w.model}`}`, '');
  }
  lines.push('| Slot | Provider | Model | Time to first token | Total time | Input tokens | Output tokens | Est. cost |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const p of c.panels) {
    const cost = p.costUsd === null ? 'n/a' : `${formatUsd(p.costUsd)}${p.costSource === 'provider' ? ' (reported)' : p.costEstimated ? ' (est.)' : ''}`;
    lines.push(
      `| ${p.slot} | ${p.providerLabel || p.providerId} | \`${p.model}\` | ${formatMs(p.ttftMs)} | ${formatMs(p.totalMs)} | ${formatTokens(p.inputTokens, p.inputEstimated)} | ${formatTokens(p.outputTokens, p.outputEstimated)} | ${cost} |`
    );
  }
  lines.push('');
  for (const p of c.panels) {
    lines.push(`### Model ${p.slot}: ${p.providerLabel || p.providerId} / ${p.model}`, '');
    if (p.status === 'error') lines.push(`_Error: ${p.error}_`, '');
    else if (p.status === 'stopped') lines.push('_Stopped before the end._', '');
    lines.push(p.text || '_(no output)_', '');
  }
  lines.push('_~ = estimated (about 4 characters per token). Costs are estimates from list prices; verify with the provider._', '');
  return lines.join('\n');
}

export function comparisonsToMarkdown(list, appVersion = '') {
  const head = `# Duelbench comparisons\n\nExported ${new Date().toISOString().slice(0, 10)}${appVersion ? ` from Duelbench v${appVersion}` : ''}.\n\n`;
  return head + list.map(comparisonToMarkdown).join('\n---\n\n');
}
