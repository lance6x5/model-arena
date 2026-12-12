import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDebouncedEffect, useHashRoute, usePricing, navigate } from './hooks.js';
import { loadSettings, saveSettings } from './lib/settings.js';
import { createKeyStore } from './lib/keyStore.js';
import { KEY_SLOT_IDS } from './lib/providers/index.js';
import { getAll, put, remove, loadDraft, saveDraft } from './lib/db.js';
import { normalizeComparison, normalizeSavedPrompt, sortComparisons } from './lib/history.js';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import ArenaPage from './components/ArenaPage.jsx';
import HistoryPage from './components/HistoryPage.jsx';
import LeaderboardPage from './components/LeaderboardPage.jsx';
import PromptsPage from './components/PromptsPage.jsx';
import SettingsPage from './components/SettingsPage.jsx';
import DataPage from './components/DataPage.jsx';
import AboutPage from './components/AboutPage.jsx';
import { currentBuildMode } from './lib/csp.js';
import { rematchContestants } from './lib/arena.js';

export const BLANK_DRAFT = { system: '', prompt: '', values: {} };

function restoreDraft() {
  const d = loadDraft();
  if (!d || typeof d !== 'object') return { ...BLANK_DRAFT };
  return {
    system: String(d.system ?? ''),
    prompt: String(d.prompt ?? ''),
    values: d.values && typeof d.values === 'object' && !Array.isArray(d.values) ? d.values : {},
  };
}

export default function App() {
  const route = useHashRoute();
  const [settings, setSettings] = useState(loadSettings);
  const keyStore = useMemo(() => createKeyStore(undefined, KEY_SLOT_IDS), []);
  const [keyVersion, setKeyVersion] = useState(0);
  const { pricing, error: pricingError } = usePricing();
  const [comparisons, setComparisons] = useState([]);
  const [prompts, setPrompts] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState(restoreDraft);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  const notify = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3500);
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([getAll('comparisons'), getAll('prompts')]).then(([c, p]) => {
      if (!alive) return;
      setComparisons(sortComparisons(c.map(normalizeComparison).filter(Boolean)));
      setPrompts(p.map(normalizeSavedPrompt).filter(Boolean));
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Theme: 'system' follows prefers-color-scheme; otherwise force light/dark.
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  const updateSettings = useCallback((patch) => {
    setSettings((s) => {
      const next = { ...s, ...(typeof patch === 'function' ? patch(s) : patch) };
      saveSettings(next);
      return next;
    });
  }, []);

  useDebouncedEffect(() => saveDraft(draft), [draft], 400);

  const saveComparison = useCallback(async (c) => {
    try {
      await put('comparisons', c);
      setComparisons((list) => sortComparisons([...list.filter((x) => x.id !== c.id), c]));
      return true;
    } catch (e) {
      notify(e.message || 'Could not save the comparison');
      return false;
    }
  }, [notify]);

  const deleteComparison = useCallback(async (id) => {
    await remove('comparisons', id);
    setComparisons((list) => list.filter((x) => x.id !== id));
  }, []);

  const savePrompts = useCallback(async (list) => {
    for (const p of list) await put('prompts', p);
    setPrompts((cur) => {
      const ids = new Set(list.map((p) => p.id));
      return [...cur.filter((p) => !ids.has(p.id)), ...list];
    });
  }, []);

  const deletePrompt = useCallback(async (id) => {
    await remove('prompts', id);
    setPrompts((cur) => cur.filter((p) => p.id !== id));
  }, []);

  const loadPromptIntoArena = useCallback(
    (p) => {
      setDraft({ system: p.system || '', prompt: p.body, values: {} });
      navigate('/');
      notify(`Loaded “${p.title}” into the arena`);
    },
    [notify]
  );

  const rematch = useCallback(
    (c) => {
      const values = c.template && c.variables && typeof c.variables === 'object' ? { ...c.variables } : {};
      setDraft({ system: c.system || '', prompt: c.template || c.prompt, values });
      updateSettings((s) => ({ contestants: rematchContestants(c, s.contestants) }));
      navigate('/');
      notify('Rematch set up: same prompt, same models. Check and send when ready.');
    },
    [notify, updateSettings]
  );

  const page = route.split('?')[0];
  let content;
  if (page === '/history') {
    content = <HistoryPage comparisons={comparisons} loaded={loaded} onDelete={deleteComparison} onRerun={loadPromptIntoArena} onRematch={rematch} notify={notify} />;
  } else if (page === '/leaderboard') {
    content = <LeaderboardPage comparisons={comparisons} loaded={loaded} />;
  } else if (page === '/prompts') {
    content = <PromptsPage prompts={prompts} onSave={savePrompts} onDelete={deletePrompt} onUse={loadPromptIntoArena} notify={notify} />;
  } else if (page === '/settings') {
    content = (
      <SettingsPage settings={settings} onChange={updateSettings} keyStore={keyStore} onKeyChange={() => setKeyVersion((v) => v + 1)} notify={notify} />
    );
  } else if (page === '/data') {
    content = (
      <DataPage
        comparisons={comparisons}
        prompts={prompts}
        setComparisons={(c) => setComparisons(sortComparisons(c))}
        setPrompts={setPrompts}
        onResetDone={() => {
          setDraft({ ...BLANK_DRAFT });
          setSettings(loadSettings());
        }}
        keyStore={keyStore}
        onKeyChange={() => setKeyVersion((v) => v + 1)}
        notify={notify}
      />
    );
  } else if (page === '/about') {
    content = <AboutPage pricing={pricing} />;
  } else {
    content = (
      <ArenaPage
        draft={draft}
        setDraft={setDraft}
        settings={settings}
        onSettingsChange={updateSettings}
        keyStore={keyStore}
        keyVersion={keyVersion}
        pricing={pricing}
        pricingError={pricingError}
        onSaveComparison={saveComparison}
        onSavePrompt={(p) => savePrompts([p]).then(() => notify('Prompt saved to your prompts'))}
        notify={notify}
      />
    );
  }

  return (
    <div className="app">
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        Skip to content
      </a>
      <Header route={page} />
      {currentBuildMode() === 'open' && (
        <p className="notice build-open open-banner small" role="note">
          <strong>Open build:</strong> this copy may connect to any https address so a remote custom endpoint can work.{' '}
          <a href={import.meta.env.BASE_URL}>Use the standard build</a> unless you need that.
        </p>
      )}
      <main id="main" tabIndex={-1} className="main">
        {content}
      </main>
      <Footer />
      <div className="toast" role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  );
}
