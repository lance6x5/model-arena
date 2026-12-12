import { useId, useMemo } from 'react';
import { buildCrosstable, buildLeaderboard, formatPoints } from '../lib/arena.js';
import { BoardIcon } from './Icons.jsx';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function LeaderboardPage({ comparisons, loaded }) {
  const uid = useId();
  const rows = useMemo(() => buildLeaderboard(comparisons), [comparisons]);
  const table = useMemo(() => buildCrosstable(comparisons), [comparisons]);
  const votes = comparisons.filter((c) => c.blind && c.vote).length;
  const waiting = comparisons.filter((c) => c.blind && !c.vote).length;

  return (
    <section aria-labelledby={`${uid}-h`}>
      <div className="page-head">
        <h1 id={`${uid}-h`}>Your leaderboard</h1>
        <p className="lede">
          Standings from your own blind results, stored in this browser. A win scores 1 against every other model in that round, a draw ½
          each, a loss 0.
        </p>
      </div>
      {!loaded ? (
        <p className="muted">Loading your results…</p>
      ) : !rows.length ? (
        <div className="empty sheet">
          <BoardIcon size={40} />
          <h2>No results on the board yet</h2>
          <ol className="empty-steps">
            <li>
              Turn on <strong>Blind mode</strong> in the arena, so names stay hidden while you judge.
            </li>
            <li>Send a round to two or more models.</li>
            <li>Read the answers and record the result: a win or a draw.</li>
          </ol>
          {waiting > 0 && <p className="small">{plural(waiting, 'blind round')} in your history still need a result.</p>}
          <a className="btn primary" href="#/">
            Go to the arena
          </a>
        </div>
      ) : (
        <>
          <p className="small muted">
            {plural(votes, 'blind result')} so far
            {waiting ? `, ${plural(waiting, 'round')} without a result` : ''}. Deleting a round from History removes its result.
          </p>
          <div className="table-wrap sheet">
            <table className="data-table standings">
              <caption>Standings</caption>
              <thead>
                <tr>
                  <th scope="col" className="num">
                    #
                  </th>
                  <th scope="col">Model</th>
                  <th scope="col">Provider</th>
                  <th scope="col" className="num">
                    Played
                  </th>
                  <th scope="col" className="num">
                    Won
                  </th>
                  <th scope="col" className="num">
                    Drawn
                  </th>
                  <th scope="col" className="num">
                    Lost
                  </th>
                  <th scope="col" className="num">
                    Score
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.key} className={i === 0 ? 'leader' : undefined}>
                    <td className="num">{i + 1}</td>
                    <th scope="row">
                      <code>{r.model}</code>
                    </th>
                    <td>{r.providerLabel}</td>
                    <td className="num">{r.games}</td>
                    <td className="num">{r.wins}</td>
                    <td className="num">{r.ties}</td>
                    <td className="num">{r.losses}</td>
                    <td className="num score">
                      <span className="bar" style={{ '--w': `${Math.round(r.winRate * 100)}%` }} aria-hidden="true" />
                      {Math.round(r.winRate * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {table.players.length > 1 && (
            <div className="table-wrap sheet crosstable-wrap">
              <table className="data-table crosstable">
                <caption>
                  Crosstable
                  <span className="caption-note">Points each row model scored against each column model, head to head.</span>
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className="num">
                      #
                    </th>
                    <th scope="col">Model</th>
                    {table.players.map((p, j) => (
                      <th key={p.key} scope="col" className="num cross-col" title={p.model}>
                        <span aria-hidden="true">{j + 1}</span>
                        <span className="visually-hidden">vs {p.model}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.players.map((row, i) => (
                    <tr key={row.key}>
                      <td className="num">{i + 1}</td>
                      <th scope="row">
                        <code>{row.model}</code>
                      </th>
                      {table.players.map((col) => {
                        if (col.key === row.key)
                          return (
                            <td key={col.key} className="cross-self" aria-label="Same model">
                              <span aria-hidden="true" />
                            </td>
                          );
                        const c = table.cell(row.key, col.key);
                        const games = c ? c.wins + c.losses + c.draws : 0;
                        return (
                          <td
                            key={col.key}
                            className={`num cross-cell${c && c.points > games / 2 ? ' ahead' : ''}`}
                            title={c ? `${c.wins} won, ${c.draws} drawn, ${c.losses} lost against ${col.model}` : `Never met ${col.model}`}
                          >
                            {c ? (
                              <>
                                {formatPoints(c.points)}
                                <span className="cross-games">/{games}</span>
                                <span className="visually-hidden">{` (${c.wins} won, ${c.draws} drawn, ${c.losses} lost)`}</span>
                              </>
                            ) : (
                              <span className="muted">
                                <span aria-hidden="true">·</span>
                                <span className="visually-hidden">not played</span>
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
