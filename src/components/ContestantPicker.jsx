import { useEffect, useId, useRef, useState } from 'react';
import { ALL_PROVIDER_IDS, CUSTOM_ID } from '../lib/providers/index.js';
import { providerFor, defaultModelFor } from '../lib/settings.js';
import { maskKey } from '../lib/keyStore.js';
import { CheckIcon, KeyIcon, PawnIcon } from './Icons.jsx';

const OTHER = '__other__';

/**
 * One contestant: provider + model (verified suggestions, models loaded with
 * "Refresh models", or any custom model id).
 */
export default function ContestantPicker({ index, contestant, settings, onChange, onRemove, canRemove, getKey, onFetched, disabled }) {
  const uid = useId();
  const provider = providerFor(settings, contestant.providerId);
  const fetched = settings.fetchedModels?.[provider.id] || [];
  const suggested = provider.defaultModels;
  const ids = new Set([...suggested.map((m) => m.id), ...fetched.map((m) => m.id)]);
  const extra = fetched.filter((m) => !suggested.some((s) => s.id === m.id));
  const [forceOther, setForceOther] = useState(false);
  const isOther = forceOther || !ids.has(contestant.model);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState('');
  const abortRef = useRef(null);
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    setListError('');
    setForceOther(false);
  }, [provider.id]);

  const refresh = async () => {
    const key = getKey(provider.id);
    if (provider.needsKey && !key) {
      setListError(`Add your ${provider.shortLabel} key in Keys & settings to load its model list.`);
      return;
    }
    if (provider.id === CUSTOM_ID && !provider.valid) {
      setListError('Set up the custom endpoint in Keys & settings first.');
      return;
    }
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setListError('');
    try {
      const list = await provider.listModels(key, { signal: ctrl.signal });
      onFetched(provider.id, list.slice(0, 500));
    } catch (err) {
      if (err.kind !== 'aborted') setListError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const name = `Contestant ${index + 1}`;
  const key = getKey(provider.id) || '';
  let ready;
  let readyText;
  if (provider.id === CUSTOM_ID) {
    ready = provider.valid;
    readyText = provider.valid ? `Endpoint ${String(provider.origin).replace(/^https?:\/\//, '')}` : 'Endpoint not set up yet';
  } else {
    ready = Boolean(key);
    readyText = key ? `Key ready ${maskKey(key)}` : `No ${provider.shortLabel} key yet`;
  }
  return (
    <fieldset className={`contestant seat-${index % 2 ? 'dark' : 'light'}`} disabled={disabled}>
      <legend>
        <PawnIcon size={18} className="legend-piece" />
        {name}
      </legend>
      <div className="field">
        <label htmlFor={`${uid}-p`}>Provider</label>
        <select
          id={`${uid}-p`}
          value={contestant.providerId}
          onChange={(e) => onChange({ providerId: e.target.value, model: defaultModelFor(settings, e.target.value) })}
        >
          {ALL_PROVIDER_IDS.map((id) => (
            <option key={id} value={id}>
              {providerFor(settings, id).label}
            </option>
          ))}
        </select>
      </div>
      <p className={`key-ready small ${ready ? 'is-ready' : 'is-missing'}`}>
        {ready ? <CheckIcon size={16} /> : <KeyIcon size={16} />}
        <span>{readyText}</span>
        {!ready && (
          <a href="#/settings" className="key-ready-link">
            {provider.id === CUSTOM_ID ? 'Set up' : 'Add key'}
          </a>
        )}
      </p>
      <div className="field">
        <div className="field-head">
          <label htmlFor={`${uid}-m`}>Model</label>
          <button type="button" className="link-btn small" onClick={refresh} disabled={loading}>
            {loading ? 'Loading…' : 'Refresh models'}
          </button>
        </div>
        {(suggested.length > 0 || extra.length > 0) && (
          <select
            id={`${uid}-m`}
            value={isOther ? OTHER : contestant.model}
            onChange={(e) => {
              if (e.target.value === OTHER) {
                setForceOther(true);
              } else {
                setForceOther(false);
                onChange({ model: e.target.value });
              }
            }}
          >
            {suggested.length > 0 && (
              <optgroup label="Suggested">
                {suggested.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </optgroup>
            )}
            {extra.length > 0 && (
              <optgroup label="From your account">
                {extra.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label && m.label !== m.id ? `${m.label} (${m.id})` : m.id}
                  </option>
                ))}
              </optgroup>
            )}
            <option value={OTHER}>Other model id…</option>
          </select>
        )}
        {(isOther || (!suggested.length && !extra.length)) && (
          <input
            id={suggested.length || extra.length ? `${uid}-custom` : `${uid}-m`}
            aria-label={suggested.length || extra.length ? `${name} model id` : undefined}
            className="model-id-input"
            value={contestant.model}
            onChange={(e) => onChange({ model: e.target.value })}
            placeholder={provider.defaultModel ? `e.g. ${provider.defaultModel}` : 'Model id, e.g. llama3.2'}
            autoComplete="off"
            spellCheck="false"
          />
        )}
        {listError && (
          <p className="error small" role="alert">
            {listError}
          </p>
        )}
      </div>
      {canRemove && (
        <button type="button" className="link-btn small danger-text remove-seat" onClick={onRemove}>
          Remove {name.toLowerCase()}
        </button>
      )}
    </fieldset>
  );
}
