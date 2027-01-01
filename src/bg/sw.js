// Background worker: alarms, sending, daily look at company boards, right-click capture, form tabs, notifications
import { all, get, patch, note, kv, setKv, patchKv } from '../platform/db.js';
import { context, answers } from '../platform/state.js';
import { runQueue, recover, tellUser } from './queue.js';
import { addJobs, daily as look, seedCompanies } from './work.js';
import { lookForUpdate } from './update.js';
import { canOpen, hasAccess } from '../platform/net.js';
import { closedSite } from '../core/ats.js';
import { canMove } from '../core/rules.js';
import { formFacts, PER_JOB, knownSystem } from '../core/form.js';
import { b64, rootDomain, hostOf } from '../core/util.js';
import { STRONG_SIGNS } from '../core/parse-job.js';
import { T } from '../core/i18n.js';

const APP = 'app.html',
  iso = () => new Date().toISOString();
export async function openApp(hash = '') {
  const url = chrome.runtime.getURL(APP);
  // One app tab is enough: an open one is brought to the front
  const open = (await chrome.runtime.getContexts({ contextTypes: ['TAB'] })).find(c => c.documentUrl?.startsWith(url));
  if (open) {
    const t = await chrome.tabs
      .update(open.tabId, { active: true, ...(hash ? { url: `${url}#${hash}` } : {}) })
      .catch(() => null);
    if (t) {
      await chrome.windows.update(t.windowId, { focused: true }).catch(() => {});
      return t;
    }
  }
  return chrome.tabs.create({ url: `${url}${hash ? `#${hash}` : ''}` });
}
chrome.runtime.onInstalled.addListener(async d => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'sel', title: 'Apply Saathi: add this text as a job', contexts: ['selection'] });
    chrome.contextMenus.create({ id: 'link', title: 'Apply Saathi: add this link as a job', contexts: ['link'] });
    chrome.contextMenus.create({ id: 'page', title: 'Apply Saathi: add this page as a job', contexts: ['page'] });
  });
  alarms();
  await recover();
  await seedCompanies();
  if (d.reason === 'install') openApp();
});
chrome.runtime.onStartup.addListener(async () => {
  alarms();
  await recover();
});
const alarms = () => {
  chrome.alarms.create('tick', { periodInMinutes: 1, delayInMinutes: 0.5 });
  chrome.alarms.create('hour', { periodInMinutes: 30, delayInMinutes: 2 });
};
chrome.alarms.onAlarm.addListener(a => {
  if (a.name === 'tick') runQueue().catch(e => note('error', { where: 'queue', msg: String(e) }));
  if (a.name === 'hour') {
    daily().catch(e => note('error', { where: 'daily', msg: String(e) }));
    lookForUpdate().catch(() => {});
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const site = closedSite(info.pageUrl || tab?.url || '');
  if (site) {
    await setKv('inbox', { kind: 'closed', site, at: Date.now() });
    return openApp('openings/add');
  }
  if (info.menuItemId === 'sel')
    await setKv('inbox', { kind: 'text', text: info.selectionText, url: info.pageUrl, at: Date.now() });
  else await setKv('inbox', { kind: 'link', url: info.menuItemId === 'link' ? info.linkUrl : info.pageUrl, at: Date.now() });
  openApp('openings/add');
});

// PDF and Word files need a page; this hidden one exists only while it works
async function helper() {
  if (!(await chrome.offscreen.hasDocument()))
    await chrome.offscreen.createDocument({
      url: 'helper.html',
      reasons: ['BLOBS'],
      justification: 'Create CV and cover letter files for applications the person has allowed'
    });
}
const daily = force => look(force, { autopilot });
async function autopilot(ids) {
  if (!ids.length) return;
  await helper();
  const r = await chrome.runtime.sendMessage({ t: 'helper:prepare', ids }).catch(() => null);
  await chrome.offscreen.closeDocument().catch(() => {});
  if (r?.queued?.length)
    tellUser(
      `auto-${r.queued.join(',')}`,
      T(`${r.queued.length} will go by email in 15 minutes`, `${r.queued.length} email 15 minute mein jayenge`),
      T('Press Undo to stop them', 'Rokne ke liye "Wapas lo" dabao'),
      [T('Undo', 'Wapas lo')]
    );
}
chrome.notifications.onButtonClicked.addListener(async id => {
  if (id.startsWith('auto-')) {
    for (const a of id.slice(5).split(','))
      await patch('apps', a, x =>
        x?.state === 'queued'
          ? { ...x, state: 'needOk', auto: false, hist: [...x.hist, { at: iso(), s: 'needOk', by: 'you' }] }
          : x
      );
    chrome.notifications.clear(id);
    openApp('send');
  }
});
chrome.notifications.onClicked.addListener(id => {
  chrome.notifications.clear(id);
  openApp(id === 'new-jobs' ? 'openings' : id === 'signin' ? 'settings/gmail' : id === 'weekly' ? 'track' : 'send');
});

// --- application forms ---
const tabs = async () => (await chrome.storage.session.get('forms')).forms || {};
const setTab = (id, v) =>
  navigator.locks.request('forms', async () => {
    const t = await tabs();
    if (v) t[id] = { ...t[id], ...v };
    else delete t[id];
    await chrome.storage.session.set({ forms: t });
    return t[id];
  });
export async function openForm(appId, { active = true } = {}) {
  const a = await get('apps', appId);
  if (!a) return { error: 'gone' };
  const url = a.job.applyUrl || a.job.url;
  if (canOpen(url) === 'badLink') return { error: 'badLink' };
  const site = closedSite(url);
  const tab = await chrome.tabs.create({ url: 'about:blank', active });
  await setTab(tab.id, { appId, site, url, at: Date.now(), phase: 'open' });
  await chrome.tabs.update(tab.id, { url });
  await patch('apps', appId, x =>
    canMove(x.state, 'formOpen') ? { ...x, state: 'formOpen', hist: [...x.hist, { at: iso(), s: 'formOpen' }] } : x
  );
  return { tab: tab.id, site, access: site ? false : await hasAccess(url) };
}
export async function inject(tabId) {
  const t = (await tabs())[tabId];
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab) return { error: 'gone' };
  const site = closedSite(tab.url || t?.url || '');
  if (site) return { error: 'closed', site };
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['filler.js'], injectImmediately: false });
    return { ok: true };
  } catch (e) {
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['filler.js'] });
      return { ok: true, top: true };
    } catch (e2) {
      return { error: 'permission', detail: String(e2.message) };
    }
  }
}
chrome.tabs.onUpdated.addListener(async (id, ch, tab) => {
  if (ch.status !== 'complete') return;
  const t = (await tabs())[id];
  if (!t || !/^https?:/.test(tab.url || '') || closedSite(tab.url)) return;
  if (!(await hasAccess(tab.url))) return;
  await inject(id);
});
chrome.tabs.onRemoved.addListener(async id => {
  const t = (await tabs())[id];
  if (!t) return;
  await setTab(id, null);
  if (t.phase === 'pressed')
    await patch('apps', t.appId, x =>
      x?.state === 'formOpen' ? { ...x, state: 'unknown', why: 'formClosed', hist: [...x.hist, { at: iso(), s: 'unknown' }] } : x
    );
});
async function nextForm(after) {
  const q = (await kv('formQueue', [])).filter(x => x !== after);
  await setKv('formQueue', q);
  if (!q.length) return { done: true };
  return openForm(q[0]);
}

// Answers the person typed themselves, kept for the next form. Private ones only when they ticked that box.
const remember = t => {
  const l = (t.keep || []).filter(x => x.q && x.a && !PER_JOB.test(x.q) && (x.sensitive ? t.remS === true : t.rem !== false));
  return l.length
    ? patchKv('answers', {}, v => {
        const o = { ...v };
        for (const x of l) o[x.k] = { q: x.q, a: x.a, sensitive: !!x.sensitive, at: iso() };
        return o;
      })
    : null;
};
const joinAnswers = (old = [], list = []) => [...old.filter(x => !list.some(y => y.k === x.k)), ...list].slice(0, 60);
const handlers = {
  tick: () => runQueue(),
  watchNow: () => daily(true),
  openApp: m => openApp(m.hash),
  openForm: m => openForm(m.app),
  addJobs: async m => (await addJobs(m.jobs)).map(j => j.id),
  startForms: async m => {
    await setKv('formQueue', m.ids);
    return openForm(m.ids[0]);
  },
  fillTab: async m => {
    // The person asked for this page, so this page is allowed. A finished form in the same tab is over.
    const t = (await tabs())[m.tab],
      root = rootDomain(hostOf(m.url || '')),
      going = t && t.phase === 'open';
    await setTab(m.tab, {
      ...(going ? {} : { appId: '', keep: [], phase: 'open', at: Date.now() }),
      allow: [...new Set([...(t?.allow || []), root])]
    });
    return inject(m.tab);
  },
  // from the form helper inside a page this app opened or the person asked it to fill
  // Details go only to frames of the site the person chose, or of a known application system. Anywhere else the person is asked first.
  'form:data': async (m, snd) => {
    const t = (await tabs())[snd.tab?.id];
    if (!t) return { error: 'notOurs' };
    const ctx = await context(),
      a = t.appId ? await get('apps', t.appId) : null;
    const host = hostOf(snd.url || ''),
      root = rootDomain(host);
    const mine = [a?.job.applyUrl, a?.job.url].filter(Boolean).map(u => rootDomain(hostOf(u)));
    const risky = (a?.job.signs || []).some(s => STRONG_SIGNS.includes(s));
    const fine = (t.allow || []).includes(root) || (!risky && (mine.includes(root) || knownSystem(host)));
    if (!fine)
      return { ask: host, lang: ctx.s.lang, phase: t.phase, app: a && { id: a.id, title: a.job.title, company: a.job.company } };
    const fs = a ? (await Promise.all(a.files.map(f => get('files', f)))).filter(Boolean) : [];
    const pick = k => fs.find(f => f.kind === k);
    const pack = async f => f && { name: f.name, type: f.type, data: b64(await f.blob.arrayBuffer()) };
    const base = a ? null : await get('files', 'mainCv');
    const q = await kv('formQueue', []);
    return {
      lang: ctx.s.lang,
      phase: t.phase,
      top: snd.frameId === 0,
      app: a && { id: a.id, title: a.job.title, company: a.job.company, letter: a.letter },
      left: Math.max(0, q.length - 1),
      docs: (await all('files')).filter(f => f.kind === 'doc').map(f => ({ id: f.id, name: f.name })),
      facts: formFacts(ctx.profile, a),
      answers: await answers(),
      cv: await pack(pick('cv') || base),
      letter: await pack(pick('letter'))
    };
  },
  'form:allow': async (m, snd) => {
    const t = (await tabs())[snd.tab?.id];
    if (!t) return;
    const root = rootDomain(hostOf(snd.url || ''));
    await setTab(snd.tab.id, { allow: [...new Set([...(t.allow || []), root])] });
    return { ok: true };
  },
  'form:attach': async (m, snd) => {
    if (!(await tabs())[snd.tab?.id]) return;
    const f = await get('files', m.doc);
    if (f?.kind !== 'doc') return;
    await chrome.tabs
      .sendMessage(
        snd.tab.id,
        { t: 'form:attach', id: m.id, file: { name: f.name, type: f.type, data: b64(await f.blob.arrayBuffer()) } },
        { frameId: m.frame }
      )
      .catch(() => {});
    return { ok: true };
  },
  'form:report': async (m, snd) => {
    const id = snd.tab?.id;
    if (!(await tabs())[id]) return;
    await chrome.tabs.sendMessage(id, { t: 'form:show', frame: snd.frameId, r: m.r }, { frameId: 0 }).catch(() => {});
  },
  'form:focus': async (m, snd) => {
    await chrome.tabs.sendMessage(snd.tab.id, { t: 'form:goto', id: m.id }, { frameId: m.frame }).catch(() => {});
  },
  // answers from one step of a longer form, kept until the whole form is submitted
  'form:keep': async (m, snd) => {
    const t = (await tabs())[snd.tab?.id];
    if (t) await setTab(snd.tab.id, { keep: joinAnswers(t.keep, m.list) });
  },
  'form:pressed': async (m, snd) => {
    const t = (await tabs())[snd.tab?.id];
    if (!t) return;
    await setTab(snd.tab.id, { phase: 'pressed', pressedAt: Date.now(), keep: joinAnswers(t.keep, m.list) });
    if (t.appId) await patch('apps', t.appId, x => x && { ...x, pressedAt: iso() });
  },
  'form:thanks': async (m, snd) => {
    const t = (await tabs())[snd.tab?.id];
    if (t?.phase !== 'pressed') return { ignored: true };
    await setTab(snd.tab.id, { phase: 'done', keep: [] });
    await remember(t);
    if (!t.appId) return { ok: true };
    await patch('apps', t.appId, x =>
      x && canMove(x.state, 'confirmed')
        ? {
            ...x,
            state: 'confirmed',
            submittedAt: iso(),
            proof: { text: String(m.text).slice(0, 240), url: snd.tab.url },
            hist: [...x.hist, { at: iso(), s: 'confirmed' }]
          }
        : x
    );
    await note('confirmed', { app: t.appId });
    return { ok: true };
  },
  'form:mark': async (m, snd) => {
    const t = (await tabs())[snd.tab?.id];
    if (!t?.appId) return;
    const s = m.ok ? 'submitted' : 'action';
    await setTab(snd.tab.id, { phase: 'done', keep: [] });
    if (m.ok) await remember(t);
    await patch('apps', t.appId, x =>
      x && canMove(x.state, s)
        ? {
            ...x,
            state: s,
            ...(m.ok ? { submittedAt: iso() } : { why: 'formLeft' }),
            hist: [...x.hist, { at: iso(), s, by: 'you' }]
          }
        : x
    );
    await note(s, { app: t.appId });
    return { ok: true };
  },
  'form:next': async (m, snd) => {
    const t = (await tabs())[snd.tab?.id];
    return nextForm(t?.appId);
  },
  'form:pref': async (m, snd) => {
    if ((await tabs())[snd.tab?.id]) await setTab(snd.tab.id, { rem: !!m.rem, remS: !!m.remS });
  }
};
chrome.runtime.onMessage.addListener((m, snd, reply) => {
  if (snd.id !== chrome.runtime.id || !m?.t || m.t.startsWith('helper:')) return false;
  const inPage = !!snd.tab && !snd.url?.startsWith(chrome.runtime.getURL(''));
  if (inPage && !m.t.startsWith('form:')) return false;
  const h = handlers[m.t];
  if (!h) return false;
  Promise.resolve(h(m, snd)).then(
    r => reply(r ?? {}),
    e => reply({ error: e.code || 'error', detail: String(e.message || e) })
  );
  return true;
});
if (__TEST__) globalThis.asTest = { runQueue, daily, openForm, inject, autopilot };
