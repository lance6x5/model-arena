import { useId, useMemo, useState } from 'react';
import ResponsePanel from './ResponsePanel.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { ArrowLeftIcon, BoardIcon, RematchIcon } from './Icons.jsx';
import { formatDate, downloadText, downloadJson } from '../lib/browser.js';
import { buildBackup, comparisonToMarkdown, comparisonsToMarkdown } from '../lib/history.js';
import { resultNotation } from '../lib/arena.js';
import { APP_VERSION } from '../lib/feedback.js';
import { formatUsd } from '../lib/pricing.js';

const stamp = () => new Date().toISOString().slice(0, 10);
const roundCost = (c) => c.panels.reduce((s, p) => (p.costUsd === null ? s : s + p.costUsd), 0);

function Detail({ c, number, onBack, onDelete, onRerun, onRematch, notify }) {
  const uid = useId();
  const winner = c.vote?.winner;
  return (
    <section aria-labelledby={`${uid}-h`}>
      <button type="button" className="btn ghost small back-btn" onClick={onBack}>
        <ArrowLeftIcon size={16} />
        All rounds
      </button>
      <div className="page-head">
        <h1 id={`${uid}-h`}>
          Round {number} <span className="notation big">{resultNotation(c)}</span>
        </h1>
        <p className="lede">
          {formatDate(c.createdAt)} · {c.blind ? 'Blind round' : 'Open round'}
          {c.vote ? ` · ${winner === 'tie' ? 'draw' : `Model ${winner} won`}` : c.blind ? ' · no result recorded' : ''}
          {c.maxTokens ? ` · max ${c.maxTokens} output tokens` : ''}
        </p>
      </div>
      <div className="sheet">
        {c.system && (
          <>
            <h2>System prompt</h2>
            <pre className="raw">{c.system}</pre>
          </>
        )}
        <h2>Prompt</h2>
        <pre className="raw">{c.prompt}</pre>
        <div className="actions start">
          <button type="button" className="btn primary" onClick={() => onRematch(c)}>
            <RematchIcon size={18} />
            Rematch
          </button>
          <button type="button" className="btn" onClick={() => onRerun({ title: 'Saved comparison', body: c.template || c.prompt, system: c.system })}>
            Load prompt only
          </button>
          <button type="button" className="btn" onClick={() => downloadText(comparisonToMarkdown(c), `duelbench-comparison-${stamp()}.md`, 'text/markdown')}>
            Export Markdown
          </button>
          <button type="button" className="btn" onClick={() => downloadJson(buildBackup({ comparisons: [c] }, APP_VERSION), `duelbench-comparison-${stamp()}.json`)}>
            Export JSON
          </button>
          <button type="button" className="btn danger" onClick={onDelete}>
            Delete
          </button>
        </div>
        <p className="small muted">Rematch loads this prompt and the same models into the arena, ready to send again.</p>
      </div>
      <div className={`responses cols-${c.panels.length}`}>
        {c.panels.map((p) => (
          <ResponsePanel key={p.slot} panel={p} notify={notify} isWinner={winner === p.slot} />
        ))}
      </div>
    </section>
  );
}

export default function HistoryPage({ comparisons, loaded, onDelete, onRerun, onRematch, notify }) {
  const uid = useId();
  const [openId, setOpenId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return comparisons;
    return comparisons.filter((c) => `${c.prompt}\n${c.panels.map((p) => `${p.providerLabel} ${p.model}`).join(' ')}`.toLowerCase().includes(s));
  }, [comparisons, q]);
  // Rounds are numbered oldest first, like moves on a scoresheet.
  const numberOf = useMemo(() => new Map(comparisons.map((c, i) => [c.id, comparisons.length - i])), [comparisons]);
  const open = comparisons.find((c) => c.id === openId);

  const askDelete = (c) =>
    setConfirm({
      title: 'Delete this round?',
      message: 'It will be removed from this browser, along with its result on the leaderboard. This cannot be undone.',
      onConfirm: async () => {
        await onDelete(c.id);
        setOpenId(null);
        notify('Round deleted');
      },
    });

  return (
    <>
      {open ? (
        <Detail
          c={open}
          number={numberOf.get(open.id)}
          onBack={() => setOpenId(null)}
          onDelete={() => askDelete(open)}
          onRerun={onRerun}
          onRematch={onRematch}
          notify={notify}
        />
      ) : (
        <section aria-labelledby={`${uid}-h`}>
          <div className="page-head">
            <h1 id={`${uid}-h`}>History</h1>
            <p className="lede">
              The scoresheet of every round you have played, kept in this browser. Open a round to read the answers again or play a rematch.
            </p>
          </div>
          <div className="toolbar">
            <div className="field grow">
              <label htmlFor={`${uid}-q`}>Search prompts and models</label>
              <input id={`${uid}-q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <button
              type="button"
              className="btn"
              disabled={!comparisons.length}
              onClick={() => downloadText(comparisonsToMarkdown(comparisons, APP_VERSION), `duelbench-history-${stamp()}.md`, 'text/markdown')}
            >
              Export all as Markdown
            </button>
            <button
              type="button"
              className="btn"
              disabled={!comparisons.length}
              onClick={() => downloadJson(buildBackup({ comparisons }, APP_VERSION), `duelbench-history-${stamp()}.json`)}
            >
              Export all as JSON
            </button>
          </div>
          {!loaded ? (
            <p className="muted">Loading your rounds…</p>
          ) : !comparisons.length ? (
            <div className="empty sheet">
              <BoardIcon size={40} />
              <h2>No rounds yet</h2>
              <p>Every round you send from the arena is written here automatically, with its answers, clocks and result.</p>
              <a className="btn primary" href="#/">
                Play your first round
              </a>
            </div>
          ) : (
            <div className="scoresheet sheet">
              <div className="scoresheet-head" aria-hidden="true">
                <span>No.</span>
                <span>Pairing and prompt</span>
                <span>Result</span>
              </div>
              <ol className="history-list" aria-label="Rounds, newest first">
                {filtered.map((c) => {
                  const cost = roundCost(c);
                  return (
                    <li key={c.id} className="history-item">
                      <button type="button" className="history-open" onClick={() => setOpenId(c.id)}>
                        <span className="move-no">{numberOf.get(c.id)}.</span>
                        <span className="history-main">
                          <span className="history-pairing">{c.panels.map((p) => p.model).join(' – ')}</span>
                          <span className="history-prompt">{c.prompt.slice(0, 140) || '(empty prompt)'}</span>
                          <span className="small muted">
                            {formatDate(c.createdAt)}
                            {c.blind ? ' · blind' : ' · open'}
                            {cost > 0 ? ` · ~${formatUsd(cost)}` : ''}
                          </span>
                        </span>
                        {c.blind || c.vote ? (
                          <span className={`notation result${c.vote ? '' : ' pending'}`}>
                            <span className="visually-hidden">{c.vote ? 'Result: ' : 'No result recorded yet: '}</span>
                            {resultNotation(c)}
                          </span>
                        ) : (
                          <span className="notation result pending">
                            <span aria-hidden="true">—</span>
                            <span className="visually-hidden">Open round, no result</span>
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
                {!filtered.length && <li className="muted no-match">No rounds match “{q}”.</li>}
              </ol>
            </div>
          )}
        </section>
      )}
      {confirm && <ConfirmDialog {...confirm} danger confirmLabel="Delete" onClose={() => setConfirm(null)} />}
    </>
  );
}
