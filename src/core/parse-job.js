// Understanding a job: from a page, pasted text, a screenshot's text, a sheet row or an API
import {
  clean,
  norm,
  htmlToText,
  decodeEntities,
  uniq,
  safeUrl,
  rootDomain,
  hostOf,
  parseCsv,
  coKey,
  titleCase
} from './util.js';
import { emailsInText, emailsInHtml, rankEmails, emailContext, emailUse, isFreeMail } from './emails.js';
import { FAMILIES } from './skills.js';
import { countryOf, countryInText } from './place.js';
import { CITY_RX } from './parse-cv.js';
import { workMode } from './ats.js';

const ROLE = new RegExp(
  Object.values(FAMILIES)
    .map(f => f.rx.source)
    .filter(s => s !== '$^')
    .join('|') +
    '|\\b(intern|trainee|executive|officer|manager|lead|head|analyst|consultant|associate|specialist|engineer|designer|representative|operator|helper|supervisor|worker|staff|librarian|counsell?or|coach|accountant)\\b',
  'i'
);
export { countryOf };
export const cityName = s => {
  const m = CITY_RX.exec(String(s ?? ''));
  return m ? titleCase(m[0]) : '';
};

export function yearsNeeded(text) {
  const t = norm(text).replace(/[\u2013\u2014]/g, '-');
  let m = /(\d{1,2})\s*(?:-|to)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)/.exec(t);
  if (m && +m[1] < 30 && +m[2] < 40) return { min: +m[1], max: +m[2] };
  m =
    /(?:minimum|min\.?|at ?least|over|more than)\s*(?:of\s*)?(\d{1,2})\s*\+?\s*(?:years?|yrs?)/.exec(t) ||
    /(\d{1,2})\s*\+\s*(?:years?|yrs?)/.exec(t) ||
    /(\d{1,2})\s*(?:years?|yrs?)(?:'|\u2019)?\s*(?:of\s+)?(?:\w+\s+){0,3}(?:experience|exp\b)/.exec(t) ||
    /experience\s*[:\-]?\s*(\d{1,2})\s*(?:years?|yrs?)/.exec(t);
  if (m && +m[1] < 30) return { min: +m[1], max: null };
  if (/\b(fresher|freshers|no experience|entry[- ]level|recent graduate)\b/.test(t)) return { min: 0, max: 1 };
  return null;
}
export const closingDate = t => {
  const m =
    /(?:last date|apply (?:by|before)|closing date|deadline|closes? on|walk[- ]?in (?:on|date))\s*(?:to apply|for application|of application|is)?\s*[:\-]?\s*(?:on\s+)?((?:\d{1,2}(?:st|nd|rd|th)?[\s/-](?:[a-z]{3,9}|\d{1,2})[\s,/-]+\d{2,4})|(?:[a-z]{3,9}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}))/i.exec(
      String(t ?? '')
    );
  return m ? clean(m[1]) : '';
};
const SAL =
  /(?:(?:salary|ctc|pay|package|stipend|wage)[^\n]{0,24}?)?((?:₹|rs\.?|inr|cad|c\$|\$)\s*[\d,.]+\s*(?:k|lakh|lac|lpa|l)?(?:\s*(?:-|to|\u2013)\s*(?:₹|rs\.?|inr|cad|c\$|\$)?\s*[\d,.]+\s*(?:k|lakhs?|lacs?|lpa|l)?)?(?:\s*(?:\/|per|an?|p\.?)\s*(?:hour|hr|month|year|annum|m|a)\b\.?)?|\d[\d.]*\s*(?:-|to|\u2013)\s*\d[\d.]*\s*(?:lpa|lakhs?|lacs?)(?: per annum)?)/i;
export const salaryOf = t => {
  const m = SAL.exec(String(t ?? ''));
  return m ? clean(m[1]) : '';
};

// Warning signs. They warn; the person decides.
export function scamSigns(j) {
  const t = `${j.title} ${j.text}`,
    out = [];
  if (
    (/\b(registration|processing|security|training|refundable|joining|application|interview|uniform|laptop|id ?card)\s*(fee|fees|deposit|charges?|amount|money)\b/i.test(
      t
    ) &&
      !/\b(no|without|never|not)\b[^.]{0,30}\b(fee|fees|deposit|charges?)\b/i.test(t)) ||
    /\bpay\b[^.]{0,30}\b(to (confirm|book|reserve)|before (joining|interview))\b/i.test(t)
  )
    out.push('fee');
  if (
    /\b(aadhaa?r|pan card|bank (account|details)|passport (copy|scan)|sin number|social insurance|otp|cheque)\b/i.test(t) &&
    /\b(send|share|submit|provide|whatsapp|deposit)\b/i.test(t)
  )
    out.push('papers');
  if (
    /\b(earn|income|salary)\b[^.]{0,40}\b(per day|daily|weekly)\b/i.test(t) &&
    /\b(work from home|no experience|part[- ]?time|typing|copy paste|data entry|like and subscribe|telegram)\b/i.test(t)
  )
    out.push('easyMoney');
  if (/\b(telegram|whatsapp)\b[^.]{0,30}\b(only|interview|hr)\b/i.test(t) && !(j.emails || []).some(e => !isFreeMail(e.email)))
    out.push('chatOnly');
  if (
    (j.emails || []).length &&
    j.emails.every(e => isFreeMail(e.email)) &&
    j.company &&
    !/school|academy|clinic|shop|store|tuition|coaching/i.test(j.company)
  )
    out.push('freeMail');
  if (/\b(100%|guaranteed|confirm(ed)?)\s*(job|placement|selection|visa|lmia)\b/i.test(t)) out.push('guarantee');
  return uniq(out);
}
export const STRONG_SIGNS = ['fee', 'papers', 'easyMoney', 'guarantee'];

const label = (t, rx) => {
  const m = new RegExp(`(?:^|\\n|\\s{2,}|[|.])\\s*(?:${rx})\\s*[:\\-\\u2013]\\s*([^\\n|]{2,90})`, 'i').exec(t);
  return m ? clean(m[1]).replace(/[.,;]$/, '') : '';
};
const NOT_TITLE =
  /^(we are|we're|urgent|hiring|job|jobs|vacanc|career|walk|opening|apply|send|contact|salary|location|about|dear|hello|hi|note|dm|comment|follow|share|like|#|http|requirement|required|position|experience|qualification)/i;
function titleFrom(t) {
  const l = label(t, 'job title|position|role|designation|post|vacancy|job role|profile|opening for|hiring for');
  if (l && l.length < 80) return l.split(/\s{3,}|,\s*(?:location|experience|salary)/i)[0];
  let m =
    /(?:we(?:'|\u2019)?\s?a?re (?:currently )?(?:hiring|looking for|seeking)|now hiring|hiring|looking for|urgent(?:ly)? (?:requirement|required|hiring)(?: of| for)?|requires?|wanted|vacanc(?:y|ies) for|openings? for|recruiting|required)\s*[:!\-\u2013]*\s*(?:an?\s+|the\s+|experienced\s+)?([a-z][\w&/+.# ()-]{2,70})/i.exec(
      t
    );
  if (m && /^[A-Z]/.test(m[1])) {
    const x = clean(m[1].split(/\s+(?:at|in|for|with|to|who|having|@|on)\s|[.!:]\s|\s-\s|,/)[0]);
    if (x && (ROLE.test(x) || x.split(' ').length <= 5) && !/^(urgent|now|immediately|candidates?|people|you)$/i.test(x))
      return x;
  }
  const line = t
    .split('\n')
    .map(clean)
    .find(x => x.length < 75 && ROLE.test(x) && !NOT_TITLE.test(x) && !/@|http/.test(x));
  return line
    ? clean(
        line
          .split(/\s+\|\s+|\s+[\u2013\u2014-]\s+/)[0]
          .replace(/\s*\((?:[^)]*(?:year|yr|fresher|exp)[^)]*|\d+ posts?)\)\s*$/i, '')
      )
    : '';
}
function companyFrom(t, emails) {
  const l = label(t, 'company(?: name)?|organi[sz]ation|employer|school(?: name)?|firm|client');
  if (l && l.length < 70) return l;
  let m =
    /(?:^|\n|[.!]\s)\s*([A-Z][\w&.,'() -]{2,60}?)\s+(?:is|are)\s+(?:now |currently |urgently )?(?:hiring|looking|seeking|recruiting|inviting)/.exec(
      t
    );
  if (m && !/^(we|they|our|who|team)\b/i.test(m[1])) return clean(m[1]);
  m = /\b(?:at|join|with)\s+([A-Z][\w&.'-]+(?:\s+(?:[A-Z&][\w&.'-]*|of|and|for)){0,5})/.exec(t);
  if (m && !CITY_RX.test(m[1]) && !/^(Our|The|A|An|Us|Your)$/.test(m[1])) return clean(m[1].replace(/\s+(?:of|and|for)$/, ''));
  m = t
    .split('\n')
    .map(clean)
    .find(
      x =>
        x.length < 60 &&
        /\b(pvt|ltd|limited|inc\.?|llp|corp|school|academy|college|hospital|institute|university|technologies|solutions|infotech|consultants?)\b/i.test(
          x
        ) &&
        !/[@:]/.test(x)
    );
  return m || '';
}
export function jobFromText(text, { source = 'paste', url = '' } = {}) {
  const t = String(text ?? '')
    .replace(/\r/g, '')
    .split('\n')
    .map(l => l.replace(/[ \t]+$/, ''))
    .join('\n');
  const found = emailsInText(t);
  const links = uniq((t.match(/https?:\/\/[^\s<>"')]+/g) || []).map(u => safeUrl(u.replace(/[.,;]+$/, ''))).filter(Boolean));
  const city = label(t, 'location|place|city|job location|work location') || cityName(t);
  const j = {
    title: titleFrom(t),
    company: companyFrom(t, found),
    city: clean(city).slice(0, 60),
    country: countryOf(city) || countryInText(t),
    text: t.trim(),
    url: url || links.find(u => !/linkedin|instagram|facebook|wa\.me|t\.me/.test(u)) || '',
    emails: rankEmails(found, t).map(e => ({ ...e, kind: 'post', url })),
    source
  };
  return dress(j);
}
// One newspaper cutting or group post can hold several openings, each with its own address
const AD_HEAD =
  /^\W*(required|wanted|vacanc(y|ies)|hiring|urgent(ly)? (required|requirement|hiring)|we are hiring|situations? vacant|walk[- ]?in|requires?)\b/i;
export function splitAds(text) {
  const t = String(text ?? ''),
    mails = emailsInText(t);
  if (mails.length < 2 || (new Set(mails.map(e => rootDomain(e.split('@')[1]))).size < 2 && !mails.every(isFreeMail))) return [t];
  const lines = t.split('\n'),
    cut = starts =>
      starts
        .map((s, i) =>
          lines
            .slice(s, starts[i + 1] ?? lines.length)
            .join('\n')
            .trim()
        )
        .filter(Boolean);
  const mailed = a => a.filter(b => emailsInText(b).length);
  const heads = lines.map((l, i) => (AD_HEAD.test(l) ? i : -1)).filter(i => i >= 0);
  if (heads.length > 1) {
    const a = mailed(cut(heads));
    if (a.length > 1) return a;
  }
  const blocks = mailed(t.split(/\n\s*\n|\n[-=_*]{4,}\n/).map(b => b.trim()));
  if (blocks.length === mails.length && blocks.every(b => b.split('\n').length > 1 || b.length > 60)) return blocks;
  const ends = [0, ...lines.map((l, i) => (emailsInText(l).length ? i + 1 : -1)).filter(i => i > 0)];
  return mailed(cut(ends));
}

function ldNodes(html) {
  const out = [];
  const walk = x => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach(walk);
    if ([].concat(x['@type'] || []).includes('JobPosting')) out.push(x);
    ['@graph', 'mainEntity', 'itemListElement', 'item'].forEach(k => walk(x[k]));
  };
  for (const m of String(html ?? '').matchAll(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    const raw = m[1].trim().replace(/^<!\[CDATA\[|\]\]>$/g, '');
    for (const s of [raw, raw.replace(/[\u0000-\u001f]+/g, ' '), decodeEntities(raw)]) {
      try {
        walk(JSON.parse(s));
        break;
      } catch {
        /* try the next spelling */
      }
    }
  }
  return out;
}
const str = x =>
  clean(
    decodeEntities(
      typeof x === 'string' ? x : Array.isArray(x) ? x.map(str).filter(Boolean).join(', ') : x?.name || x?.value || ''
    )
  );
function ldJob(n, url) {
  const locs = []
    .concat(n.jobLocation || [])
    .map(l => {
      const a = l?.address || l || {};
      return typeof a === 'string'
        ? clean(a)
        : uniq([str(a.addressLocality), str(a.addressRegion), str(a.addressCountry)].filter(Boolean)).join(', ');
    })
    .filter(Boolean);
  const sal = n.baseSalary?.value || {};
  const remote = /TELECOMMUTE/i.test(str(n.jobLocationType));
  const pay =
    sal.minValue || sal.value
      ? `${str(n.baseSalary.currency)} ${sal.minValue || sal.value}${sal.maxValue ? ` \u2013 ${sal.maxValue}` : ''}${sal.unitText ? ` per ${str(sal.unitText).toLowerCase()}` : ''}`
      : '';
  return {
    title: str(n.title),
    company: str(n.hiringOrganization),
    site: safeUrl(n.hiringOrganization?.sameAs || ''),
    city: uniq(locs).join('; ') || (remote ? 'Remote' : ''),
    mode: remote ? 'remote' : '',
    text: htmlToText(n.description),
    posted: n.datePosted || '',
    closes: str(n.validThrough).slice(0, 10),
    type: str(n.employmentType),
    salary: clean(pay),
    url: safeUrl(n.url || '', url) || url,
    closed: !!n.validThrough && new Date(n.validThrough) < new Date()
  };
}
const meta = (h, k) => {
  const m = new RegExp(
    `<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${k}["']`,
    'i'
  ).exec(h);
  return m ? clean(decodeEntities(m[1] || m[2] || '')) : '';
};
// Does the page itself take applications?
const HAS_FORM =
  /<input[^>]+type\s*=\s*["']?file|<(a|button)\b[^>]*>(\s|<[^>]+>)*(apply|apply (now|online|here|for this (job|position|role))|submit (your )?application|start (your )?application|i.?m interested)(\s|<[^>]+>)*<\/(a|button)>/i;
export function jobFromHtml(html, url, text) {
  const h = String(html ?? ''),
    ld = ldNodes(h)
      .map(n => ldJob(n, url))
      .filter(x => x.title);
  const body = clean(text) ? text : htmlToText(h);
  const found = emailsInHtml(h);
  const around = emailContext(h);
  const own = rankEmails(found, around)
    .filter(e => e.fit > 0)
    .map(e => ({
      ...e,
      kind: 'ad',
      url,
      ...(!e.side && e.fit < 100 && emailUse(e.email, around) !== 'invite' ? { side: true } : {})
    }));
  let j;
  if (ld.length) {
    j = { ...ld[0], many: ld.length > 1 ? ld.length : 0 };
    if (j.text.length < 200) j.text = body.slice(0, 20000);
  } else {
    const ttl = meta(h, 'og:title') || clean(htmlToText((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(h) || [])[1]));
    const h1 = clean(htmlToText((/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(h) || [])[1]));
    const guess = jobFromText(body.slice(0, 12000), { url });
    const pick =
      [h1, ttl.split(/\s+[|\u2013\u2014-]\s+|\s+at\s+/)[0], guess.title].find(x => x && ROLE.test(x) && x.length < 90) ||
      guess.title ||
      h1 ||
      ttl;
    j = {
      ...guess,
      title: clean(pick),
      company: guess.company || meta(h, 'og:site_name') || (/\sat\s+(.+?)(?:\s+[|\u2013\u2014-]|$)/.exec(ttl) || [])[1] || '',
      text: body.slice(0, 20000),
      url,
      weak: !/apply|responsibilit|qualification|experience|vacanc|requirement/i.test(body)
    };
  }
  return dress({ ...j, emails: own, source: 'link', applyUrl: j.applyUrl || '', hasForm: HAS_FORM.test(h) });
}
// Common finishing: country, years, dates, warnings
export function dress(j) {
  const emails = uniq([...(j.emails || [])], e => e.email);
  const country =
    j.country ||
    countryOf(j.city) ||
    countryOf(hostOf(j.url).endsWith('.ca') ? 'canada' : /\.in$/.test(hostOf(j.url)) ? 'india' : '') ||
    '';
  const r = { id: '', title: '', company: '', city: '', url: '', applyUrl: '', text: '', source: '', ...j, emails, country };
  r.url = safeUrl(r.url);
  r.applyUrl = safeUrl(r.applyUrl);
  r.site = safeUrl(r.site);
  r.text = String(r.text || '').slice(0, 14000);
  r.emails = emails.map(e => ({ ...e, url: safeUrl(e.url) }));
  r.title = clean(r.title).slice(0, 140);
  r.company = clean(r.company).slice(0, 120);
  const tail = /^(.{3,}?)\s*[,|-]\s*([^,|-]+)$/.exec(r.company);
  if (tail && CITY_RX.test(tail[2]) && tail[2].length < 24) {
    r.company = clean(tail[1]);
    r.city ||= clean(tail[2]);
  }
  r.mode =
    j.mode ||
    workMode(r.city, r.title, /\b(work from home|fully remote|remote (?:role|position|job))\b/i.exec(r.text || '')?.[0]);
  r.years = j.years || yearsNeeded(r.text);
  r.salary = j.salary || salaryOf(r.text);
  r.closes = j.closes || closingDate(r.text);
  r.signs = scamSigns(r);
  r.general =
    /\b(general|speculative|spontaneous|open) application\b|send (us )?your (cv|resume) (for future|anytime)|we are always looking/i.test(
      `${r.title} ${r.text}`
    ) && !r.title;
  return r;
}
export const jobKey = j =>
  `${coKey(j.company)}|${norm(j.title)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()}|${norm(j.city).split(/[,;]/)[0].trim()}`;

// Shared group sheet: any order of columns, English or Hinglish headings
const COL = {
  kind: /^(type|kind)$/,
  title: /title|role|post|position|job|naam ?ka ?kaam/,
  company: /company|school|employer|office|organi/,
  city: /city|place|location|sheher|jagah/,
  email: /e-?mail/,
  url: /link|url|website/,
  text: /note|detail|description|about|info/,
  by: /by|from|friend|name|kisne/,
  years: /exp/,
  phone: /phone|mobile|whatsapp/
};
export function rowsFromSheet(csv, url = '') {
  const rows = parseCsv(csv);
  if (rows.length < 2) return { jobs: [], friends: [] };
  const head = rows[0].map(norm),
    ix = {};
  const used = new Set(['timestamp']);
  for (const k in COL) {
    const i = head.findIndex((h, n) => COL[k].test(h) && !used.has(n) && !/timestamp/.test(h));
    if (i >= 0) {
      ix[k] = i;
      used.add(i);
    }
  }
  const jobs = [],
    friends = [];
  for (const r of rows.slice(1)) {
    const g = k => clean(r[ix[k]] ?? '');
    const ref = /refer|friend|employee|works?/i.test(g('kind'));
    if (ref) {
      if (g('company'))
        friends.push({
          company: g('company'),
          name: g('by'),
          note: [g('title'), g('text')].filter(Boolean).join('. '),
          contact: g('email') || g('phone')
        });
      continue;
    }
    const em = emailsInText(g('email')),
      u = safeUrl(g('url'));
    if (!g('title') && !u && !em.length) continue;
    jobs.push(
      dress({
        title: g('title'),
        company: g('company'),
        city: g('city'),
        text: [g('title'), g('text')].filter(Boolean).join('\n'),
        url: u,
        emails: em.map(e => ({ email: e, fit: 60, kind: 'post', url: '' })),
        source: 'sheet',
        by: g('by')
      })
    );
  }
  return { jobs, friends };
}
