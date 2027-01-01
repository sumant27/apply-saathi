// Gmail: the person signs in on Google's own page. The app gets permission to send and nothing else, and never sees a password.
import { request, NetError } from './net.js';
import { settings, saveSettings, kv, setKv } from './state.js';
import { del } from './db.js';
import { PHONE } from '../core/where.js';
export const SCOPES = ['https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/userinfo.email'];
export const validClient = id => /^\d{6,}-[a-z0-9]{8,}\.apps\.googleusercontent\.com$/.test(String(id || '').trim());
const store = chrome.storage.session; // never written into the saved data: gone when Chrome, or the phone's tab, closes
// What Google sent back: an access token for about one hour, or a reason why not
function accept(back, state) {
  const r = new URLSearchParams(new URL(back).hash.slice(1) || new URL(back).search.slice(1));
  if (!state || r.get('state') !== state) throw new NetError('signin', { detail: 'state' });
  if (r.get('error'))
    throw new NetError(r.get('error') === 'access_denied' ? 'signinClosed' : 'signin', { detail: r.get('error') });
  if (!(r.get('scope') || '').includes('gmail.send')) throw new NetError('noSendScope');
  return { token: r.get('access_token'), until: Date.now() + (+r.get('expires_in') - 120) * 1000 };
}
async function flow(clientId, { interactive, hint }) {
  // A phone page cannot renew quietly, so the person presses once when the hour is over
  if (PHONE && !interactive) throw new NetError('signin');
  const state = crypto.randomUUID(),
    u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  const q = {
    client_id: clientId,
    redirect_uri: chrome.identity.getRedirectURL(),
    response_type: 'token',
    scope: SCOPES.join(' '),
    state,
    include_granted_scopes: 'false'
  };
  if (hint) q.login_hint = hint;
  if (!interactive) q.prompt = 'none';
  else if (!hint) q.prompt = 'select_account';
  for (const k in q) u.searchParams.set(k, q[k]);
  if (PHONE) {
    await setKv('signin', { state, at: Date.now(), back: location.hash.slice(1) });
    location.assign(u.href);
    return new Promise(() => {}); // this page is leaving; comeBack() goes on from here
  }
  let back;
  try {
    back = await chrome.identity.launchWebAuthFlow({
      url: u.href,
      interactive,
      ...(interactive ? {} : { abortOnLoadForNonInteractive: false, timeoutMsForNonInteractive: 15000 })
    });
  } catch (e) {
    throw new NetError(interactive && /did not approve|closed|cancel/i.test(e.message) ? 'signinClosed' : 'signin', {
      detail: e.message
    });
  }
  const t = accept(back, state);
  await store.set({ gtoken: t });
  return t.token;
}
async function whoIs(t) {
  const r = await request('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { authorization: `Bearer ${t}` }, gap: 0 });
  const email = r.ok ? JSON.parse(r.text).email : '';
  if (!email) throw new NetError('signin', { detail: 'email' });
  await saveSettings(v => ({ ...v, google: { ...v.google, email, connectedAt: new Date().toISOString() } }));
  return email;
}
export async function connect() {
  const s = await settings();
  if (!validClient(s.google.clientId)) throw new NetError('noClient');
  return whoIs(await flow(s.google.clientId, { interactive: true }));
}
// Phone only: Google has sent the person back to this page with the answer in its address
export async function comeBack() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.get('state') || !(h.get('access_token') || h.get('error'))) return null;
  const from = location.href,
    w = await kv('signin', null);
  history.replaceState(null, '', location.pathname); // the token must not stay in the address bar or the history
  await del('kv', 'signin');
  try {
    if (!w || Date.now() - w.at > 20 * 6e4) throw new NetError('signin', { detail: 'late' });
    const t = accept(from, w.state);
    await store.set({ gtoken: t });
    return { back: w.back, email: await whoIs(t.token) };
  } catch (e) {
    await store.remove('gtoken');
    return { back: w?.back || 'settings/gmail', err: e };
  }
}
export const signedIn = async () => {
  const { gtoken } = await store.get('gtoken');
  return !!gtoken?.token && gtoken.until > Date.now();
};
export async function token({ fresh = false, interactive = false } = {}) {
  const { gtoken } = await store.get('gtoken');
  if (!fresh && gtoken?.token && gtoken.until > Date.now()) return gtoken.token;
  const s = await settings();
  if (!validClient(s.google.clientId) || !s.google.email) throw new NetError('signin');
  return flow(s.google.clientId, { interactive, hint: s.google.email });
}
export async function disconnect() {
  const { gtoken } = await store.get('gtoken');
  // Google's sign-out address does not answer web pages, so on a phone the request is sent without reading the reply
  if (gtoken?.token && PHONE)
    await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      mode: 'no-cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      body: new URLSearchParams({ token: gtoken.token })
    }).catch(() => {});
  else if (gtoken?.token)
    await request(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(gtoken.token)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      gap: 0
    }).catch(() => {});
  await store.remove('gtoken');
  await saveSettings(v => ({ ...v, google: { ...v.google, email: '', connectedAt: '' } }));
}
// Result: {id, threadId} when Google accepted it. Throws 'maybeSent' when nobody can know.
export async function send(raw) {
  const post = async t =>
    request('https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media', {
      method: 'POST',
      headers: { authorization: `Bearer ${t}`, 'content-type': 'message/rfc822' },
      body: raw,
      timeout: 90000,
      gap: 0
    });
  let r;
  const t = await token();
  try {
    r = await post(t);
    if (r.status === 401) r = await post(await token({ fresh: true }));
  } catch (e) {
    if (['signin', 'signinClosed', 'permission', 'noSendScope'].includes(e.code)) throw e;
    throw new NetError(navigator.onLine === false ? 'offline' : 'maybeSent', { detail: e.code });
  }
  let d = {};
  try {
    d = JSON.parse(r.text);
  } catch {
    /* keep {} */
  }
  if (r.ok && d.id) return { id: d.id, threadId: d.threadId || '' };
  const why = d.error?.errors?.[0]?.reason || d.error?.status || `${r.status}`;
  if (r.status === 429 || /rateLimit|quota/i.test(why)) throw new NetError('limit', { detail: why });
  if (r.status >= 500 || r.ok) throw new NetError('maybeSent', { detail: why });
  throw new NetError(r.status === 401 ? 'signin' : 'refused', { detail: d.error?.message || why, status: r.status });
}
export const composeLink = ({ to, subject, body }) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.slice(0, 1800))}`;
