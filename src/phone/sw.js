// Keeps the phone page working without internet, and receives what other apps share to it
import { setKv } from '../platform/db.js';
const NAME = `apply-saathi-${__BUILD__}`,
  FIRST = __FIRST__;
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FIRST))));
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(k => Promise.all(k.filter(n => n.startsWith('apply-saathi-') && n !== NAME).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  )
);
const scope = self.registration?.scope || self.location.href.replace(/[^/]*$/, '');
async function shared(req) {
  const back = h => Response.redirect(`${scope}#${h}`, 303);
  let f;
  try {
    f = await req.formData();
  } catch {
    return back('openings/add');
  }
  const file = f.getAll('files').find(x => x && x.size),
    at = Date.now();
  const text = ['title', 'text', 'url']
    .map(k => String(f.get(k) || '').trim())
    .filter((t, i, a) => t && a.indexOf(t) === i)
    .join('\n');
  const url = (text.match(/https?:\/\/[^\s<>"')]+/) || [])[0] || '';
  if (file) await setKv('inbox', { kind: /^image\//.test(file.type) ? 'pic' : 'file', blob: file, name: file.name, at });
  else if (url && text.replace(url, '').trim().length < 12) await setKv('inbox', { kind: 'link', url, at });
  else if (text) await setKv('inbox', { kind: 'text', text, url, at });
  return back('openings/add');
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (!u.href.startsWith(scope)) return;
  const path = u.href.slice(scope.length).replace(/[?#].*$/, '');
  if (e.request.method === 'POST' && path === 'share') return e.respondWith(shared(e.request));
  if (e.request.method !== 'GET') return;
  // The page itself and its small settings are asked for fresh; everything else has a name that changes with its content
  if (e.request.mode === 'navigate') {
    if (!path || path === 'index.html') e.respondWith(fresh('index.html', scope));
  } else if (/\.(json|webmanifest)$/.test(path)) e.respondWith(fresh(path, u.href));
  else e.respondWith(kept(e.request));
});
async function fresh(name, url) {
  const c = await caches.open(NAME);
  try {
    const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(6000) });
    if (r.ok) c.put(name, r.clone());
    return r;
  } catch {
    return (await c.match(name)) || (await caches.match(name)) || Response.error();
  }
}
async function kept(req) {
  const hit = await caches.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) (await caches.open(NAME)).put(req, r.clone());
  return r;
}
