// Settings and records with their defaults, in one place
import { kv, setKv, patchKv, all, get } from './db.js';
import { emptyProfile, defaultCv } from '../core/profile.js';
import { defaultRules } from '../core/rules.js';
import { DEFAULT_PATTERN, patternText } from '../core/tailor.js';
import { hash } from '../core/util.js';

export const defaultSettings = () => ({
  lang: 'hi',
  setup: 0,
  rules: defaultRules(),
  pattern: DEFAULT_PATTERN,
  keys: { gemini: '', hunter: '', adzunaId: '', adzunaKey: '' },
  google: { clientId: '', email: '', connectedAt: '' },
  sheet: '',
  watch: [],
  word: false,
  aiConsent: '',
  lastWatch: 0,
  lastSheet: 0,
  lastBackup: '',
  webAccess: false
});
const merge = (d, v) => {
  const o = { ...d, ...v };
  for (const k of ['rules', 'pattern', 'keys', 'google']) o[k] = { ...d[k], ...(v?.[k] || {}) };
  return o;
};
export const settings = async () => {
  const s = merge(defaultSettings(), await kv('settings', {}));
  if (!s.google.clientId || !s.sheet) {
    const c = await bundled();
    s.google.clientId ||= c.clientId || '';
    s.sheet ||= c.sheet || '';
  }
  return s;
};
export const saveSettings = fn =>
  patchKv('settings', {}, v => {
    const s = merge(defaultSettings(), v);
    return typeof fn === 'function' ? fn(s) : merge(s, fn);
  });
let conf;
export const bundled = async () =>
  (conf ||= await fetch(chrome.runtime.getURL('config.json'))
    .then(r => r.json())
    .catch(() => ({})));
export const profile = async () => ({ ...emptyProfile(), ...(await kv('profile', {})) });
export const cvs = async () => {
  const c = await kv('cvs', null);
  return c?.length ? c : [defaultCv(await profile())];
};
export const answers = () => kv('answers', {});
export const letterOk = async pt => !!pt.approvedAt && pt.approvedHash === (await hash(patternText(pt)));
export async function context() {
  const [s, p, apps, reviewed] = await Promise.all([settings(), profile(), all('apps'), kv('reviewed', 0)]);
  return { s, rules: s.rules, profile: p, apps, reviewed, letterOk: await letterOk(s.pattern) };
}
export { kv, setKv, patchKv, get };
