// The link the person who shares this app sends to friends for their phones. It carries the shared settings after the '#',
// so they never reach any server, and none of the sharer's own details.
import { ATS } from '../core/ats.js';
import { b64, unb64, clean } from '../core/util.js';
import { validClient } from './google.js';
import { saveSettings } from './state.js';
const pack = o =>
  b64(new TextEncoder().encode(JSON.stringify(o)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const unpack = s => {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(new TextDecoder().decode(unb64(t + '='.repeat((4 - (t.length % 4)) % 4))));
};
const SHEET = /^https:\/\/docs\.google\.com\/spreadsheets\//;
export const groupLink = (page, { clientId, sheet, watch }) =>
  `${page}#setup/${pack({
    c: clientId || '',
    s: SHEET.test(sheet || '') ? sheet : '',
    w: (watch || []).slice(0, 60).map(w => [w.ats, w.token, w.company || '', w.eu ? 1 : 0])
  })}`;
export function readGroupLink(code) {
  let o;
  try {
    o = unpack(code);
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object') return null;
  const watch = (Array.isArray(o.w) ? o.w : [])
    .filter(w => Array.isArray(w) && Object.hasOwn(ATS, w[0]) && /^[\w.-]{1,80}$/.test(String(w[1])))
    .slice(0, 60)
    .map(w => ({
      ats: w[0],
      token: String(w[1]),
      company: clean(String(w[2] || '')).slice(0, 80),
      ...(w[3] ? { eu: true } : {})
    }));
  const clientId = validClient(o.c) ? String(o.c).trim() : '',
    sheet = SHEET.test(o.s || '') ? String(o.s) : '';
  return clientId || sheet || watch.length ? { clientId, sheet, watch } : null;
}
export const useGroup = g =>
  saveSettings(s => {
    const key = w => `${w.ats}:${w.token}`,
      known = new Set([...(s.seeded || []), ...s.watch.map(key)]),
      other = g.clientId && g.clientId !== s.google.clientId;
    return {
      ...s,
      sheet: g.sheet || s.sheet,
      // A different Google project needs its own sign-in
      google: { ...s.google, clientId: g.clientId || s.google.clientId, ...(other ? { email: '', connectedAt: '' } : {}) },
      watch: [...s.watch, ...g.watch.filter(w => !known.has(key(w))).map(w => ({ ...w, addedAt: new Date().toISOString() }))],
      seeded: [...new Set([...(s.seeded || []), ...g.watch.map(key)])]
    };
  });
