// Getting one application ready: CV and letter files, address, checks. Used by the app page and by the background helper page.
import { get, put, patch, del, note, patchKv } from './db.js';
import { context, cvs } from './state.js';
import { buildDoc } from '../core/profile.js';
import { tailorCv, makeLetter, letterText, letterFromText, subjectFor, factCheck } from '../core/tailor.js';
import { matchJob } from '../core/match.js';
import { holds, bestEmail, routeOf, autoOk, UNDO_MINUTES, canMove, isLive } from '../core/rules.js';
import { uid, clean } from '../core/util.js';
import { PHONE } from '../core/where.js';

// The PDF and Word tools are large, so they are loaded when the first file is made or read
let kit = null;
export const docs = () =>
  (kit ||= Promise.all([import('../docs/pdf.js'), import('../docs/word.js'), import('../docs/read.js')]).then(
    ([pdf, word, read]) => {
      const b = chrome.runtime.getURL('');
      pdf.setFontBase(`${b}fonts/`);
      read.setLibBase(b);
      return { ...pdf, ...word, ...read };
    },
    e => {
      kit = null;
      throw e;
    }
  ));
export const PDF = 'application/pdf',
  WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const safe = s =>
  clean(
    String(s || '')
      .normalize('NFKD')
      .replace(/[^\x20-\x7e]/g, '')
      .replace(/[^\w .-]+/g, ' ')
  )
    .replace(/\s+/g, '_')
    .slice(0, 46);
export const photoUrl = async id => {
  const f = id && (await get('files', id));
  if (!f) return '';
  const b = new Uint8Array(await f.blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return `data:${f.type};base64,${btoa(s)}`;
};
export async function makeCv(p, cv, t = {}, { word = true } = {}) {
  const { cvPdf, cvWord, checkExport } = await docs();
  const d = buildDoc(p, cv, t),
    ph = cv.photo ? await photoUrl(p.photo) : '';
  const pdf = await cvPdf(d, cv, ph);
  let w = null,
    check = await checkExport(pdf, null, d, cv);
  if (word) {
    w = await cvWord(d, cv, ph, check.pages);
    check = await checkExport(pdf, w, d, cv);
  }
  return { doc: d, pdf, word: w, check };
}
const today = j =>
  new Date().toLocaleDateString(j.country === 'CA' ? 'en-CA' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
export const letterHead = (p, cv, j, subject) => ({
  name: p.name,
  contacts: buildDoc(p, cv).contacts,
  date: today(j),
  to: ['Hiring Team', [j.company, j.city].filter(Boolean).join(', ')].filter(Boolean).join('\n'),
  subject: clean(subject.replace(`: ${p.name}`, ''))
});
export async function saveFile(name, type, bytes, appId = '', kind = '') {
  const f = {
    id: uid('f'),
    name,
    type,
    blob: new Blob([bytes], { type }),
    size: bytes.length,
    at: new Date().toISOString(),
    appId,
    kind
  };
  await put('files', f);
  return f;
}

export { routeOf, bestEmail } from '../core/rules.js';
export async function prepare(job, { cvId = '', general = false, route = '', auto = false } = {}) {
  const ctx = await context(),
    p = ctx.profile,
    list = await cvs(),
    cv = list.find(c => c.id === cvId) || list[0];
  const old = ctx.apps.find(a => a.jobId === job.id && a.kind !== 'follow' && a.state !== 'cancelled');
  if (old && !['draft', 'needOk', 'failed', 'action'].includes(old.state)) return old;
  const id = old?.id || uid('a'),
    t = tailorCv(p, job),
    made = await makeCv(p, cv, t),
    l = makeLetter(p, job, ctx.s.pattern, { general, via: job.via || '' });
  const subject = subjectFor(p, job, general),
    text = letterText(l);
  const who = safe(p.name) || 'CV',
    what = safe(job.title || 'Application');
  const { letterPdf } = await docs();
  const lp = await letterPdf(l, letterHead(p, cv, job, subject), cv);
  const files = [
    await saveFile(`${who}_CV_${what}.pdf`, PDF, made.pdf, id, 'cv'),
    await saveFile(`${who}_CV_${what}.docx`, WORD, made.word, id, 'cvWord'),
    await saveFile(`${who}_Cover_Letter.pdf`, PDF, lp, id, 'letter')
  ];
  const e = bestEmail(job);
  const m = matchJob(p, job);
  const r = route || routeOf(job);
  const now = new Date().toISOString();
  const a = {
    ...(old || {}),
    id,
    jobId: job.id,
    kind: 'job',
    general,
    job: {
      title: job.title,
      company: job.company,
      city: job.city,
      country: job.country,
      url: job.url,
      applyUrl: job.applyUrl,
      source: job.source,
      signs: job.signs || []
    },
    route: r,
    to: r === 'email' ? e?.email || '' : '',
    toFrom:
      r === 'email' && e
        ? { kind: e.kind, url: e.url, seenAt: e.seenAt || job.addedAt || now, checked: !!e.checked, side: !!e.side }
        : null,
    subject,
    body: text,
    letter: text,
    files: files.map(f => f.id),
    cvId: cv.id,
    score: m.score,
    got: m.got,
    miss: m.miss,
    facts: factCheck(p, text, job),
    pages: made.check.pages,
    exportOk: made.check.ok,
    edited: false,
    state: 'needOk',
    at: old?.at || now,
    outcome: old?.outcome || '',
    hist: [...(old?.hist || []), { at: now, s: 'ready' }]
  };
  if (!made.check.ok)
    a.facts = [...a.facts, { kind: 'file', what: [...made.check.missPdf, ...made.check.missWord].slice(0, 5).join(', ') }];
  const h = holds(a, ctx);
  a.stop = h.stop;
  a.ask = h.ask;
  if (auto && autoOk(a, ctx)) {
    a.state = 'queued';
    a.auto = true;
    a.okAt = now;
    a.notBefore = Date.now() + UNDO_MINUTES * 6e4;
    a.hist.push({ at: now, s: 'queued', by: 'auto' });
  }
  for (const f of old?.files || []) await del('files', f);
  await put('apps', a);
  await note('ready', { app: id, job: a.job });
  return a;
}
// The same letter as a Word file, for forms or people who ask for one
export async function letterAsWord(app) {
  const ctx = await context(),
    list = await cvs(),
    cv = list.find(c => c.id === app.cvId) || list[0];
  const { letterWord } = await docs();
  return letterWord(letterFromText(app.letter), letterHead(ctx.profile, cv, app.job, app.subject), cv);
}
// Edited letter text goes back into the letter file and is checked again
export async function editLetter(app, text, { subject, to } = {}) {
  const ctx = await context(),
    p = ctx.profile,
    list = await cvs(),
    cv = list.find(c => c.id === app.cvId) || list[0];
  const { letterPdf } = await docs();
  const l = letterFromText(text),
    lp = await letterPdf(l, letterHead(p, cv, app.job, subject || app.subject), cv);
  const old = await Promise.all(app.files.map(f => get('files', f)));
  const keep = old.filter(f => f && f.kind !== 'letter').map(f => f.id);
  const nf = await saveFile(old.find(f => f?.kind === 'letter')?.name || 'Cover_Letter.pdf', PDF, lp, app.id, 'letter');
  return patch('apps', app.id, a => {
    if (!['needOk', 'action', 'draft', 'failed'].includes(a.state)) return a;
    const typed = to !== undefined && to !== a.to;
    const b = {
      ...a,
      body: text,
      letter: text,
      subject: subject ?? a.subject,
      files: [...keep, nf.id],
      facts: factCheck(p, text, a.job),
      edited: true,
      ...(typed
        ? { to, toFrom: { kind: 'typed', url: '', seenAt: new Date().toISOString() }, route: to ? 'email' : a.route }
        : {})
    };
    const h = holds(b, ctx);
    return { ...b, stop: h.stop, ask: h.ask };
  });
}
// One yes from the person covers every open question on that email. Hard stops stay.
// On a phone nothing can go later by itself, so an approved email leaves after ten seconds.
export async function approve(ids, { now = false } = {}) {
  const out = { queued: [], held: [] },
    soon = now || PHONE;
  for (const id of ids) {
    const ctx = await context();
    const a = await patch('apps', id, a => {
      if (!a || a.route !== 'email' || !canMove(a.state, 'queued')) return a;
      const h = holds(a, ctx);
      if (h.stop.length) return { ...a, stop: h.stop, ask: h.ask, state: 'needOk' };
      const t = new Date().toISOString();
      return {
        ...a,
        stop: [],
        ask: [],
        state: 'queued',
        okAt: t,
        okFor: h.ask,
        auto: false,
        notBefore: Date.now() + (PHONE ? 1e4 : now ? 0 : UNDO_MINUTES * 6e4),
        rush: soon,
        hist: [...a.hist, { at: t, s: 'queued', by: 'you' }]
      };
    });
    (a?.state === 'queued' ? out.queued : out.held).push(a);
  }
  if (out.queued.length) {
    await patchKv('reviewed', 0, n => n + out.queued.length);
    chrome.runtime.sendMessage({ t: 'tick' }).catch(() => {});
  }
  return out;
}
export const move = (id, state, extra = {}) =>
  patch('apps', id, a =>
    a && canMove(a.state, state)
      ? {
          ...a,
          ...extra,
          state,
          hist: [...a.hist, { at: new Date().toISOString(), s: state, ...(extra.by ? { by: extra.by } : {}) }]
        }
      : a
  );
export const liveFor = (apps, jobId) => apps.find(a => a.jobId === jobId && isLive(a));
