// The sending rules. Pure functions: given one application and the current state, may it go, and when?
import { norm, sameCo, rootDomain } from './util.js';
import { isFreeMail, belongsTo } from './emails.js';
import { STRONG_SIGNS } from './parse-job.js';
import { closedSite } from './ats.js';
import { PHONE } from './where.js';

export const HARD_DAILY_MAX = 20; // no setting can raise this
export const UNDO_MINUTES = 15;
// Shortest pause between two emails. A phone page sends only while the person keeps it open, so there the pause is one minute.
export const GAP_MINUTES = PHONE ? 1 : 4;
export const defaultRules = () => ({
  paused: false,
  practice: true,
  auto: false,
  autoConsentAt: '',
  autoScore: 70,
  perDay: 5,
  hours: true,
  from: 9,
  to: 17,
  sat: true,
  blocked: [],
  followUp: true,
  followDays: 7
});

// One set of states for every route. 'sent' is never called delivered, and 'submitted' is never called confirmed.
export const STATES = [
  'draft',
  'needOk',
  'queued',
  'sending',
  'sent',
  'formOpen',
  'submitted',
  'confirmed',
  'unknown',
  'failed',
  'action',
  'cancelled'
];
const NEXT = {
  draft: ['needOk', 'queued', 'formOpen', 'action', 'cancelled', 'submitted'],
  needOk: ['queued', 'cancelled', 'formOpen', 'action', 'draft', 'submitted'],
  queued: ['sending', 'needOk', 'cancelled', 'action', 'draft'],
  sending: ['sent', 'unknown', 'failed', 'queued'],
  sent: ['confirmed'],
  formOpen: ['submitted', 'confirmed', 'action', 'cancelled', 'unknown', 'formOpen'],
  submitted: ['confirmed', 'formOpen'],
  confirmed: [],
  unknown: ['sent', 'submitted', 'confirmed', 'needOk', 'cancelled', 'formOpen'],
  failed: ['needOk', 'queued', 'cancelled', 'formOpen'],
  action: ['needOk', 'queued', 'formOpen', 'cancelled', 'submitted', 'draft'],
  cancelled: ['needOk', 'draft', 'formOpen']
};
export const canMove = (a, b) => a === b || (NEXT[a] || []).includes(b);
export const OUTCOMES = ['', 'acknowledged', 'interview', 'offer', 'rejected', 'noReply', 'withdrawn'];
export const isDone = a => ['sent', 'submitted', 'confirmed'].includes(a.state);
export const isLive = a => !['cancelled', 'failed', 'draft'].includes(a.state);

// --- time at the employer's side ---
const ZONE = [
  [/vancouver|surrey|burnaby|british columbia|,\s*BC\b/i, 'America/Vancouver'],
  [/calgary|edmonton|alberta|,\s*AB\b/i, 'America/Edmonton'],
  [/winnipeg|manitoba|,\s*MB\b/i, 'America/Winnipeg'],
  [/regina|saskatoon|saskatchewan|,\s*SK\b/i, 'America/Regina'],
  [/halifax|nova scotia|new brunswick|,\s*(NS|NB)\b/i, 'America/Halifax']
];
export const zoneFor = j =>
  j.country === 'CA'
    ? (ZONE.find(([rx]) => rx.test(j.city || '')) || [0, 'America/Toronto'])[1]
    : j.country === 'IN' || !j.country
      ? 'Asia/Kolkata'
      : 'Asia/Kolkata';
const fmt = new Map();
export function localParts(ms, tz) {
  if (!fmt.has(tz))
    fmt.set(
      tz,
      new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hourCycle: 'h23'
      })
    );
  const o = Object.fromEntries(
    fmt
      .get(tz)
      .formatToParts(new Date(ms))
      .map(x => [x.type, x.value])
  );
  return { h: +o.hour, m: +o.minute, wd: o.weekday, day: `${o.year}-${o.month}-${o.day}` };
}
export function openNow(ms, tz, r, country) {
  const l = localParts(ms, tz);
  if (l.wd === 'Sun' || (l.wd === 'Sat' && !(r.sat && country !== 'CA'))) return false;
  return l.h >= r.from && l.h < r.to;
}
export function nextOpen(ms, tz, r, country) {
  if (!r.hours) return ms;
  let t = ms;
  if (openNow(t, tz, r, country)) return t;
  t = Math.ceil(t / 9e5) * 9e5;
  for (let i = 0; i < 4 * 24 * 9; i++, t += 9e5) if (openNow(t, tz, r, country)) return t;
  return ms;
}

const DAY = 864e5;
export const blockedHit = (r, co, email = '') =>
  r.blocked.find(b =>
    b.includes('.') && !b.includes(' ')
      ? rootDomain(email.split('@')[1] || '') === rootDomain(b.replace(/^@/, ''))
      : sameCo(b, co)
  ) || '';
export function duplicateOf(a, apps) {
  const t = norm(a.job.title)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return (
    apps.find(
      x =>
        x.id !== a.id &&
        x.kind !== 'follow' &&
        isLive(x) &&
        ((a.to &&
          x.to &&
          norm(a.to) === norm(x.to) &&
          norm(x.job.title)
            .replace(/[^a-z0-9]+/g, ' ')
            .trim() === t) ||
          (sameCo(a.job.company, x.job.company) &&
            (norm(x.job.title)
              .replace(/[^a-z0-9]+/g, ' ')
              .trim() === t ||
              (a.general && x.general))) ||
          (a.jobId && a.jobId === x.jobId))
    ) || null
  );
}
export const sentToday = (apps, now, tz = Intl.DateTimeFormat().resolvedOptions().timeZone) => {
  const d = localParts(now, tz).day;
  // An email that may have gone counts as gone
  const at = a => a.sentAt || (a.state === 'unknown' && a.route === 'email' ? a.tryAt : '');
  return apps.filter(a => at(a) && localParts(new Date(at(a)).getTime(), tz).day === d && !a.practiceSent).length;
};

// Why an email must stop for the person. 'stop' cannot be approved away; 'ask' needs one yes for this email.
export function holds(a, { rules: r, apps, profile, letterOk, sends = 0, reviewed = 0 }) {
  const stop = [],
    ask = [],
    j = a.job,
    mail = (a.route || 'email') === 'email';
  if (mail && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(a.to || '')) stop.push('noAddress');
  if (profile.unchecked?.length) stop.push('unchecked');
  if (!a.files?.length) stop.push('noFiles');
  const b = blockedHit(r, j.company, a.to);
  if (b) stop.push('blocked');
  const d = duplicateOf(a, apps);
  if (d) stop.push('duplicate');
  if (a.facts?.length) stop.push('facts');
  if (!mail) {
    if ((j.signs || []).some(s => STRONG_SIGNS.includes(s))) ask.push('scam');
    return { stop: [...new Set(stop)], ask, dup: d };
  }
  if (a.general && a.toFrom?.kind !== 'site' && a.toFrom?.kind !== 'ad' && a.toFrom?.kind !== 'post')
    ask.push('generalUninvited');
  const k = a.toFrom?.kind;
  if (k === 'hunter') ask.push('fromHunter');
  else if (k === 'typed') ask.push('typedAddress');
  else if (k === 'post' && !a.toFrom.checked) ask.push('checkAddress');
  else if (!['ad', 'site', 'post'].includes(k)) ask.push('noSource');
  if (a.toFrom?.side) ask.push('sideAddress');
  if (j.country === 'CA' && k === 'hunter' && !(a.toFrom.url && belongsTo(a.to, a.toFrom.url))) stop.push('canadaHunter');
  if ((j.signs || []).some(s => STRONG_SIGNS.includes(s))) ask.push('scam');
  if (isFreeMail(a.to || '') && !/school|academy|clinic|shop|store|tuition|coaching/i.test(j.company || '')) ask.push('freeMail');
  if (a.score != null && a.score < 35 && a.kind !== 'follow') ask.push('lowMatch');
  if (!letterOk) ask.push('letterNew');
  else if (reviewed < 3) ask.push('firstThree');
  if (a.edited) ask.push('edited');
  return { stop: [...new Set(stop)], ask: [...new Set(ask)], dup: d };
}
// When may this approved email leave? Returns {at} or {wait: code}
export function slot(a, { rules: r, apps, now }) {
  if (r.paused) return { wait: 'paused' };
  const limit = Math.min(HARD_DAILY_MAX, Math.max(1, r.perDay || 1));
  if (!a.practice && sentToday(apps, now) >= limit) return { wait: 'dayFull' };
  const last = Math.max(0, ...apps.filter(x => x.sentAt).map(x => new Date(x.sentAt).getTime()));
  let t = Math.max(now, a.notBefore || 0, last + GAP_MINUTES * 6e4);
  if (!a.practice) t = nextOpen(t, zoneFor(a.job), r, a.job.country);
  return { at: t };
}
export const autoOk = (a, ctx) => {
  const { rules: r } = ctx;
  if (!r.auto || !r.autoConsentAt || r.paused) return false;
  if ((a.score ?? 0) < r.autoScore || a.route !== 'email') return false;
  const h = holds(a, ctx);
  return !h.stop.length && !h.ask.length;
};
export const followDue = (a, r, now) =>
  r.followUp &&
  a.state === 'sent' &&
  a.kind !== 'follow' &&
  !a.outcome &&
  !a.followed &&
  !a.practiceSent &&
  now - new Date(a.sentAt).getTime() >= r.followDays * DAY &&
  now - new Date(a.sentAt).getTime() < 45 * DAY;
export const followText = (a, p) =>
  `Dear Hiring Team,\n\nI applied for the ${a.job.title || 'open'} position${a.job.company ? ` at ${a.job.company}` : ''} on ${new Date(a.sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}, and I am still interested. Could you let me know if you need anything more from me?\n\nRegards,\n${[p.name, p.phone].filter(Boolean).join('\n')}`;

// The best published address. One given only for questions comes last.
export const bestEmail = j => (j.emails || []).filter(x => x.fit > 0).sort((a, b) => !!a.side - !!b.side || b.fit - a.fit)[0];
// The first usable address decides the route. An address for questions does not replace a form.
export function routeOf(j) {
  const e = bestEmail(j),
    link = j.applyUrl || j.url,
    own = link && !closedSite(link);
  if (e && !(e.side && own && j.hasForm !== false)) return 'email';
  return link ? (own ? 'form' : 'manual') : 'none';
}
