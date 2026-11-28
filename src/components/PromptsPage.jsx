import { useId, useMemo, useRef, useState } from 'react';
import ConfirmDialog from './ConfirmDialog.jsx';
import { readFileText } from '../lib/browser.js';
import { parsePromptvaultExport, mergePrompts } from '../lib/history.js';
import { extractVariables } from '../lib/template.js';

const MAX_FILE = 10 * 1024 * 1024;

/** Prompts imported from Promptvault (JSON export) or saved from the arena. */
export default function PromptsPage({ prompts, onSave, onDelete, onUse, notify }) {
  const uid = useId();
  const fileRef = useRef(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = [...prompts].sort((a, b) => a.title.localeCompare(b.title));
    if (!s) return list;
    return list.filter((p) => `${p.title}\n${p.body}\n${p.tags.join(' ')}\n${p.category}`.toLowerCase().includes(s));
  }, [prompts, q]);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      if (file.size > MAX_FILE) throw new Error('That file is larger than 10 MB.');
      let data;
      try {
        data = JSON.parse(await readFileText(file));
      } catch {
        throw new Error('That file is not valid JSON.');
      }
      const incoming = parsePromptvaultExport(data);
      if (!incoming.length) throw new Error('No prompts with text were found in that file.');
      const { added, skipped } = mergePrompts(prompts, incoming);
      await onSave(added);
      notify(`Imported ${added.length} prompt${added.length === 1 ? '' : 's'}${skipped ? `, skipped ${skipped} duplicate${skipped === 1 ? '' : 's'}` : ''}`);
    } catch (err) {
      setError(err.message || 'Import failed.');
    }
  };

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`}>Prompts</h1>
      <p className="lede">
        Import prompts from a{' '}
        <a href="https://lance6x5.github.io/prompt-library/" target="_blank" rel="noopener noreferrer">
          Promptvault
        </a>{' '}
        JSON export (in Promptvault: Import / Export → Export all), then send any of them to the arena. <code>{'{{variables}}'}</code> become
        fill-in fields. The file is read in your browser and never uploaded.
      </p>
      <div className="row wrap">
        <button type="button" className="btn primary" onClick={() => fileRef.current?.click()}>
          Import Promptvault JSON…
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} aria-label="Promptvault JSON export file" />
        <div className="field grow">
          <label htmlFor={`${uid}-q`}>Search prompts</label>
          <input id={`${uid}-q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!prompts.length ? (
        <div className="empty panel">
          <p>No prompts yet. Import a Promptvault export, or use “Save prompt” in the arena.</p>
        </div>
      ) : (
        <ul className="prompt-list">
          {filtered.map((p) => {
            const vars = extractVariables(p.body);
            return (
              <li key={p.id} className="panel prompt-item">
                <h2 className="prompt-title">{p.title}</h2>
                <p className="small muted">
                  {p.source === 'promptvault' ? 'From Promptvault' : 'Saved in Duelbench'}
                  {p.category ? ` · ${p.category}` : ''}
                  {p.tags.length ? ` · ${p.tags.map((t) => `#${t}`).join(' ')}` : ''}
                  {vars.length ? ` · variables: ${vars.join(', ')}` : ''}
                </p>
                <pre className="raw clamp">{p.body}</pre>
                <div className="actions start">
                  <button type="button" className="btn primary" onClick={() => onUse(p)}>
                    Use in arena
                  </button>
                  <button
                    type="button"
                    className="btn danger"
                    onClick={() =>
                      setConfirm({
                        title: 'Delete this prompt?',
                        message: `“${p.title}” will be removed from Duelbench (your Promptvault copy is not affected).`,
                        onConfirm: async () => {
                          await onDelete(p.id);
                          notify('Prompt deleted');
                        },
                      })
                    }
                  >
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
          {!filtered.length && <li className="muted">No matches.</li>}
        </ul>
      )}
      {confirm && <ConfirmDialog {...confirm} danger confirmLabel="Delete" onClose={() => setConfirm(null)} />}
    </section>
  );
}
