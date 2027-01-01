// All data stays in this browser profile, in IndexedDB. Pages and the background worker share it.
const NAME = 'apply-saathi',
  STORES = ['kv', 'jobs', 'apps', 'files', 'versions', 'log'];
let opening;
const bus = new BroadcastChannel('as-db');
const subs = new Set();
bus.onmessage = e => subs.forEach(f => f(e.data));
const open = () =>
  (opening ||= new Promise((ok, no) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () =>
      STORES.forEach(
        s =>
          r.result.objectStoreNames.contains(s) ||
          r.result.createObjectStore(s, s === 'kv' ? { keyPath: 'k' } : { keyPath: 'id' })
      );
    r.onsuccess = () => {
      r.result.onversionchange = () => {
        r.result.close();
        opening = null;
      };
      ok(r.result);
    };
    r.onerror = () => {
      opening = null;
      no(r.error);
    };
  }));
const run = async (s, mode, fn) => {
  const d = await open();
  return new Promise((ok, no) => {
    const t = d.transaction(s, mode);
    let out;
    const q = fn(t.objectStore(s));
    if (q)
      q.onsuccess = () => {
        out = q.result;
      };
    t.oncomplete = () => ok(out);
    t.onabort = t.onerror = () => no(t.error || new Error('db'));
  });
};
const tell = (s, id) => {
  const m = { s, id };
  bus.postMessage(m);
  subs.forEach(f => f(m));
};
export const onChange = f => {
  subs.add(f);
  return () => subs.delete(f);
};
export const get = (s, id) => run(s, 'readonly', o => o.get(id));
export const all = s => run(s, 'readonly', o => o.getAll());
export const put = async (s, v) => {
  await run(s, 'readwrite', o => {
    o.put(v);
  });
  tell(s, v.id ?? v.k);
  return v;
};
export const putMany = async (s, a) => {
  if (!a.length) return;
  await run(s, 'readwrite', o => {
    a.forEach(v => o.put(v));
  });
  tell(s, '*');
};
export const del = async (s, id) => {
  await run(s, 'readwrite', o => {
    o.delete(id);
  });
  tell(s, id);
};
// Read, change and write in one transaction, so the page and the worker cannot overwrite each other
export const patch = async (s, id, fn) => {
  const d = await open();
  const out = await new Promise((ok, no) => {
    const t = d.transaction(s, 'readwrite'),
      o = t.objectStore(s);
    let v;
    const q = o.get(id);
    q.onsuccess = () => {
      v = typeof fn === 'function' ? fn(q.result) : { ...q.result, ...fn };
      if (v) o.put(v);
    };
    t.oncomplete = () => ok(v);
    t.onabort = t.onerror = () => no(t.error);
  });
  if (out) tell(s, id);
  return out;
};
export const kv = async (k, d) => {
  const r = await get('kv', k);
  return r === undefined ? d : r.v;
};
export const setKv = (k, v) => put('kv', { k, v });
export const patchKv = async (k, d, fn) => (await patch('kv', k, r => ({ k, v: fn(r === undefined ? d : r.v) }))).v;
export const note = (what, data = {}) =>
  put('log', { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), what, ...data });
export async function wipe() {
  const d = await open();
  await Promise.all(
    STORES.map(
      s =>
        new Promise((ok, no) => {
          const t = d.transaction(s, 'readwrite');
          t.objectStore(s).clear();
          t.oncomplete = ok;
          t.onerror = no;
        })
    )
  );
  tell('*', '*');
}
export const STORE_NAMES = STORES;
