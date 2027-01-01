// On a phone the open page does its own work: it sends what is in line, looks at companies once a day,
// and goes on where it was after Google's sign-in page.
import { hooks } from './chrome.js';
import { all, note } from '../platform/db.js';
import { settings, setKv } from '../platform/state.js';
import { comeBack, signedIn, token } from '../platform/google.js';
import { readGroupLink, useGroup } from '../platform/group.js';
import { runQueue, recover } from '../bg/queue.js';
import { addJobs, daily, seedCompanies } from '../bg/work.js';
import { setLang } from '../core/i18n.js';

const queued = async () => (await all('apps')).some(a => a.state === 'queued');
const seen = () => document.visibilityState === 'visible';
let timer = 0,
  looked = 0,
  lock = null;
// The screen stays on only while emails are going out
async function awake(on) {
  try {
    if (on && !lock && seen()) {
      lock = (await navigator.wakeLock?.request('screen')) || null;
      lock?.addEventListener('release', () => {
        lock = null;
      });
    } else if (!on && lock) await lock.release();
  } catch {
    lock = null;
  }
}
export async function beat() {
  clearTimeout(timer);
  let next = 20000;
  if (seen())
    try {
      if ((await queued()) && (await signedIn())) {
        const r = await runQueue();
        await awake(!!r?.sent || !!r?.busy || (!!r?.at && r.at - Date.now() < 12e4));
        next = 3000;
      } else await awake(false);
      if (Date.now() - looked > 20 * 6e4) look();
    } catch (e) {
      await note('error', { where: 'beat', msg: String(e) }).catch(() => {});
    }
  clearTimeout(timer);
  timer = setTimeout(beat, next);
}
function look() {
  looked = Date.now();
  daily().catch(e => note('error', { where: 'daily', msg: String(e) }));
}
const openForm = id => {
  location.hash = `send/form/${id}`;
  return {};
};
const handlers = {
  // Always from the person's own press, so Google's page may open when its permission for the hour has run out
  async tick() {
    if (!(await settings()).rules.paused && (await queued()) && !(await signedIn())) await token({ interactive: true });
    await beat();
    return {};
  },
  watchNow: () => daily(true),
  addJobs: async m => (await addJobs(m.jobs)).map(j => j.id),
  openForm: m => openForm(m.app),
  async startForms(m) {
    await setKv('formQueue', m.ids);
    return openForm(m.ids[0]);
  }
};
hooks.message = async m => {
  const h = handlers[m?.t];
  if (!h) return {};
  try {
    return (await h(m)) ?? {};
  } catch (e) {
    return { error: e.code || 'error', detail: String(e.message || e) };
  }
};
hooks.tell = o => dispatchEvent(new CustomEvent('as-tell', { detail: o }));

export async function boot() {
  const back = await comeBack();
  setLang((await settings()).lang);
  const start = {};
  if (back) {
    if (back.back) location.replace(`#${back.back}`);
    if (back.err) start.err = back.err;
    else start.email = back.email;
  }
  const code = /^#setup\/([\w-]+)$/.exec(location.hash)?.[1];
  if (code) {
    history.replaceState(null, '', `${location.pathname}#today`);
    const g = readGroupLink(code),
      s = await settings();
    if (!g) start.text = ['This link is not complete. Ask for it again.', 'Yeh link poora nahi hai. Dobara mangwao.'];
    else if (s.google.email && g.clientId && g.clientId !== s.google.clientId) start.setup = { use: () => useGroup(g) };
    else {
      await useGroup(g);
      start.text = ['Your group\u2019s settings are in.', 'Group ki settings lag gayi.'];
    }
  }
  await recover();
  await seedCompanies();
  navigator.storage?.persist?.().catch(() => {});
  document.addEventListener('visibilitychange', () => seen() && beat());
  addEventListener('online', beat);
  // A message about sign-in or settings is read first; news about jobs comes after it
  looked = Date.now();
  setTimeout(look, start.email || start.err || start.text ? 6000 : 300);
  setTimeout(beat, 400);
  return start;
}
