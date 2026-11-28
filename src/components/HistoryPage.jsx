import { useId, useMemo, useState } from 'react';
import ResponsePanel from './ResponsePanel.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { formatDate, downloadText, downloadJson } from '../lib/browser.js';
import { buildBackup, comparisonToMarkdown, comparisonsToMarkdown } from '../lib/history.js';
import { APP_VERSION } from '../lib/feedback.js';
import { formatUsd } from '../lib/pricing.js';

const stamp = () => new Date().toISOString().slice(0, 10);

function Detail({ c, onBack, onDelete, onRerun, notify }) {
  const uid = useId();
  const winner = c.vote?.winner;
  return (
    <section aria-labelledby={`${uid}-h`}>
      <button type="button" className="link-btn" onClick={onBack}>
        ← All comparisons
      </button>
      <h1 id={`${uid}-h`}>Comparison from {formatDate(c.createdAt)}</h1>
      <p className="small muted">
        {c.blind ? 'Blind round' : 'Open round'}
        {c.vote ? ` · vote: ${winner === 'tie' ? 'tie' : `Model ${winner}`}` : c.blind ? ' · no vote' : ''}
        {c.maxTokens ? ` · max ${c.maxTokens} output tokens` : ''}
      </p>
      <div className="panel">
        {c.system && (
          <>
            <h2>System prompt</h2>
            <pre className="raw">{c.system}</pre>
          </>
        )}
        <h2>Prompt</h2>
        <pre className="raw">{c.prompt}</pre>
        <div className="actions start">
          <button type="button" className="btn" onClick={() => onRerun({ title: 'Saved comparison', body: c.template || c.prompt, system: c.system })}>
            Load prompt into arena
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
      </div>
      <div className={`responses cols-${c.panels.length}`}>
        {c.panels.map((p) => (
          <ResponsePanel key={p.slot} panel={p} notify={notify} isWinner={winner === p.slot} />
        ))}
      </div>
    </section>
  );
}

export default function HistoryPage({ comparisons, loaded, onDelete, onRerun, notify }) {
  const uid = useId();
  const [openId, setOpenId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return comparisons;
    return comparisons.filter((c) => `${c.prompt}\n${c.panels.map((p) => `${p.providerLabel} ${p.model}`).join(' ')}`.toLowerCase().includes(s));
  }, [comparisons, q]);
  const open = comparisons.find((c) => c.id === openId);

  const askDelete = (c) =>
    setConfirm({
      title: 'Delete this comparison?',
      message: 'It will be removed from this browser, along with its vote on the leaderboard. This cannot be undone.',
      onConfirm: async () => {
        await onDelete(c.id);
        setOpenId(null);
        notify('Comparison deleted');
      },
    });

  return (
    <>
      {open ? (
        <Detail c={open} onBack={() => setOpenId(null)} onDelete={() => askDelete(open)} onRerun={onRerun} notify={notify} />
      ) : (
        <section aria-labelledby={`${uid}-h`}>
          <h1 id={`${uid}-h`}>History</h1>
          <p className="lede">Every round is saved in this browser (IndexedDB). Export to JSON or Markdown to keep or share it.</p>
          <div className="row wrap">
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
            <p>Loading…</p>
          ) : !comparisons.length ? (
            <div className="empty panel">
              <p>No comparisons yet. Run your first round in the <a href="#/">arena</a>.</p>
            </div>
          ) : (
            <ul className="history-list">
              {filtered.map((c) => {
                const cost = c.panels.reduce((s, p) => (p.costUsd === null ? s : s + p.costUsd), 0);
                return (
                  <li key={c.id} className="panel history-item">
                    <button type="button" className="history-open" onClick={() => setOpenId(c.id)}>
                      <span className="history-prompt">{c.prompt.slice(0, 140) || '(empty prompt)'}</span>
                      <span className="small muted">
                        {formatDate(c.createdAt)} · {c.panels.map((p) => p.model).join(' vs ')}
                        {c.blind ? ' · blind' : ''}
                        {c.vote ? ` · winner: ${c.vote.winner === 'tie' ? 'tie' : c.panels.find((p) => p.slot === c.vote.winner)?.model}` : ''}
                        {cost > 0 ? ` · ~${formatUsd(cost)}` : ''}
                      </span>
                    </button>
                  </li>
                );
              })}
              {!filtered.length && <li className="muted">No matches.</li>}
            </ul>
          )}
        </section>
      )}
      {confirm && <ConfirmDialog {...confirm} danger confirmLabel="Delete" onClose={() => setConfirm(null)} />}
    </>
  );
}
