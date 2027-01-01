// The sender. One email at a time, rules checked again at the last moment, and a doubtful send is never repeated by itself.
import { all, get, patch, note, put } from '../platform/db.js';
import { context } from '../platform/state.js';
import { send } from '../platform/google.js';
import { buildMime } from '../core/mime.js';
import { holds, slot, followDue, followText } from '../core/rules.js';
import { uid } from '../core/util.js';
import { T, setLang } from '../core/i18n.js';
const iso = () => new Date().toISOString();
const step = (a, s, x = {}) => ({
  ...a,
  ...x,
  state: s,
  hist: [...(a.hist || []), { at: iso(), s, ...(x.why ? { why: x.why } : {}) }]
});
export const tellUser = (id, title, message, buttons) =>
  chrome.notifications
    .create(id, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/128.png'),
      title,
      message,
      ...(buttons ? { buttons: buttons.map(t => ({ title: t })) } : {})
    })
    .catch(() => {});

// A send that was cut off in the middle may or may not have left. Only the person can look.
export async function recover() {
  for (const a of await all('apps'))
    if (a.state === 'sending' && Date.now() - new Date(a.tryAt || 0).getTime() > 120000) {
      await patch('apps', a.id, x => (x.state === 'sending' ? step(x, 'unknown', { why: 'cutOff' }) : x));
      await note('unknown', { app: a.id });
    }
}
export function runQueue() {
  return navigator.locks.request('queue', { ifAvailable: true }, async l => {
    if (!l) return { busy: true };
    await recover();
    return one();
  });
}
async function one() {
  const ctx = await context(),
    now = Date.now();
  setLang(ctx.s.lang);
  if (ctx.rules.paused) return { wait: 'paused' };
  const q = ctx.apps
    .filter(a => a.state === 'queued')
    .sort((a, b) => (b.rush || 0) - (a.rush || 0) || (a.notBefore || 0) - (b.notBefore || 0));
  let why = {};
  for (const a of q) {
    const h = holds(a, { ...ctx, letterOk: true, reviewed: 9 });
    if (h.stop.length) {
      await patch('apps', a.id, x => (x.state === 'queued' ? step(x, 'action', { stop: h.stop, why: h.stop[0] }) : x));
      continue;
    }
    if (a.auto && (!ctx.rules.auto || !ctx.letterOk)) {
      await patch('apps', a.id, x => (x.state === 'queued' ? step(x, 'needOk', { ask: ['autoOff'], auto: false }) : x));
      continue;
    }
    const practice = ctx.rules.practice,
      s = slot({ ...a, practice }, { rules: a.rush ? { ...ctx.rules, hours: false } : ctx.rules, apps: ctx.apps, now });
    if (s.wait) {
      why = s;
      break;
    }
    if (s.at > now) {
      why = !why.at || s.at < why.at ? s : why;
      continue;
    }
    return deliver(a, ctx, practice);
  }
  return why;
}
async function deliver(a, ctx, practice) {
  const me = ctx.s.google.email;
  if (!me) {
    await wait(a, 'signin');
    return { wait: 'signin' };
  }
  const rows = (await Promise.all((a.files || []).map(f => get('files', f))))
    .filter(Boolean)
    .filter(f => f.kind !== 'cvWord' || ctx.s.word);
  if (a.kind !== 'follow' && !rows.some(f => f.kind === 'cv')) {
    await patch('apps', a.id, x => step(x, 'action', { stop: ['noFiles'], why: 'noFiles' }));
    return {};
  }
  const files = await Promise.all(
    rows.map(async f => ({ name: f.name, type: f.type, bytes: new Uint8Array(await f.blob.arrayBuffer()) }))
  );
  let raw;
  try {
    raw = buildMime({
      from: me,
      fromName: ctx.profile.name,
      to: practice ? me : a.to,
      subject: practice ? `[Practice] ${a.subject}` : a.subject,
      text: practice ? `(Practice email. In real use this goes to ${a.to}.)\n\n${a.body}` : a.body,
      files
    });
  } catch (e) {
    await patch('apps', a.id, x => step(x, 'action', { stop: ['noAddress'], why: e.message }));
    return {};
  }
  const taken = await patch('apps', a.id, x => (x?.state === 'queued' ? step(x, 'sending', { tryAt: iso() }) : x));
  if (taken?.state !== 'sending') return {};
  try {
    const r = await send(raw);
    if (practice) {
      await patch('apps', a.id, x => ({
        ...step(x, 'needOk'),
        practicedAt: iso(),
        hist: [...x.hist, { at: iso(), s: 'practice' }],
        ask: ['practiced']
      }));
      tellUser(
        `p-${a.id}`,
        T('Practice email sent', 'Practice email bheja'),
        T(`Check your own Gmail: ${me}`, `Apne Gmail mein dekho: ${me}`)
      );
      await note('practice', { app: a.id });
      return { sent: a.id, practice };
    }
    await patch('apps', a.id, x => step(x, 'sent', { sentAt: iso(), gmailId: r.id, threadId: r.threadId, why: '' }));
    await note('sent', { app: a.id, to: a.to, job: a.job, gmailId: r.id });
    if (a.kind === 'follow') await patch('apps', a.parent, x => x && { ...x, followed: iso() });
    tellUser(`s-${a.id}`, T('Email sent', 'Email bhej diya'), `${a.job.title || ''}, ${a.job.company}`);
    return { sent: a.id };
  } catch (e) {
    if (['signin', 'signinClosed', 'permission', 'noSendScope'].includes(e.code)) {
      await wait(a, 'signin');
      tellUser(
        'signin',
        T('Gmail needs you', 'Gmail dobara jodo'),
        T(
          'Open Apply Saathi and connect Gmail again. Nothing was sent.',
          'Apply Saathi kholo aur Gmail dobara jodo. Kuch bheja nahi gaya.'
        )
      );
      return { wait: 'signin' };
    }
    if (e.code === 'offline' || e.code === 'limit') {
      await wait(a, e.code, e.code === 'limit' ? 36e5 : 3e5);
      return { wait: e.code };
    }
    const s = e.code === 'maybeSent' ? 'unknown' : 'failed';
    await patch('apps', a.id, x => step(x, s, { why: e.code, detail: String(e.detail || e.message).slice(0, 300) }));
    await note(s, { app: a.id, why: e.code });
    tellUser(
      `x-${a.id}`,
      s === 'unknown' ? T('Please check one email', 'Ek email aap check karo') : T('One email did not go', 'Ek email nahi gaya'),
      `${a.job.title}, ${a.job.company}`
    );
    return { [s]: a.id };
  }
}
const wait = (a, why, ms = 0) =>
  patch('apps', a.id, x =>
    ['sending', 'queued'].includes(x.state)
      ? { ...x, state: 'queued', waiting: why, notBefore: Math.max(x.notBefore || 0, Date.now() + ms) }
      : x
  );
export async function makeFollowUps() {
  const ctx = await context();
  let n = 0;
  for (const a of ctx.apps)
    if (followDue(a, ctx.rules, Date.now()) && !ctx.apps.some(x => x.kind === 'follow' && x.parent === a.id)) {
      await put('apps', {
        id: uid('u'),
        kind: 'follow',
        parent: a.id,
        jobId: a.jobId,
        route: 'email',
        job: a.job,
        to: a.to,
        toFrom: { ...a.toFrom, checked: true },
        subject: `Re: ${a.subject}`,
        body: followText(a, ctx.profile),
        files: ['none'],
        facts: [],
        state: 'needOk',
        stop: [],
        ask: ['followUp'],
        at: iso(),
        hist: [{ at: iso(), s: 'ready' }],
        outcome: ''
      });
      n++;
    }
  return n;
}
