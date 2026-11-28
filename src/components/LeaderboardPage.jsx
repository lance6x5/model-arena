import { useId, useMemo } from 'react';
import { buildLeaderboard } from '../lib/arena.js';

export default function LeaderboardPage({ comparisons, loaded }) {
  const uid = useId();
  const rows = useMemo(() => buildLeaderboard(comparisons), [comparisons]);
  const votes = comparisons.filter((c) => c.blind && c.vote).length;

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`}>Your leaderboard</h1>
      <p className="lede">
        Built only from your own blind votes, stored in this browser. A win gives the chosen model one win and every other model in
        that round one loss; a tie gives everyone a tie. Win rate counts a tie as half a win.
      </p>
      {!loaded ? (
        <p>Loading…</p>
      ) : !rows.length ? (
        <div className="empty panel">
          <p>
            No blind votes yet. Turn on <strong>Blind mode</strong> in the <a href="#/">arena</a>, run a round, and vote for the best
            answer.
          </p>
        </div>
      ) : (
        <>
          <p className="small muted">
            {votes} blind vote{votes === 1 ? '' : 's'} so far. Deleting a comparison from History removes its vote.
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <caption className="visually-hidden">Win/loss record per model</caption>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Model</th>
                  <th scope="col">Provider</th>
                  <th scope="col" className="num">
                    Wins
                  </th>
                  <th scope="col" className="num">
                    Losses
                  </th>
                  <th scope="col" className="num">
                    Ties
                  </th>
                  <th scope="col" className="num">
                    Win rate
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.key}>
                    <td>{i + 1}</td>
                    <th scope="row">
                      <code>{r.model}</code>
                    </th>
                    <td>{r.providerLabel}</td>
                    <td className="num">{r.wins}</td>
                    <td className="num">{r.losses}</td>
                    <td className="num">{r.ties}</td>
                    <td className="num">
                      <span className="bar" style={{ '--w': `${Math.round(r.winRate * 100)}%` }} aria-hidden="true" />
                      {Math.round(r.winRate * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
