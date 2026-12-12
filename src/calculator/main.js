/**
 * AI API Cost Calculator (no key, no network calls except loading the
 * site's own pricing.json and the anonymous visit count).
 * The page HTML already contains a pre-rendered table (see vite.config.js);
 * this script makes it interactive.
 */
import '../styles.css';
import './calculator.css';
import { initInstallButton } from '../install.js';
import { loadPricing, estimateTokens } from '../lib/pricing.js';
import { renderRows, renderSources, DEFAULT_CALC } from '../lib/calcRender.js';
import { fetchVisits, formatVisits, CALC_COUNTER_KEY, CALC_SESSION_FLAG } from '../lib/visits.js';
import { APP_VERSION, buildIssueUrl } from '../lib/feedback.js';

initInstallButton({ appName: 'Duelbench', selector: '.header-inner' });

const $ = (id) => document.getElementById(id);
const form = $('calc-form');
const fields = { inputTokens: $('in-tokens'), outputTokens: $('out-tokens'), requestsPerDay: $('rpd') };
const providerSel = $('provider-filter');
const tbody = $('calc-body');
const status = $('calc-status');
let pricing = null;

// Read initial values from the URL (?in=&out=&rpd=) so results can be shared.
const params = new URLSearchParams(location.search);
const fromUrl = { inputTokens: params.get('in'), outputTokens: params.get('out'), requestsPerDay: params.get('rpd') };
for (const [k, el] of Object.entries(fields)) {
  const v = Number(fromUrl[k]);
  el.value = Number.isFinite(v) && v >= 0 && fromUrl[k] !== null ? String(Math.round(v)) : String(DEFAULT_CALC[k]);
}

function values() {
  const n = (el) => Math.max(0, Math.round(Number(el.value) || 0));
  return { inputTokens: n(fields.inputTokens), outputTokens: n(fields.outputTokens), requestsPerDay: n(fields.requestsPerDay) };
}

function render() {
  if (!pricing) return;
  const v = values();
  tbody.innerHTML = renderRows(pricing, v, { providerId: providerSel.value });
  status.textContent = `Showing costs for ${v.inputTokens.toLocaleString('en-US')} input + ${v.outputTokens.toLocaleString('en-US')} output tokens per request, ${v.requestsPerDay.toLocaleString('en-US')} requests per day.`;
  const q = new URLSearchParams({ in: v.inputTokens, out: v.outputTokens, rpd: v.requestsPerDay });
  history.replaceState(null, '', `${location.pathname}?${q}`);
}

form.addEventListener('input', render);
form.addEventListener('submit', (e) => {
  e.preventDefault();
  render();
});

// Paste text -> token estimate.
const paste = $('paste-text');
const estimate = $('paste-estimate');
const updateEstimate = () => {
  const n = estimateTokens(paste.value);
  estimate.textContent = `≈ ${n.toLocaleString('en-US')} tokens (${paste.value.length.toLocaleString('en-US')} characters)`;
  return n;
};
paste.addEventListener('input', updateEstimate);
$('use-as-input').addEventListener('click', () => {
  fields.inputTokens.value = String(updateEstimate());
  render();
});
$('use-as-output').addEventListener('click', () => {
  fields.outputTokens.value = String(updateEstimate());
  render();
});

loadPricing(import.meta.env.BASE_URL)
  .then((p) => {
    pricing = p;
    $('last-updated').textContent = p.lastUpdated;
    $('sources').innerHTML = renderSources(p);
    for (const prov of p.providers.filter((x) => x.models.length)) {
      const o = document.createElement('option');
      o.value = prov.id;
      o.textContent = prov.name;
      providerSel.appendChild(o);
    }
    render();
  })
  .catch((e) => {
    status.textContent = `Live prices could not be loaded (${e.message}). The table shows the prices built into this page.`;
  });

// Footer: version, feedback links, anonymous visit count (own counter key).
$('app-version').textContent = `Duelbench v${APP_VERSION}`;
$('fb-bug').href = buildIssueUrl('bug', { version: APP_VERSION });
$('fb-feature').href = buildIssueUrl('feature', { version: APP_VERSION });
fetchVisits({ key: CALC_COUNTER_KEY, flag: CALC_SESSION_FLAG }).then((n) => {
  if (n === null) return;
  const el = $('visit-count');
  el.textContent = `${formatVisits(n)} ${n === 1 ? 'visit' : 'visits'}`;
  el.hidden = false;
});
