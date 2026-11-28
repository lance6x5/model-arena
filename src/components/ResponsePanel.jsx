import { formatMs, formatTokens } from '../lib/arena.js';
import { formatUsd } from '../lib/pricing.js';
import { copyText } from '../lib/browser.js';

/**
 * One response column. `panel` is the saved shape (see arena.finalizePanel);
 * `running` shows the streaming state. In blind mode (hidden=true) the
 * provider, model, token counts and cost are hidden until the user votes or reveals.
 */
export default function ResponsePanel({ panel, running = false, hidden = false, onStop, notify, isWinner = false }) {
  const title = hidden ? `Model ${panel.slot}` : `${panel.slot} · ${panel.providerLabel}`;
  const costLabel =
    panel.costUsd === null
      ? 'n/a'
      : `${panel.costEstimated ? '~' : ''}${formatUsd(panel.costUsd)}${panel.costSource === 'provider' ? ' (reported)' : ''}`;
  const costTitle =
    panel.costSource === 'provider'
      ? 'Cost reported by the provider for this request.'
      : panel.costUsd === null
        ? 'No verified price for this model in pricing.json.'
        : 'Estimated from list prices in pricing.json. Verify with the provider.';

  return (
    <article className={`panel response${isWinner ? ' winner' : ''}`} aria-labelledby={`resp-${panel.slot}`} aria-busy={running || undefined}>
      <header className="response-head">
        <h3 id={`resp-${panel.slot}`}>
          {title}
          {isWinner && <span className="badge win">Your pick</span>}
        </h3>
        {!hidden && <code className="model-id">{panel.model}</code>}
        {running && (
          <button type="button" className="btn small" onClick={onStop}>
            Stop
          </button>
        )}
      </header>

      <dl className="stats">
        <div>
          <dt>First token</dt>
          <dd>{formatMs(panel.ttftMs)}</dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>{running ? 'streaming…' : formatMs(panel.totalMs)}</dd>
        </div>
        <div>
          <dt>Tokens in / out</dt>
          <dd>
            {running ? '…' : hidden ? 'hidden' : `${formatTokens(panel.inputTokens, panel.inputEstimated)} / ${formatTokens(panel.outputTokens, panel.outputEstimated)}`}
          </dd>
        </div>
        <div>
          <dt>Est. cost</dt>
          <dd title={hidden ? 'Hidden until you vote or reveal' : costTitle}>{running ? '…' : hidden ? 'hidden' : costLabel}</dd>
        </div>
      </dl>

      {panel.status === 'error' ? (
        <p className="error" role="alert">
          {panel.error}
        </p>
      ) : null}
      <div className="response-text" tabIndex={0} aria-label={`${title} response`} aria-live={running ? 'off' : undefined}>
        {panel.text || (running ? <span className="muted">Waiting for the first token…</span> : <span className="muted">(no output)</span>)}
      </div>
      {panel.status === 'stopped' && <p className="small muted">Stopped before the end.</p>}
      {!running && panel.text && (
        <button
          type="button"
          className="link-btn small"
          onClick={async () => notify?.((await copyText(panel.text)) ? 'Response copied' : 'Could not copy')}
        >
          Copy response
        </button>
      )}
    </article>
  );
}
