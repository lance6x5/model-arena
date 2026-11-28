/**
 * Local persistence. Saved comparisons and imported prompts live in IndexedDB
 * (falling back to localStorage when IndexedDB is unavailable, e.g. some
 * private modes). The working draft lives in localStorage. Every call is
 * wrapped in try/catch; nothing here ever leaves the browser.
 * API keys are NOT stored here (see keyStore.js).
 */
const DB_NAME = 'duelbench';
const DB_VERSION = 1;
export const STORES = ['comparisons', 'prompts'];
const LS_PREFIX = 'duelbench.store.';
export const LS_DRAFT = 'duelbench.draft';

let dbPromise = null;

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('no indexedDB'));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('IndexedDB blocked'));
    }).catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

function tx(store, mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(store, mode);
        const result = fn(t.objectStore(store));
        t.oncomplete = () => resolve(result?.result ?? result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      })
  );
}

function lsGet(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}

function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function lsRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

const FULL = 'Could not save. Browser storage may be full or disabled.';

export async function getAll(store) {
  try {
    const all = await tx(store, 'readonly', (s) => s.getAll());
    return Array.isArray(all) ? all : [];
  } catch {
    return lsGet(LS_PREFIX + store, []);
  }
}

export async function put(store, item) {
  try {
    await tx(store, 'readwrite', (s) => s.put(item));
  } catch {
    const all = lsGet(LS_PREFIX + store, []).filter((x) => x.id !== item.id);
    all.push(item);
    if (!lsSet(LS_PREFIX + store, all)) throw new Error(FULL);
  }
}

export async function remove(store, id) {
  try {
    await tx(store, 'readwrite', (s) => s.delete(id));
  } catch {
    lsSet(LS_PREFIX + store, lsGet(LS_PREFIX + store, []).filter((x) => x.id !== id));
  }
}

export async function replaceAll(store, items) {
  try {
    await tx(store, 'readwrite', (s) => {
      s.clear();
      for (const x of items) s.put(x);
    });
  } catch {
    if (!lsSet(LS_PREFIX + store, items)) throw new Error(FULL);
  }
}

export function loadDraft() {
  return lsGet(LS_DRAFT, null);
}

export function saveDraft(draft) {
  return lsSet(LS_DRAFT, draft);
}

/** Delete everything this app stores locally (comparisons, prompts, draft). */
export async function clearAllData() {
  for (const s of STORES) {
    try {
      await tx(s, 'readwrite', (st) => st.clear());
    } catch {
      /* fall through to localStorage cleanup */
    }
    lsRemove(LS_PREFIX + s);
  }
  lsRemove(LS_DRAFT);
}
