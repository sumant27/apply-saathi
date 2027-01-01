// Small helpers shared by every part of the app. No DOM, so they also run in the service worker and in Node tests.
export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const clean = s =>
  String(s ?? '')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
export const norm = s =>
  clean(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
export const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const uniq = (a, key = x => x) => {
  const seen = new Set();
  return a.filter(x => {
    const k = key(x);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const sum = a => a.reduce((x, y) => x + y, 0);
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const titleCase = s => clean(s).replace(/\b([a-z])([a-z]*)/gi, (m, a, b) => a.toUpperCase() + b.toLowerCase());

const ENT = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '\u2013',
  mdash: '\u2014',
  rsquo: '\u2019',
  lsquo: '\u2018',
  ldquo: '\u201c',
  rdquo: '\u201d',
  bull: '\u2022',
  hellip: '\u2026',
  middot: '\u00b7',
  reg: '\u00ae',
  trade: '\u2122',
  copy: '\u00a9',
  eacute: '\u00e9',
  commat: '@',
  period: '.',
  zwnj: '',
  shy: ''
};
export const decodeEntities = s =>
  String(s ?? '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });
export function htmlToText(html) {
  let s = String(html ?? '');
  if (/&lt;\/?(p|div|ul|li|br|h\d|strong|span)\b/i.test(s) && !/<(p|div|ul|li|br|h\d)\b/i.test(s)) s = decodeEntities(s);
  s = s
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<li\b[^>]*>/gi, '\n\u2022 ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(
      /<\/(p|div|li|ul|ol|h[1-6]|tr|section|article|header|footer|nav|main|aside|form|fieldset|address|button|option|blockquote|pre|figure|figcaption|summary|details|table|dl|dd|dt)>/gi,
      '\n'
    )
    .replace(
      /<(p|div|h[1-6]|tr|section|article|header|footer|nav|main|aside|form|fieldset|address|button|blockquote|pre|figure|summary|table|dl)\b[^>]*>/gi,
      '\n'
    )
    .replace(/<\/t[dh]>/gi, ' \t')
    .replace(/<\/a>(?=[\w<])/gi, ' ')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(s)
    .split('\n')
    .map(clean)
    .filter((l, i, a) => (l && l !== '\u2022') || (a[i - 1] && i < a.length - 1))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// '2021-04' -> 'Apr 2021', '2021' -> '2021', 'present' -> 'Present'
export function ymText(v) {
  if (!v) return '';
  if (/^present$/i.test(v)) return 'Present';
  const m = /^(\d{4})(?:-(\d{1,2}))?$/.exec(v);
  return m ? (m[2] ? `${MONTH_NAMES[+m[2] - 1]} ${m[1]}` : m[1]) : clean(v);
}
export const rangeText = (a, b) => {
  const x = ymText(a),
    y = ymText(b);
  return x && y ? (x === y ? x : `${x} \u2013 ${y}`) : x || y;
};
// Any way people write one date -> 'YYYY-MM' | 'YYYY' | 'present' | ''
export function parseYm(t) {
  const s = norm(t).replace(/[.,']/g, ' ').trim();
  if (!s) return '';
  if (/^(present|current|currently|now|till date|til date|till now|to date|today|ongoing|continuing|pursuing|date)$/.test(s))
    return 'present';
  let m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s*(?:\d{1,2}(?:st|nd|rd|th)?\s+)?(\d{4}|\d{2})\b/.exec(
    s
  );
  if (m) {
    const y = m[2].length === 2 ? (+m[2] > 60 ? 1900 : 2000) + +m[2] : +m[2];
    return `${y}-${String(MONTHS.indexOf(m[1].slice(0, 3)) + 1).padStart(2, '0')}`;
  }
  m = /\b(\d{1,2})[/-](\d{4})\b/.exec(s);
  if (m && +m[1] <= 12) return `${m[2]}-${m[1].padStart(2, '0')}`;
  m = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(s);
  if (m && +m[2] <= 12) return `${m[3]}-${m[2].padStart(2, '0')}`;
  m = /\b(\d{4})-(\d{1,2})\b/.exec(s);
  if (m && +m[2] <= 12) return `${m[1]}-${m[2].padStart(2, '0')}`;
  m = /\b((?:19|20)\d{2})\b/.exec(s);
  return m ? m[1] : '';
}
export const ymNum = (v, now = new Date(), end = false) => {
  if (!v) return null;
  if (v === 'present') return now.getFullYear() * 12 + now.getMonth();
  const m = /^(\d{4})(?:-(\d{1,2}))?/.exec(v);
  return m ? +m[1] * 12 + (m[2] ? +m[2] - 1 : end ? 11 : 0) : null;
};

// CSV that survives quotes, commas and line breaks inside cells
export function parseCsv(text) {
  const rows = [];
  let row = [],
    cell = '',
    q = false;
  const s = String(text ?? '')
    .replace(/^\ufeff/, '')
    .replace(/\r\n?/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter(r => r.some(c => clean(c)));
}
export const toCsv = rows =>
  rows
    .map(r =>
      r
        .map(c => {
          const s = String(c ?? '');
          const v = /^[=+\-@\t]/.test(s) ? `'${s}` : s;
          return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
        })
        .join(',')
    )
    .join('\r\n');

export async function hash(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)]
    .slice(0, 12)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}
export function b64(bytes) {
  let s = '';
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}
const SECOND = {
  in: /^(co|net|org|ac|edu|gov|res|nic|firm|gen|ind|com)$/,
  ca: /^(on|bc|ab|mb|sk|qc|ns|nb|pe|nl|gc|co)$/,
  '*': /^(co|com|org|net|ac|edu|gov)$/
};
export function rootDomain(host) {
  const p = String(host || '')
    .toLowerCase()
    .replace(/^www\./, '')
    .split('.');
  if (p.length <= 2) return p.join('.');
  return (
    p[p.length - 1].length === 2 && (SECOND[p[p.length - 1]] || SECOND['*']).test(p[p.length - 2]) ? p.slice(-3) : p.slice(-2)
  ).join('.');
}
export function safeUrl(u, base) {
  try {
    const x = new URL(u, base);
    return /^https?:$/.test(x.protocol) ? x.href : '';
  } catch {
    return '';
  }
}
// Company names compared without 'Pvt Ltd', punctuation and case
export const coKey = s =>
  norm(s)
    .replace(/&/g, ' and ')
    .replace(
      /\b(pvt|private|ltd|limited|inc|incorporated|llc|llp|corp|corporation|co|company|plc|gmbh|the|india|canada|technologies|technology|solutions|services|group)\b\.?/g,
      ' '
    )
    .replace(/[^a-z0-9\u0900-\u0a7f]+/g, ' ')
    .trim() || norm(s);
export const sameCo = (a, b) => {
  const x = coKey(a),
    y = coKey(b);
  return (
    !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 4 && (` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `))))
  );
};
export const ago = (iso, now = Date.now()) => {
  const d = Math.floor((now - new Date(iso).getTime()) / 864e5);
  return isNaN(d)
    ? ''
    : d <= 0
      ? 'today'
      : d === 1
        ? 'yesterday'
        : d < 30
          ? `${d} days ago`
          : d < 365
            ? `${Math.round(d / 30)} months ago`
            : 'over a year ago';
};
