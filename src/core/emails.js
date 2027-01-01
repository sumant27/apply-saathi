// Finding published addresses. Nothing here ever builds or guesses an address.
import { decodeEntities, rootDomain, plainLetters, uniq, htmlToText } from './util.js';

export const EMAIL_RX = /[a-z0-9][a-z0-9._%+'-]*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}/gi;
const FREE =
  /^(gmail|googlemail|yahoo|ymail|rocketmail|hotmail|outlook|live|msn|rediffmail|aol|icloud|me|protonmail|proton|gmx|mail|zoho|yandex)\./i;
export const isFreeMail = e => FREE.test(String(e).split('@')[1] || '');
const JUNK_DOMAIN =
  /(^|\.)(example\.(com|org|net)|sentry\.io|wixpress\.com|sentry-next\.wixpress\.com|domain\.com|email\.com|yourdomain\.\w+|yoursite\.\w+|test\.com|godaddy\.com|schema\.org|w3\.org)$/i;
const JUNK_LOCAL =
  /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|abuse|webmaster|hostmaster|privacy|dpo|legal|unsubscribe|bounce|user|name|your-?name|your-?email|email|test|firstname|lastname|someone)$/i;
const FILE_EXT = /\.(png|jpe?g|gif|webp|svg|css|js|ico|woff2?|pdf)$/i;
const ok = e => {
  const [l, d] = e.split('@');
  return (
    l &&
    d &&
    l.length <= 64 &&
    !JUNK_DOMAIN.test(d) &&
    !JUNK_LOCAL.test(l) &&
    !FILE_EXT.test(e) &&
    !/^[0-9a-f]{24,}$/i.test(l) &&
    !/\.\./.test(e)
  );
};
const tidy = e =>
  e
    .toLowerCase()
    .replace(/^(mailto:|u003e|x22|20)/, '')
    .replace(/^[.'_-]+|[.'_-]+$/g, '');

// careers [at] school (dot) com
const NOT_A_NAME = '(?<![\\w.-])(?!(?:us|me|now|here|online|out|it|on|to|at|is|find|follow|visit)\\s)';
const SPACED = new RegExp(`${NOT_A_NAME}([a-z0-9._%+-]+)\\s*@\\s+([a-z0-9-]+\\.[a-z]{2,})`, 'gi');
const SPACE_BEFORE = new RegExp(`${NOT_A_NAME}([a-z0-9._%+-]+)\\s+@([a-z0-9-]+\\.[a-z]{2,})`, 'gi');
export function unmask(t) {
  return plainLetters(t)
    .replace(/\s*(?:\[|\(|\{|<)\s*(?:at|@)\s*(?:\]|\)|\}|>)\s*/gi, '@')
    .replace(/\s*(?:\[|\(|\{|<)\s*(?:dot|\.)\s*(?:\]|\)|\}|>)\s*/gi, '.')
    .replace(
      /([a-z0-9._-]{2,})\s+at\s+([a-z0-9-]{2,})\s+dot\s+(com|org|net|in|ca|co|edu|io)\b(?:\s+dot\s+(in|uk|ca)\b)?/gi,
      (m, a, b, c, d) => `${a}@${b}.${c}${d ? `.${d}` : ''}`
    )
    .replace(SPACED, '$1@$2')
    .replace(SPACE_BEFORE, '$1@$2');
}
// A page's text with a space for every tag, so "Apply now</a>info@x.com" is never read as one word.
// An address split by tags around its @ is joined first.
const apart = html =>
  htmlToText(
    String(html ?? '')
      .replace(/([a-z0-9._%+-])(?:<[^<>]*>)+@/gi, '$1@')
      .replace(/@(?:<[^<>]*>)+(?=[a-z0-9-]+\.)/gi, '@')
      .replace(/<[^<>]+>/g, ' $& ')
  );
export const cfDecode = h => {
  let o = '';
  const k = parseInt(h.slice(0, 2), 16);
  for (let i = 2; i < h.length; i += 2) o += String.fromCharCode(parseInt(h.slice(i, i + 2), 16) ^ k);
  try {
    return decodeURIComponent(escape(o));
  } catch {
    return o;
  }
};

export function emailsInText(text) {
  return uniq((unmask(decodeEntities(text)).match(EMAIL_RX) || []).map(tidy).filter(ok));
}
export function emailsInHtml(html) {
  const s = String(html ?? ''),
    out = [];
  for (const m of s.matchAll(/data-cfemail=["']([0-9a-f]{6,})["']/gi)) out.push(cfDecode(m[1]));
  for (const m of s.matchAll(/\/cdn-cgi\/l\/email-protection#([0-9a-f]{6,})/gi)) out.push(cfDecode(m[1]));
  for (const m of s.matchAll(/mailto:([^"'?>\s]+)/gi)) {
    try {
      out.push(decodeURIComponent(decodeEntities(m[1])));
    } catch {
      out.push(m[1]);
    }
  }
  out.push(...emailsInText(apart(s)));
  for (const m of s.matchAll(/"email"\s*:\s*"([^"]+@[^"]+)"/gi)) out.push(m[1]);
  return uniq(
    out
      .flatMap(x => x.match(EMAIL_RX) || [])
      .map(tidy)
      .filter(ok)
  );
}

// What do the words around an address say it is for?
// 'invite': a CV may go there. 'side': questions only. 'other': accessibility, privacy, fraud reports and the like. '': it does not say.
const INVITE =
  /\b(send|e-?mail|mail|forward|submit|share|drop|write|attach|upload)\b[^]{0,90}?\b(cvs?|c\.v|resum[eé]s?|résumés?|bio-?datas?|applications?|cover(ing)? letter|profiles?|portfolio|credentials|documents)\b|\b(cvs?|resum[eé]s?|résumés?|bio-?datas?|applications?)\b\s*(to|at|on|:|-|via|by e-?mail)|\bto apply\b|\bapply\b|\binterested\b|\bcandidates? (may|can|should|must)\b/i;
const NEVER =
  /accommodat|accessib|disabilit|\baoda\b|alternat(e|ive) format|privacy|personal (data|information)|fraud|scam|suspicious|phishing|\bfake\b|grievance|harass|unsubscribe|opt[- ]out|\b(media|press) (enquir|inquir|contact)|\bdo(n[\u2019']t| not) (send|e-?mail|submit|forward)/i;
const ASKING =
  /question|know more|more about|quer(y|ies)|concern|inquir|enquir|clarif|more information|further information|details|\bhelp\b|assist|support/i;
const AFTER_NEVER =
  /^\s*[(,-]?\s*(for|to|if|regarding|about)\b[^]{0,60}(accommodat|accessib|disabilit|privacy|fraud|scam|grievance)/i;
const AFTER_ASKING =
  /^\s*\(?(for|regarding|with) (any |all |further |general |more )?(question|quer(y|ies)|inquir|enquir|information|details|clarif)/i;
export function emailUse(email, context) {
  const t = unmask(decodeEntities(context)),
    low = t.toLowerCase(),
    found = [];
  for (let i = low.indexOf(email); i >= 0; i = low.indexOf(email, i + email.length)) {
    const before = t
      .slice(Math.max(0, i - 300), i)
      .split(/[.!?;](?=\s)|\n\s*\n/)
      .pop();
    const lines = before.split('\n');
    // A short line such as "hr@school.in" needs the line above it only when that line leads into it: "Send your CV to:"
    const line = lines.at(-1),
      above = lines.at(-2) || '';
    const words =
      line.trim().length < 12 &&
      (/([:\-\u2013]|\b(to|at|on|via))\s*$/i.test(above) ||
        /\b(send|e-?mail|forward|submit|share)\b.*\b(cv|resum|application)/i.test(above))
        ? `${above} ${line}`
        : line;
    const after = t.slice(i + email.length, i + email.length + 140).split(/[.!?;](?=\s|$)|\n/)[0];
    if (NEVER.test(words)) found.push('other');
    else if (INVITE.test(words)) found.push('invite');
    else if (AFTER_NEVER.test(after)) found.push('other');
    else if (ASKING.test(words) || AFTER_ASKING.test(after)) found.push('side');
    else found.push('');
  }
  return ['invite', '', 'side', 'other'].find(x => found.includes(x)) ?? '';
}
// The page's text with every mailto address written next to the words of its link
export const emailContext = html =>
  apart(
    String(html ?? '').replace(/<a\b[^>]*?href\s*=\s*["']mailto:([^"'?>\s]+)[^>]*>([\s\S]*?)<\/a>/gi, (m, e, w) =>
      w.includes('@') ? ` ${w} ` : ` ${w} ${e} `
    )
  );

// Higher is a better place to send a CV. 0 means: a real address, but not one for applications.
export function emailFit(email, context = '') {
  const l = email.split('@')[0].toLowerCase();
  let n = 20;
  if (/accessib|accommodat|fraud|grievance|unsubscribe/.test(l)) n = 0;
  else if (
    /^(careers?|jobs?|hr|hrd|recruit(ment|ing|er|ers)?|resumes?|cv|hiring|vacanc(y|ies)|talent(acquisition)?|ta|join(us)?|apply|applications?|humanresources?|human\.resources?|staffing|placements?)([._-]?[a-z0-9]{0,14})?$/.test(
      l
    ) ||
    /(^|[._-])(hr|careers?|jobs?|recruit\w*|resume|talent)([._-]|$)/.test(l)
  )
    n = 100;
  else if (/^(principal|director|headoffice|school|academy|college)/.test(l)) n = 55;
  else if (/^(info|contact|contactus|office|admin|mail|hello|enquir(y|ies)|inquir(y|ies)|reception|connect)\b/.test(l)) n = 40;
  else if (
    /^(sales|support|help|helpdesk|customer\w*|service|accounts?|billing|finance|press|media|marketing|admissions?|fees?|complaints?|security|privacy|investors?|feedback|orders?|booking)/.test(
      l
    )
  )
    n = 0;
  else if (/^[a-z]+[._][a-z]+$/.test(l)) n = 30;
  if (!context) return n;
  const use = emailUse(email, context);
  return use === 'other' ? 0 : use === 'invite' ? Math.max(n, 20) + 25 : n;
}
export const rankEmails = (list, context) =>
  list
    .map(e => ({ email: e, fit: emailFit(e, context), ...(context && emailUse(e, context) === 'side' ? { side: true } : {}) }))
    .sort((a, b) => b.fit - a.fit);
// Two findings of the same address become one; the better reason to use it wins
export function joinEmails(old = [], add = []) {
  const m = new Map(old.map(e => [e.email, e]));
  for (const e of add) {
    const o = m.get(e.email);
    if (!o) m.set(e.email, e);
    else if ((o.side && !e.side) || (!!o.side === !!e.side && e.fit > o.fit))
      m.set(e.email, { ...e, ...(o.checked ? { checked: true } : {}) });
  }
  return [...m.values()].sort((a, b) => !!a.side - !!b.side || b.fit - a.fit);
}
export const belongsTo = (email, site) => {
  const d = rootDomain(email.split('@')[1]),
    s = rootDomain(site.includes('/') ? new URL(site).hostname : site);
  return !!d && d === s;
};

// Letters a screenshot reader often mixes up. Shown to the person so they can compare with the picture.
export const ocrDoubt = e => {
  const l = e.split('@')[0] + e.split('@')[1].split('.')[0];
  return uniq(l.match(/rn|vv|cl|[il1|]|[o0]|[5s]|[8b]|[2z]|[-_.]/g) || []).filter(x => /rn|vv|cl|[il1|0-9_]/.test(x));
};

// Pages on a company's own site where a hiring address is usually published
const PAGE = [
  [/career|jobs?\b|vacanc|join[-_ ]?us|work[-_ ]?with|hiring|recruit|opening|employment|rozgar/i, 100],
  [/contact|reach[-_ ]?us|get[-_ ]?in[-_ ]?touch/i, 70],
  [/about|team|who[-_ ]?we|staff|faculty/i, 30]
];
export function hiringLinks(html, base, max = 5) {
  const out = [],
    root = rootDomain(new URL(base).hostname);
  for (const m of String(html ?? '').matchAll(/<a\b[^>]*?href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u;
    try {
      u = new URL(decodeEntities(m[1]), base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(u.protocol) || rootDomain(u.hostname) !== root || FILE_EXT.test(u.pathname)) continue;
    const label = htmlToText(m[2]).slice(0, 80);
    const fit = Math.max(0, ...PAGE.map(([rx, n]) => (rx.test(u.pathname) ? n : 0) || (rx.test(label) ? n - 5 : 0)));
    if (fit) {
      u.hash = '';
      out.push({ url: u.href, fit, label });
    }
  }
  return uniq(
    out.sort((a, b) => b.fit - a.fit || a.url.length - b.url.length),
    x => x.url.replace(/\/$/, '')
  ).slice(0, max);
}
// robots.txt: are we, as an unnamed visitor, asked to stay out of this path?
export function robotsAllows(txt, path) {
  let on = false,
    seen = false;
  const rules = [];
  for (const raw of String(txt ?? '').split('\n')) {
    const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*(#.*)?$/i.exec(raw);
    if (!m) continue;
    const k = m[1].toLowerCase(),
      v = m[2];
    if (k === 'user-agent') {
      if (seen) {
        on = false;
        seen = false;
      }
      if (v === '*') on = true;
    } else if (k === 'allow' || k === 'disallow') {
      seen = true;
      if (on && v) rules.push([k === 'allow', v]);
    }
  }
  let best = [true, ''];
  for (const [a, v] of rules) {
    const rx = new RegExp(
      '^' +
        v
          .replace(/[.+?^{}()|[\]\\]/g, '\\$&')
          .replace(/\*/g, '.*')
          .replace(/\\?\$$/, '$')
    );
    if (rx.test(path) && (v.length > best[1].length || (v.length === best[1].length && a))) best = [a, v];
  }
  return best[0];
}
