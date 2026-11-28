import { useId, useMemo, useState } from 'react';
import { useArenaRun } from '../hooks.js';
import ContestantPicker from './ContestantPicker.jsx';
import ResponsePanel from './ResponsePanel.jsx';
import SendPreviewDialog from './SendPreviewDialog.jsx';
import { extractVariables, fillTemplate, humanizeVariable } from '../lib/template.js';
import { MAX_CONTESTANTS, MIN_CONTESTANTS, SLOT_LABELS, finalizePanel, shuffledOrder } from '../lib/arena.js';
import { providerFor, defaultModelFor } from '../lib/settings.js';
import { CUSTOM_ID, KEY_NOTICE, MAX_TOKENS_LIMIT } from '../lib/providers/index.js';
import { isOriginAllowed, currentBuildMode, OPEN_BUILD_PATH } from '../lib/csp.js';
import { newId } from '../lib/id.js';
import { formatUsd } from '../lib/pricing.js';

/** Problems that block sending, one message per contestant. */
function checkEntries(entries, mode) {
  const problems = [];
  entries.forEach((e, i) => {
    const n = `Contestant ${i + 1}`;
    if (!e.model) problems.push(`${n}: choose or type a model id.`);
    if (e.provider.needsKey && !e.key) problems.push(`${n}: add your ${e.provider.shortLabel} key in Keys & settings.`);
    if (e.provider.id === CUSTOM_ID) {
      if (!e.provider.valid) problems.push(`${n}: set up the custom endpoint in Keys & settings (${e.provider.validationError})`);
      else if (!isOriginAllowed(e.provider.origin, mode)) {
        problems.push(
          `${n}: this page's security policy blocks ${e.provider.origin}. Use the open build (${OPEN_BUILD_PATH}) for remote custom endpoints — see Keys & settings.`
        );
      }
    }
  });
  return problems;
}

export default function ArenaPage({ draft, setDraft, settings, onSettingsChange, keyStore, pricing, pricingError, onSaveComparison, onSavePrompt, notify }) {
  const uid = useId();
  const { panels, running, run, stop, stopAll, reset } = useArenaRun();
  const [preview, setPreview] = useState(null); // { entries, system, prompt }
  const [problems, setProblems] = useState([]);
  const [result, setResult] = useState(null); // saved comparison for the current run
  const [revealed, setRevealed] = useState(true);
  const [runCtx, setRunCtx] = useState({ system: '', prompt: '' });
  const [runBlind, setRunBlind] = useState(false);
  const mode = currentBuildMode();

  const variables = useMemo(() => extractVariables(`${draft.system}\n${draft.prompt}`), [draft.system, draft.prompt]);
  const filledSystem = fillTemplate(draft.system, draft.values);
  const filledPrompt = fillTemplate(draft.prompt, draft.values);
  const unfilled = variables.filter((v) => !String(draft.values?.[v] ?? '').trim());
  const contestants = settings.contestants;

  const setContestant = (i, patch) =>
    onSettingsChange((s) => ({ contestants: s.contestants.map((c, j) => (j === i ? { ...c, ...patch } : c)) }));
  const addContestant = () =>
    onSettingsChange((s) => {
      const used = new Set(s.contestants.map((c) => c.providerId));
      const providerId = ['anthropic', 'openai', 'gemini', 'openrouter'].find((id) => !used.has(id)) || 'anthropic';
      return { contestants: [...s.contestants, { providerId, model: defaultModelFor(s, providerId) }].slice(0, MAX_CONTESTANTS) };
    });
  const removeContestant = (i) => onSettingsChange((s) => ({ contestants: s.contestants.filter((_, j) => j !== i) }));
  const onFetched = (providerId, list) => {
    onSettingsChange((s) => ({ fetchedModels: { ...s.fetchedModels, [providerId]: list } }));
    notify(`Loaded ${list.length} model${list.length === 1 ? '' : 's'}`);
  };

  const buildEntries = () =>
    contestants.map((c) => {
      const provider = providerFor(settings, c.providerId);
      return { provider, model: String(c.model || '').trim(), key: keyStore.get(provider.id) || '' };
    });

  const openPreview = (e) => {
    e.preventDefault();
    if (!filledPrompt.trim()) {
      setProblems(['Write a prompt first.']);
      return;
    }
    const entries = buildEntries();
    const p = checkEntries(entries, mode);
    setProblems(p);
    if (!p.length) setPreview({ entries, system: filledSystem.trim(), prompt: filledPrompt });
  };

  const send = async () => {
    const { entries, system, prompt } = preview;
    setPreview(null);
    setResult(null);
    setRunCtx({ system, prompt });
    const blind = settings.blind;
    const order = blind ? shuffledOrder(entries.length) : entries.map((_, i) => i);
    const ordered = order.map((idx, pos) => ({ ...entries[idx], slot: SLOT_LABELS[pos] }));
    setRevealed(!blind);
    setRunBlind(blind);
    const maxTokens = settings.maxTokens;
    const final = await run(ordered, { system, prompt, maxTokens });
    if (!final) return; // superseded by a newer run
    const comparison = {
      id: newId('c'),
      createdAt: Date.now(),
      system,
      prompt,
      template: draft.prompt !== prompt ? draft.prompt : '',
      variables: variables.length ? Object.fromEntries(variables.map((v) => [v, String(draft.values?.[v] ?? '')])) : {},
      blind,
      maxTokens: Number(maxTokens) || null,
      panels: final.map((p) => finalizePanel(p, { pricing, system, prompt })),
      vote: null,
    };
    setResult(comparison);
    if (await onSaveComparison(comparison)) notify(blind ? 'Saved to history. Now vote for the best answer.' : 'Comparison saved to history');
  };

  const vote = async (winner) => {
    if (!result) return;
    const next = { ...result, vote: { winner, at: Date.now() } };
    setResult(next);
    setRevealed(true);
    await onSaveComparison(next);
    notify(winner === 'tie' ? 'Recorded a tie. Names revealed.' : `Vote recorded for Model ${winner}. Names revealed.`);
  };

  const shownPanels = result ? result.panels : panels.map((p) => finalizePanel(p, { pricing, system: runCtx.system, prompt: runCtx.prompt }));
  const blindActive = runBlind && !revealed;
  const totalCost = result?.panels.reduce((s, p) => (p.costUsd === null ? s : s + p.costUsd), 0);

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`}>Model arena</h1>
      <p className="lede">
        Send one prompt to 2–4 models side by side and compare answers, speed, tokens and cost. Bring your own API keys; nothing
        is sent until you check the request and press Send.
      </p>

      <form className="panel" onSubmit={openPreview} aria-label="Prompt and contestants">
        <div className="field">
          <label htmlFor={`${uid}-sys`}>
            System prompt <span className="muted small">(optional)</span>
          </label>
          <textarea
            id={`${uid}-sys`}
            rows={2}
            value={draft.system}
            onChange={(e) => setDraft((d) => ({ ...d, system: e.target.value }))}
            placeholder="e.g. You are a concise assistant."
          />
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor={`${uid}-prompt`}>Prompt</label>
            <span className="small">
              <a href="#/prompts">Import from Promptvault</a>
              {' · '}
              <button
                type="button"
                className="link-btn small"
                disabled={!draft.prompt.trim()}
                onClick={() =>
                  onSavePrompt({
                    id: newId('p'),
                    title: draft.prompt.split('\n')[0].slice(0, 60),
                    body: draft.prompt,
                    system: draft.system,
                    tags: [],
                    category: '',
                    notes: '',
                    source: 'duelbench',
                    importedAt: Date.now(),
                  })
                }
              >
                Save prompt
              </button>
            </span>
          </div>
          <textarea
            id={`${uid}-prompt`}
            rows={6}
            required
            value={draft.prompt}
            onChange={(e) => setDraft((d) => ({ ...d, prompt: e.target.value }))}
            placeholder="Ask anything. Use {{variables}} for parts you want to fill in, e.g. Summarise {{text}} for {{audience}}."
            aria-describedby={`${uid}-vars-hint`}
          />
          <p id={`${uid}-vars-hint`} className="small muted">
            Tip: <code>{'{{name}}'}</code> creates a fill-in field below.
          </p>
        </div>

        {variables.length > 0 && (
          <fieldset className="variables">
            <legend>Variables</legend>
            <div className="grid-2">
              {variables.map((v) => (
                <div className="field" key={v}>
                  <label htmlFor={`${uid}-var-${v}`}>{humanizeVariable(v)}</label>
                  <textarea
                    id={`${uid}-var-${v}`}
                    rows={1}
                    value={draft.values?.[v] ?? ''}
                    onChange={(e) => setDraft((d) => ({ ...d, values: { ...d.values, [v]: e.target.value } }))}
                  />
                </div>
              ))}
            </div>
          </fieldset>
        )}

        <h2 className="section-title">Contestants</h2>
        <div className="contestants">
          {contestants.map((c, i) => (
            <ContestantPicker
              key={i}
              index={i}
              contestant={c}
              settings={settings}
              onChange={(patch) => setContestant(i, patch)}
              onRemove={() => removeContestant(i)}
              canRemove={contestants.length > MIN_CONTESTANTS}
              getKey={(id) => keyStore.get(id)}
              onFetched={onFetched}
              disabled={running}
            />
          ))}
        </div>
        <div className="row wrap">
          <button type="button" className="btn" onClick={addContestant} disabled={running || contestants.length >= MAX_CONTESTANTS}>
            Add contestant
          </button>
          <div className="field inline">
            <label htmlFor={`${uid}-max`}>Max output tokens</label>
            <input
              id={`${uid}-max`}
              type="number"
              min="1"
              max={MAX_TOKENS_LIMIT}
              inputMode="numeric"
              value={settings.maxTokens}
              onChange={(e) => onSettingsChange({ maxTokens: e.target.value === '' ? '' : Number(e.target.value) })}
            />
          </div>
          <label className="check">
            <input type="checkbox" checked={settings.blind} onChange={(e) => onSettingsChange({ blind: e.target.checked })} /> Blind mode
            <span className="small muted"> (hide names until you vote)</span>
          </label>
        </div>

        <p className="notice small" role="note">
          {KEY_NOTICE} <a href="#/settings">Manage keys</a>.
        </p>
        {problems.length > 0 && (
          <ul className="error-list" role="alert">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        <div className="actions start">
          <button type="submit" className="btn primary" disabled={running}>
            Preview &amp; send
          </button>
          {running && (
            <button type="button" className="btn danger" onClick={stopAll}>
              Stop all
            </button>
          )}
          {!running && shownPanels.length > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                reset();
                setResult(null);
              }}
            >
              Clear results
            </button>
          )}
        </div>
      </form>

      {shownPanels.length > 0 && (
        <section aria-labelledby={`${uid}-res`} className="results">
          <div className="results-head">
            <h2 id={`${uid}-res`}>Responses</h2>
            {result && !blindActive && totalCost > 0 && (
              <p className="small muted">Estimated total for this round: {formatUsd(totalCost)}</p>
            )}
          </div>
          {pricingError && <p className="warning small">Prices could not be loaded ({pricingError}); costs show as n/a.</p>}
          <div className={`responses cols-${shownPanels.length}`}>
            {shownPanels.map((p, i) => (
              <ResponsePanel
                key={`${p.slot}-${i}`}
                panel={p}
                running={!result && panels[i]?.status === 'running'}
                hidden={blindActive}
                onStop={() => stop(i)}
                notify={notify}
                isWinner={result?.vote?.winner === p.slot}
              />
            ))}
          </div>

          {result?.blind && !result.vote && (
            <div className="panel vote" role="group" aria-labelledby={`${uid}-vote`}>
              <h3 id={`${uid}-vote`}>Which answer is best?</h3>
              <div className="row wrap">
                {result.panels.map((p) => (
                  <button key={p.slot} type="button" className="btn primary" onClick={() => vote(p.slot)}>
                    Model {p.slot} wins
                  </button>
                ))}
                <button type="button" className="btn" onClick={() => vote('tie')}>
                  Tie
                </button>
                {blindActive && (
                  <button type="button" className="link-btn" onClick={() => setRevealed(true)}>
                    Reveal without voting
                  </button>
                )}
              </div>
              <p className="small muted">Votes count toward your local leaderboard. Only blind votes count.</p>
            </div>
          )}
          {result && (
            <p className="small muted">
              {result.panels.some((p) => p.inputEstimated || p.outputEstimated)
                ? '~ = estimated (about 4 characters per token) because the provider did not report usage. '
                : ''}
              Costs are estimates from list prices{pricing ? ` last updated ${pricing.lastUpdated}` : ''}; verify with the provider.{' '}
              <a href={`${import.meta.env.BASE_URL}cost-calculator/`}>How prices are calculated</a>
            </p>
          )}
        </section>
      )}

      {preview && (
        <SendPreviewDialog
          entries={preview.entries}
          system={preview.system}
          prompt={preview.prompt}
          maxTokens={settings.maxTokens}
          blind={settings.blind}
          unfilled={unfilled}
          onSend={send}
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  );
}
