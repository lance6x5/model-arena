import { useId, useMemo } from 'react';
import Modal from './Modal.jsx';
import { buildPreview } from '../lib/preview.js';
import { maskKey } from '../lib/keyStore.js';

/**
 * Shows exactly what will be sent before any bring-your-own-key request:
 * for each contestant the destination host, model, masked key and the raw
 * request (URL, headers with the key masked, body), plus the shared system
 * prompt and user prompt. Nothing is sent until "Send" is pressed.
 */
export default function SendPreviewDialog({ entries, system, prompt, maxTokens, blind, unfilled, onSend, onClose }) {
  const uid = useId();
  const previews = useMemo(
    () => entries.map((e) => ({ e, pv: buildPreview(e.provider, { key: e.key, model: e.model, maxTokens, system, prompt }) })),
    [entries, maxTokens, system, prompt]
  );
  const chars = String(system || '').length + String(prompt || '').length;

  return (
    <Modal title="Check what will be sent" onClose={onClose} wide>
      <p>
        Duelbench has no server. Pressing <strong>Send</strong> makes {entries.length} requests straight from your browser, one to each
        provider below, each carrying only that provider's own key. Nothing else is sent: no history, no other prompts, no other keys.
      </p>
      <div className="table-wrap">
        <table className="pv-table">
          <caption className="visually-hidden">Requests that will be sent</caption>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Sent to</th>
              <th scope="col">Model</th>
              <th scope="col">Key</th>
            </tr>
          </thead>
          <tbody>
            {previews.map(({ e, pv }, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>
                  <code>{pv.host}</code> <span className="small muted">({e.provider.shortLabel})</span>
                </td>
                <td>
                  <code>{e.model}</code>
                </td>
                <td>{e.key ? <code>{maskKey(e.key)}</code> : <span className="small muted">none</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">
        {chars.toLocaleString()} characters of prompt text, max {Number(maxTokens).toLocaleString()} output tokens per model.
        {blind ? ' Blind mode: the columns will be shuffled and labelled A–D until you record a result.' : ''}
      </p>
      {unfilled.length > 0 && (
        <p className="warning small" role="alert">
          Unfilled variables will be sent as-is: {unfilled.map((v) => `{{${v}}}`).join(', ')}
        </p>
      )}

      <h3 id={`${uid}-sys`}>System prompt</h3>
      <pre className="raw pv-box" tabIndex={0} aria-labelledby={`${uid}-sys`}>
        {system || '(none)'}
      </pre>
      <h3 id={`${uid}-usr`}>Prompt (user message)</h3>
      <pre className="raw pv-box" tabIndex={0} aria-labelledby={`${uid}-usr`}>
        {prompt}
      </pre>

      <h3>Raw requests</h3>
      {previews.map(({ e, pv }, i) => (
        <details key={i} className="pv-raw">
          <summary>
            {i + 1}. {pv.method} {pv.url}
          </summary>
          <pre className="raw pv-box" tabIndex={0} aria-label={`Raw request ${i + 1} to ${e.provider.shortLabel}`}>
            {`${pv.method} ${pv.url}\n`}
            {Object.entries(pv.headers)
              .map(([k, v]) => `${k}: ${v}`)
              .join('\n')}
            {`\n\n${pv.bodyText}`}
          </pre>
        </details>
      ))}

      <div className="actions">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn primary" onClick={onSend} autoFocus>
          Send to {entries.length} models
        </button>
      </div>
    </Modal>
  );
}
