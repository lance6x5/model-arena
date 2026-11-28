import { useId, useRef, useState } from 'react';
import ConfirmDialog from './ConfirmDialog.jsx';
import { downloadJson, readFileText } from '../lib/browser.js';
import { buildBackup, parseBackup, mergeById, sortComparisons } from '../lib/history.js';
import { replaceAll, clearAllData } from '../lib/db.js';
import { clearSettings } from '../lib/settings.js';
import { APP_VERSION } from '../lib/feedback.js';

const MAX_FILE = 20 * 1024 * 1024;

/** Export / import / reset everything Duelbench stores in this browser. */
export default function DataPage({ comparisons, prompts, setComparisons, setPrompts, onResetDone, keyStore, onKeyChange, notify }) {
  const uid = useId();
  const fileRef = useRef(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      if (file.size > MAX_FILE) throw new Error('That file is larger than 20 MB.');
      let data;
      try {
        data = JSON.parse(await readFileText(file));
      } catch {
        throw new Error('That file is not valid JSON.');
      }
      const incoming = parseBackup(data);
      const nextC = sortComparisons(mergeById(comparisons, incoming.comparisons));
      const nextP = mergeById(prompts, incoming.prompts);
      await replaceAll('comparisons', nextC);
      await replaceAll('prompts', nextP);
      setComparisons(nextC);
      setPrompts(nextP);
      notify(`Imported ${incoming.comparisons.length} comparison(s) and ${incoming.prompts.length} prompt(s)`);
    } catch (err) {
      setError(err.message || 'Import failed.');
    }
  };

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`}>Your data</h1>
      <p className="lede">
        Everything lives in this browser: {comparisons.length} saved comparison{comparisons.length === 1 ? '' : 's'} and {prompts.length}{' '}
        prompt{prompts.length === 1 ? '' : 's'}. Export a backup so nothing is trapped here. API keys are never included in exports.
      </p>

      <div className="panel">
        <h2>Export</h2>
        <p className="small muted">One JSON file with your history, votes and prompts (format <code>duelbench.backup</code>, schema 1).</p>
        <button
          type="button"
          className="btn primary"
          onClick={() => downloadJson(buildBackup({ comparisons, prompts }, APP_VERSION), `duelbench-backup-${new Date().toISOString().slice(0, 10)}.json`)}
        >
          Download backup (JSON)
        </button>
        <p className="small muted">
          Markdown export is on the <a href="#/history">History</a> page.
        </p>
      </div>

      <div className="panel">
        <h2>Import</h2>
        <p className="small muted">
          Restore a Duelbench backup. Items with the same id are replaced; everything else is kept. To import prompts from Promptvault,
          use the <a href="#/prompts">Prompts</a> page.
        </p>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          Import backup…
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} aria-label="Duelbench backup file" />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>

      <div className="panel danger-zone">
        <h2>Reset all data</h2>
        <p className="small">
          Deletes your history, votes, prompts, draft and settings from this browser, and forgets all API keys. Export first if you want
          to keep anything.
        </p>
        <button
          type="button"
          className="btn danger"
          onClick={() =>
            setConfirm({
              title: 'Reset all data?',
              message: 'This permanently deletes everything Duelbench stores in this browser, including remembered API keys.',
              requireText: 'RESET',
              onConfirm: async () => {
                await clearAllData();
                clearSettings();
                keyStore.forgetAll();
                onKeyChange();
                setComparisons([]);
                setPrompts([]);
                onResetDone();
                notify('All data deleted');
              },
            })
          }
        >
          Reset all data…
        </button>
      </div>
      {confirm && <ConfirmDialog {...confirm} danger confirmLabel="Delete everything" onClose={() => setConfirm(null)} />}
    </section>
  );
}
