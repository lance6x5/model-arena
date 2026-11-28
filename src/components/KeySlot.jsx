import { useId, useState } from 'react';
import { maskKey } from '../lib/keyStore.js';

const hostOf = (origin) => String(origin || '').replace(/^https?:\/\//, '') || 'your custom endpoint';
/** One provider's key slot: status, forget, replace, remember-on-device. */
export default function KeySlot({ provider, keyStore, onKeyChange, notify, optional = false }) {
  const uid = useId();
  const [draft, setDraft] = useState('');
  const [remember, setRemember] = useState(keyStore.isRemembered(provider.id));
  const savedKey = keyStore.get(provider.id);
  const name = provider.shortLabel;

  const saveKey = (e) => {
    e.preventDefault();
    if (!draft.trim()) return;
    keyStore.set(provider.id, draft, remember);
    setDraft('');
    onKeyChange();
    notify(remember ? `${name} key saved on this device` : `${name} key saved for this tab only`);
  };

  const toggleRemember = (checked) => {
    setRemember(checked);
    if (savedKey) {
      keyStore.setRemember(provider.id, checked);
      onKeyChange();
      notify(checked ? `${name} key will be remembered on this device` : `${name} key removed from device storage (kept for this tab)`);
    }
  };

  return (
    <details className="key-slot" open={Boolean(savedKey) || undefined}>
      <summary>
        <strong>{provider.label}</strong>{' '}
        <span className="small muted">{savedKey ? `key ${maskKey(savedKey)}` : 'no key'}</span>
      </summary>
      <p className="small muted">
        Sent only to <code>{hostOf(provider.origin)}</code>.{' '}
        {provider.keyHelpUrl ? (
          <a href={provider.keyHelpUrl} target="_blank" rel="noopener noreferrer">
            Get a {name} key
          </a>
        ) : null}{' '}
        {optional ? '(Optional: many local servers need no key.)' : '(Create a dedicated key with a spending limit.)'}
      </p>
      {savedKey ? (
        <div className="key-status">
          <p>
            Current key: <code aria-label={`Key ending in ${savedKey.slice(-4)}`}>{maskKey(savedKey)}</code>{' '}
            <span className="small muted">
              ({keyStore.isRemembered(provider.id) ? 'remembered on this device' : 'in memory only — cleared when this tab closes'})
            </span>
          </p>
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              keyStore.forget(provider.id);
              setRemember(false);
              onKeyChange();
              notify(`${name} key forgotten`);
            }}
          >
            Forget key
          </button>
        </div>
      ) : (
        <p className="small">No key set.</p>
      )}

      <form onSubmit={saveKey} className="key-form">
        <div className="field">
          <label htmlFor={`${uid}-key`}>{savedKey ? `Replace ${name} API key` : `${name} API key`}</label>
          <input
            id={`${uid}-key`}
            type="password"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoComplete="off"
            spellCheck="false"
            placeholder="Paste your key"
          />
        </div>
        <div className="field checkbox-field">
          <label>
            <input type="checkbox" checked={remember} onChange={(e) => toggleRemember(e.target.checked)} /> Remember on
            this device
          </label>
          {remember && (
            <p className="warning small" role="note">
              Warning: the key will be saved in this browser's localStorage. Anyone with access to this browser or device
              (including browser extensions) could read it. Use only on a personal device.
            </p>
          )}
        </div>
        <button type="submit" className="btn primary" disabled={!draft.trim()}>
          Save key
        </button>
      </form>
    </details>
  );
}
