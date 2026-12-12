import { useEffect, useState } from 'react';
import { formatMs, formatTokens } from '../lib/arena.js';
import { formatUsd } from '../lib/pricing.js';
import { copyText } from '../lib/browser.js';
import { CopyIcon, KingIcon, StopIcon } from './Icons.jsx';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Re-render about ten times a second while `active`, so the chess clocks tick. */
function useTick(active) {
  const [, setT] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    const id = setInterval(() => setT((t) => t + 1), 100);
    return () => clearInterval(id);
  }, [active]);
}

/** Clock reading in seconds with tenths, the way a digital chess clock shows it. */
function clockText(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  return ms < 60000 ? `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)}s` : formatMs(ms);
}

const STATUS = {
  waiting: 'Thinking',
  streaming: 'Answering',
  done: 'Finished',
  stopped: 'Stopped',
  error: 'Error',
};

/**
 * One contestant's answer. `panel` is the saved shape (see arena.finalizePanel).
 * While `running`, `live` ({ startedAt, firstTokenAt }) drives the ticking clocks.
 * In blind mode (hidden=true) the provider, model, token counts and cost are
 * hidden until the user records a result or reveals.
 */
export default function ResponsePanel({ panel, running = false, live = null, hidden = false, onStop, notify, isWinner = false, isFastest = false }) {
  useTick(running && Boolean(live));
  const title = hidden ? `Model ${panel.slot}` : panel.providerLabel;
  const t = live && running ? now() : null;
  const firstMove = running && live ? (live.firstTokenAt ? live.firstTokenAt - live.startedAt : t - live.startedAt) : panel.ttftMs;
  const clock = running && live ? t - live.startedAt : panel.totalMs;
  const phase = running ? (panel.text ? 'streaming' : 'waiting') : panel.status;
  const firstMoveDone = !running || Boolean(live?.firstTokenAt);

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
    <article
      className={`response${isWinner ? ' winner' : ''}${running ? ' is-running' : ''}`}
      aria-labelledby={`resp-${panel.slot}`}
      aria-busy={running || undefined}
    >
      <header className="response-head">
        <span className="seat" aria-hidden="true">
          {panel.slot}
        </span>
        <div className="response-title">
          <h3 id={`resp-${panel.slot}`}>
            <span className="visually-hidden">{hidden ? '' : `${panel.slot} · `}</span>
            {title}
          </h3>
          {hidden ? <span className="small muted">Name hidden until you record a result</span> : <code className="model-id">{panel.model}</code>}
        </div>
        {isWinner && (
          <span className="check-mark">
            <KingIcon size={18} />
            Winner
          </span>
        )}
        {running && (
          <button type="button" className="btn small" onClick={onStop}>
            <StopIcon size={16} />
            Stop
          </button>
        )}
      </header>

      <div className={`chess-clock phase-${phase}`} role="group" aria-label={`Clock for ${title}`}>
        <div className={`clock-face${running && !firstMoveDone ? ' active' : ''}`}>
          <span className="clock-label">First token</span>
          <span className="clock-time">{clockText(firstMove)}</span>
        </div>
        <div className={`clock-face${running && firstMoveDone ? ' active' : ''}`}>
          <span className="clock-label">Total</span>
          <span className="clock-time">{clockText(clock)}</span>
        </div>
        <p className="clock-status small" aria-live={running ? 'off' : undefined}>
          {STATUS[phase] || 'Finished'}
          {isFastest && !running && <span className="fastest"> · fastest</span>}
        </p>
      </div>

      <dl className="stats">
        <div>
          <dt>Tokens in / out</dt>
          <dd>
            {running ? '…' : hidden ? 'hidden' : `${formatTokens(panel.inputTokens, panel.inputEstimated)} / ${formatTokens(panel.outputTokens, panel.outputEstimated)}`}
          </dd>
        </div>
        <div>
          <dt>Est. cost</dt>
          <dd title={hidden ? 'Hidden until you record a result or reveal' : costTitle}>{running ? '…' : hidden ? 'hidden' : costLabel}</dd>
        </div>
      </dl>

      {panel.status === 'error' ? (
        <p className="error" role="alert">
          {panel.error}
        </p>
      ) : null}
      <div className="response-text" tabIndex={0} aria-label={`${title} response`}>
        {panel.text || (running ? <span className="muted">Waiting for the first token…</span> : <span className="muted">(no output)</span>)}
      </div>
      {panel.status === 'stopped' && <p className="small muted">Stopped before the end.</p>}
      {!running && panel.text && (
        <button
          type="button"
          className="btn ghost small copy-btn"
          onClick={async () => notify?.((await copyText(panel.text)) ? 'Response copied' : 'Could not copy')}
        >
          <CopyIcon size={16} />
          Copy response
        </button>
      )}
    </article>
  );
}
