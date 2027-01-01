// Every request the app makes to a website goes through here
import { closedSite } from '../core/ats.js';
import { sleep, hostOf } from '../core/util.js';
import { PHONE } from '../core/where.js';
export class NetError extends Error {
  constructor(code, data = {}) {
    super(code);
    this.code = code;
    Object.assign(this, data);
  }
}
const last = new Map();
const PRIVATE = /^(localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/i;
const bare = h => !h.includes('.');
export const canOpen = url => {
  let u;
  try {
    u = new URL(url);
  } catch {
    return 'badLink';
  }
  if (!/^https?:$/.test(u.protocol)) return 'badLink';
  if (PRIVATE.test(u.hostname) || bare(u.hostname)) return 'badLink';
  return closedSite(url) ? 'closed' : '';
};
export async function hasAccess(url) {
  try {
    const u = new URL(url);
    return await chrome.permissions.contains({ origins: [`${u.protocol}//${u.hostname}/*`] });
  } catch {
    return false;
  }
}
export const WEB = { origins: ['https://*/*', 'http://*/*'] };
export async function request(url, { method = 'GET', headers, body, timeout = 20000, gap = 1100, max = 4e6, own = false } = {}) {
  const bad = canOpen(url);
  if (bad) throw new NetError(bad, { site: closedSite(url) });
  if (!(await hasAccess(url))) throw new NetError(PHONE ? 'phoneSite' : 'permission', { host: hostOf(url) });
  const h = hostOf(url),
    wait = (last.get(h) || 0) + gap - Date.now();
  last.set(h, Math.max(Date.now(), (last.get(h) || 0) + gap));
  if (wait > 0) await sleep(wait);
  const c = new AbortController(),
    t = setTimeout(() => c.abort(), timeout);
  let sent = false;
  try {
    sent = true;
    const r = await fetch(url, {
      method,
      headers,
      body,
      signal: c.signal,
      credentials: 'omit',
      redirect: 'follow',
      cache: 'no-store',
      referrerPolicy: 'no-referrer'
    });
    if (r.url && canOpen(r.url) === 'closed') throw new NetError('closed', { site: closedSite(r.url) });
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length > max && !own) throw new NetError('tooBig');
    const cs = /charset=["']?([\w-]+)/i.exec(r.headers.get('content-type') || '')?.[1];
    let text;
    try {
      text = new TextDecoder(cs || 'utf-8').decode(buf);
    } catch {
      text = new TextDecoder().decode(buf);
    }
    return { ok: r.ok, status: r.status, url: r.url || url, text, type: r.headers.get('content-type') || '' };
  } catch (e) {
    if (e instanceof NetError) throw e;
    throw new NetError(e.name === 'AbortError' ? 'slow' : navigator.onLine === false ? 'offline' : 'siteClosed', { sent });
  } finally {
    clearTimeout(t);
  }
}
export async function getPage(url, o) {
  const r = await request(url, { ...o, headers: { accept: 'text/html,application/xhtml+xml,text/plain;q=0.8', ...o?.headers } });
  if (!r.ok)
    throw new NetError(
      r.status === 404 || r.status === 410
        ? 'gone'
        : r.status === 401 || r.status === 403 || r.status === 429
          ? 'refused'
          : 'siteError',
      { status: r.status }
    );
  return r;
}
export async function getJson(url, o) {
  const r = await request(url, { ...o, headers: { accept: 'application/json', ...o?.headers } });
  let d = null;
  try {
    d = JSON.parse(r.text);
  } catch {
    /* not JSON */
  }
  if (!r.ok || d === null)
    throw new NetError(
      r.status === 404 ? 'gone' : r.status === 401 || r.status === 403 ? 'key' : r.status === 429 ? 'limit' : 'siteError',
      { status: r.status, data: d }
    );
  return d;
}
