import { useCallback, useEffect, useRef, useState } from 'react';
import { loadPricing } from './lib/pricing.js';

/** Current hash route, e.g. "#/history" -> "/history". */
export function useHashRoute() {
  const read = () => (typeof location !== 'undefined' ? location.hash.replace(/^#/, '') || '/' : '/');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onHash = () => setRoute(read());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}

export function navigate(path) {
  if (location.hash !== `#${path}`) location.hash = path;
}

/** Run `fn` after `deps` have been stable for `ms`. */
export function useDebouncedEffect(fn, deps, ms = 400) {
  useEffect(() => {
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Load /data/pricing.json once (same origin; works offline once cached by the service worker). */
export function usePricing() {
  const [state, setState] = useState({ pricing: null, error: '' });
  useEffect(() => {
    let alive = true;
    loadPricing(import.meta.env.BASE_URL)
      .then((pricing) => alive && setState({ pricing, error: '' }))
      .catch((e) => alive && setState({ pricing: null, error: e.message || 'Could not load prices.' }));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * Runs 2-4 streaming requests in parallel, one AbortController each.
 * Panel: { slot, providerId, providerLabel, model, text, status, error,
 *          startedAt, firstTokenAt, endedAt, usage }
 * status: running | done | stopped | error
 * `run(entries, args)` resolves with the final panels once every request settles.
 */
export function useArenaRun() {
  const [panels, setPanels] = useState([]);
  const ctrls = useRef([]);
  const live = useRef([]);
  const runId = useRef(0);
  useEffect(() => () => ctrls.current.forEach((c) => c?.abort()), []);

  const patch = useCallback((id, i, fn) => {
    if (id !== runId.current) return;
    live.current[i] = fn(live.current[i]);
    const snapshot = [...live.current];
    setPanels(snapshot);
  }, []);

  const run = useCallback(
    async (entries, { system, prompt, maxTokens }) => {
      ctrls.current.forEach((c) => c?.abort());
      const id = ++runId.current;
      ctrls.current = entries.map(() => new AbortController());
      live.current = entries.map((e) => ({
        slot: e.slot,
        providerId: e.provider.id,
        providerLabel: e.provider.shortLabel,
        model: e.model,
        text: '',
        status: 'running',
        error: '',
        startedAt: now(),
        firstTokenAt: null,
        endedAt: null,
        usage: null,
      }));
      setPanels([...live.current]);

      await Promise.allSettled(
        entries.map(async (e, i) => {
          const signal = ctrls.current[i].signal;
          try {
            const res = await e.provider.stream({
              key: e.key,
              model: e.model,
              maxTokens,
              system,
              prompt,
              signal,
              onText: (t) =>
                patch(id, i, (p) => ({ ...p, text: p.text + t, firstTokenAt: p.firstTokenAt ?? now() })),
            });
            patch(id, i, (p) => ({ ...p, status: 'done', endedAt: now(), usage: res?.usage || null, stopReason: res?.stopReason || null }));
          } catch (err) {
            if (err?.kind === 'aborted') patch(id, i, (p) => ({ ...p, status: 'stopped', endedAt: now() }));
            else patch(id, i, (p) => ({ ...p, status: 'error', endedAt: now(), error: err?.message || 'Request failed.' }));
          }
        })
      );
      return id === runId.current ? [...live.current] : null;
    },
    [patch]
  );

  const stop = useCallback((i) => ctrls.current[i]?.abort(), []);
  const stopAll = useCallback(() => ctrls.current.forEach((c) => c?.abort()), []);
  const reset = useCallback(() => {
    ctrls.current.forEach((c) => c?.abort());
    runId.current++;
    live.current = [];
    setPanels([]);
  }, []);
  const running = panels.some((p) => p.status === 'running');
  return { panels, running, run, stop, stopAll, reset };
}
