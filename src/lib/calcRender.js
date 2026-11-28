/**
 * HTML for the cost calculator table and the provider source list.
 * Used twice: at build time (vite.config.js pre-renders the default table into
 * cost-calculator/index.html so it is crawlable and works without JS) and at
 * runtime (src/calculator/main.js re-renders on input). Every value is escaped.
 */
import { calculatorRows, formatUsd, formatRate } from './pricing.js';

export const DEFAULT_CALC = { inputTokens: 1000, outputTokens: 500, requestsPerDay: 100 };

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** <tr> rows for the comparison table. */
export function renderRows(pricing, input = DEFAULT_CALC, { providerId = '' } = {}) {
  const rows = calculatorRows(pricing, input).filter((r) => !providerId || r.providerId === providerId);
  if (!rows.length) return '<tr><td colspan="7">No models match.</td></tr>';
  return rows
    .map(
      (r) =>
        `<tr><th scope="row">${esc(r.modelName)}${r.tierApplied ? ' <span class="tier" title="Long-prompt price applies">*</span>' : ''}<br><code class="model-id">${esc(r.modelId)}</code></th>` +
        `<td><a href="${esc(r.officialPricingUrl)}" rel="noopener">${esc(r.providerName)}</a></td>` +
        `<td class="num">${esc(formatRate(r.inputRate))}</td><td class="num">${esc(formatRate(r.outputRate))}</td>` +
        `<td class="num">${esc(formatUsd(r.perRequest))}</td><td class="num">${esc(formatUsd(r.perDay))}</td><td class="num"><strong>${esc(formatUsd(r.perMonth))}</strong></td></tr>`
    )
    .join('\n');
}

/** <li> items: each provider's official pricing page, verification date and notes. */
export function renderSources(pricing) {
  return (pricing?.providers || [])
    .map(
      (p) =>
        `<li><a href="${esc(p.officialPricingUrl)}" rel="noopener"><strong>${esc(p.name)}</strong> official pricing</a>` +
        ` <span class="small muted">(${p.models.length ? `${p.models.length} model${p.models.length === 1 ? '' : 's'}, checked ${esc(p.verifiedOn)}` : 'no prices listed'})</span>` +
        `${p.notes ? `<br><span class="small">${esc(p.notes)}</span>` : ''}` +
        `${p.models.filter((m) => m.tierNote).map((m) => `<br><span class="small">* ${esc(m.name)}: ${esc(m.tierNote)}</span>`).join('')}</li>`
    )
    .join('\n');
}
