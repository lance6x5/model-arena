import { useId, useState } from 'react';
import KeySlot from './KeySlot.jsx';
import { KEYED_PROVIDERS, KEY_NOTICE, KEY_SLOT_IDS, normalizeBaseUrl } from '../lib/providers/index.js';
import { providerFor } from '../lib/settings.js';
import { isOriginAllowed, currentBuildMode, OPEN_BUILD_PATH } from '../lib/csp.js';

/** Custom OpenAI-compatible endpoint: base URL, label, usage option, and what the page's security policy allows. */
function CustomEndpoint({ settings, onChange, keyStore, onKeyChange, notify }) {
  const uid = useId();
  const [url, setUrl] = useState(settings.custom.baseUrl);
  const [label, setLabel] = useState(settings.custom.label);
  const mode = currentBuildMode();
  const norm = normalizeBaseUrl(url);
  const allowed = norm.ok && isOriginAllowed(norm.origin, mode);
  const base = import.meta.env.BASE_URL;
  const provider = providerFor(settings, 'custom');

  const save = (e) => {
    e.preventDefault();
    if (url.trim() && !norm.ok) return;
    onChange({ custom: { ...settings.custom, baseUrl: norm.ok ? norm.base : '', label: label.trim() } });
    if (norm.ok) setUrl(norm.base);
    notify(norm.ok ? 'Custom endpoint saved' : 'Custom endpoint cleared');
  };

  return (
    <div className="panel">
      <h2>Custom endpoint (OpenAI-compatible)</h2>
      <p className="small">
        Any server with an OpenAI-style <code>/chat/completions</code> streaming API: a local Ollama, LM Studio or llama.cpp server,
        or a hosted OpenAI-compatible API. The server must allow browser (CORS) requests from <code>https://lance6x5.github.io</code>.
      </p>
      <div className={`notice small build-${mode}`} role="note">
        {mode === 'open' ? (
          <p>
            <strong>You are on the open build.</strong> Its security policy lets this page connect to <em>any</em> https address so a
            remote custom endpoint can work. Use it only for that; the{' '}
            <a href={base}>standard build</a> only connects to the built-in providers and this computer.
          </p>
        ) : (
          <p>
            <strong>Standard build (strict security policy).</strong> This page can only connect to the built-in providers and to
            servers on this computer (<code>http://localhost</code> / <code>http://127.0.0.1</code>, any port). For a remote custom
            endpoint, open the <a href={`${base}${OPEN_BUILD_PATH}`}>open build</a>, which also allows any https address. Your keys,
            history and settings are shared between the two (same site).{mode === 'dev' ? ' (Dev server: no policy is applied.)' : ''}
          </p>
        )}
      </div>
      <form onSubmit={save} className="grid-2">
        <div className="field">
          <label htmlFor={`${uid}-url`}>Base URL</label>
          <input
            id={`${uid}-url`}
            type="url"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="http://localhost:11434/v1"
            autoComplete="off"
            spellCheck="false"
            aria-describedby={`${uid}-url-help`}
          />
          <p id={`${uid}-url-help`} className={url.trim() && !norm.ok ? 'error small' : 'small muted'} role={url.trim() && !norm.ok ? 'alert' : undefined}>
            {url.trim() && !norm.ok
              ? norm.error
              : norm.ok && !allowed
                ? `Blocked here by the security policy - use the open build for ${norm.host}.`
                : 'https:// required (http:// only for localhost). Requests go to {base}/chat/completions.'}
          </p>
        </div>
        <div className="field">
          <label htmlFor={`${uid}-label`}>Display name</label>
          <input id={`${uid}-label`} value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="Custom endpoint" />
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={settings.custom.includeUsage}
            onChange={(e) => onChange({ custom: { ...settings.custom, includeUsage: e.target.checked } })}
          />
          <span>
            Ask for token usage (<code>stream_options.include_usage</code>). Turn off if your server rejects it.
          </span>
        </label>
        <div className="actions start">
          <button type="submit" className="btn primary" disabled={Boolean(url.trim()) && !norm.ok}>
            Save endpoint
          </button>
        </div>
      </form>
      <KeySlot provider={provider} keyStore={keyStore} onKeyChange={onKeyChange} notify={notify} optional />
    </div>
  );
}

/** Appearance + bring-your-own-key settings. */
export default function SettingsPage({ settings, onChange, keyStore, onKeyChange, notify }) {
  const uid = useId();
  const [slotsVersion, setSlotsVersion] = useState(0);
  const anyKey = KEY_SLOT_IDS.some((id) => keyStore.has(id));

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`}>Keys &amp; settings</h1>

      <div className="panel">
        <h2>API keys (bring your own)</h2>
        <p className="notice" role="note">
          <strong>{KEY_NOTICE}</strong>
        </p>
        <p className="small muted">
          Requests go directly from your browser to each provider; Duelbench has no server. Each key has its own slot and is only ever
          sent to that provider's API. Keys stay in memory (cleared when the tab closes) unless you tick “Remember on this device”.
        </p>
        <div className="key-slots" key={slotsVersion}>
          {KEYED_PROVIDERS.map((p) => (
            <KeySlot key={p.id} provider={p} keyStore={keyStore} onKeyChange={onKeyChange} notify={notify} />
          ))}
        </div>
        <div className="actions start">
          <button
            type="button"
            className="btn danger"
            disabled={!anyKey}
            onClick={() => {
              keyStore.forgetAll();
              setSlotsVersion((v) => v + 1);
              onKeyChange();
              notify('All keys forgotten');
            }}
          >
            Forget all keys
          </button>
        </div>
      </div>

      <CustomEndpoint key={`custom-${slotsVersion}`} settings={settings} onChange={onChange} keyStore={keyStore} onKeyChange={onKeyChange} notify={notify} />

      <div className="panel">
        <h2>Appearance</h2>
        <div className="field">
          <label htmlFor={`${uid}-theme`}>Theme</label>
          <select id={`${uid}-theme`} value={settings.theme} onChange={(e) => onChange({ theme: e.target.value })}>
            <option value="system">Match system</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </div>
      </div>
    </section>
  );
}
