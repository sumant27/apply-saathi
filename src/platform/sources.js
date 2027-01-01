// Where openings and published addresses come from
import { getJson, getPage, NetError, request } from './net.js';
import { ATS, boardFromUrl, boardFromHtml, boardJobs, closedSite } from '../core/ats.js';
import { jobFromHtml, dress, rowsFromSheet, jobKey } from '../core/parse-job.js';
import {
  emailsInHtml,
  rankEmails,
  emailContext,
  belongsTo,
  hiringLinks,
  robotsAllows,
  emailFit,
  isFreeMail
} from '../core/emails.js';
import { htmlToText, rootDomain, hostOf, hash, sameCo, clean, safeUrl } from '../core/util.js';

export async function boardList(b, company) {
  const { pages, rows } = ATS[b.ats];
  if (pages) {
    const all = [];
    for (const [country, most] of [
      ['in', 5],
      ['ca', 2]
    ])
      for (let n = 0; n < most; n++) {
        const d = await getJson(pages(b.token, country, n), { max: 3e7, own: true, timeout: 40000 });
        all.push(...rows(d));
        if (rows(d).length < 100) break;
      }
    return boardJobs(b, { content: all }, company).map(dress);
  }
  const d = await getJson(ATS[b.ats].list(b.token, b.eu), { max: 3e7, own: true, timeout: 40000 });
  return boardJobs(b, d, company).map(dress);
}
// Jobs in India, Canada or with no country given. A world-wide company's other offices are left out.
export const homeJobs = list => list.filter(j => j.country !== 'OTHER');
export async function boardAtHome(b, company = '') {
  const all = await boardList(b, company);
  return { company: company || all[0]?.company || '', jobs: homeJobs(all), total: all.length };
}
export async function boardOne(b) {
  const a = ATS[b.ats];
  if (a.one && b.job) {
    const d = await getJson(a.one(b.token, b.job, b.eu));
    return dress({
      ...boardJobs({ ...b }, b.ats === 'greenhouse' ? { jobs: [d] } : b.ats === 'lever' ? [d] : { content: [d] })[0]
    });
  }
  const l = await boardList(b);
  return l.find(j => j.ext === b.job || j.url.includes(b.job)) || null;
}
// A pasted link: public board first, then the page itself
export async function jobFromLink(url) {
  const site = closedSite(url);
  if (site) throw new NetError('closed', { site });
  const b = boardFromUrl(url);
  if (b?.token && b.job) {
    const j = await boardOne(b).catch(e => {
      if (e.code === 'gone') throw e;
      return null;
    });
    if (j) return { jobs: [{ ...j, source: 'link', board: `${b.ats}:${b.token}` }], board: b };
  }
  if (b?.token && !b.job) return { jobs: [], board: b };
  const p = await getPage(url);
  const found = boardFromHtml(p.text);
  const j = jobFromHtml(p.text, p.url);
  if (j.closed) j.old = true;
  if (!j.weak || j.emails.length) return { jobs: [j], board: found };
  return { jobs: [], board: found, page: { url: p.url, emails: j.emails, title: j.title } };
}
export async function fillText(j) {
  if ((j.text || '').length > 200 || !j.board) return j;
  const [ats, token] = j.board.split(/:(.+)/);
  const f = await boardOne({ ats, token, job: j.ext }).catch(() => null);
  return f
    ? {
        ...j,
        text: f.text,
        years: f.years,
        salary: f.salary || j.salary,
        signs: f.signs,
        applyUrl: f.applyUrl || j.applyUrl,
        emails: j.emails
      }
    : j;
}

// Reads a company's own public pages for a published address. At most seven pages, one a second, and robots.txt is respected.
export async function siteEmails(site, { onStep } = {}) {
  const start = /^https?:/i.test(site) ? site : `https://${site}`;
  const home = new URL(start).origin;
  const out = new Map(),
    seen = new Set();
  let robots = '';
  try {
    const r = await request(`${home}/robots.txt`, { timeout: 8000 });
    robots = r.ok && /text\/plain/.test(r.type) ? r.text : '';
  } catch (e) {
    if (['permission', 'closed', 'badLink'].includes(e.code)) throw e;
  }
  const look = async url => {
    const k = url.replace(/\/$/, '');
    if (seen.has(k) || seen.size >= 7) return null;
    seen.add(k);
    if (!robotsAllows(robots, new URL(url).pathname)) return null;
    onStep?.(url);
    try {
      const p = await getPage(url, { timeout: 15000 });
      for (const e of rankEmails(emailsInHtml(p.text), emailContext(p.text)))
        if (!out.has(e.email) || out.get(e.email).fit < e.fit)
          out.set(e.email, { ...e, kind: 'site', url: p.url, seenAt: new Date().toISOString() });
      return p;
    } catch (e) {
      if (e.code === 'permission') throw e;
      return null;
    }
  };
  const first = await look(start);
  if (!first) {
    const h = await look(`${home}/`);
    if (!h) throw new NetError('siteClosed', { host: hostOf(home) });
  }
  const pages = [];
  const base = first || { text: '', url: home };
  pages.push(...hiringLinks(base.text, base.url, 5));
  let board = boardFromHtml(base.text);
  for (const l of pages) {
    const p = await look(l.url);
    if (p) {
      board ||= boardFromHtml(p.text);
      if (l.fit >= 95) for (const x of hiringLinks(p.text, p.url, 2)) if (x.fit >= 95) await look(x.url);
    }
    if ([...out.values()].some(e => e.fit >= 120)) break;
  }
  const list = [...out.values()]
    .filter(e => e.fit > 0 && (belongsTo(e.email, home) || isFreeMail(e.email) || e.fit >= 100))
    .map(e => ({ ...e, own: belongsTo(e.email, home) }))
    .sort((a, b) => b.fit - a.fit || b.own - a.own)
    .slice(0, 6);
  return { emails: list, board, pages: seen.size, site: home };
}
// The company's website, from Wikidata or from links we already hold. The person confirms it once.
export async function guessSite(j) {
  if (j.site) return [{ url: j.site, why: 'ad' }];
  const own = (j.emails || []).map(e => e.email).find(e => !isFreeMail(e));
  if (own) return [{ url: `https://${rootDomain(own.split('@')[1])}`, why: 'email' }];
  if (!j.company) return [];
  try {
    const q = await getJson(
      `https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&origin=*&language=en&limit=5&type=item&search=${encodeURIComponent(j.company)}`
    );
    const ids = (q.search || [])
      .filter(x => sameCo(x.label || '', j.company))
      .map(x => x.id)
      .slice(0, 4);
    if (!ids.length) return [];
    const d = await getJson(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=claims|descriptions&languages=en&ids=${ids.join('|')}`
    );
    return ids
      .map(i => d.entities?.[i])
      .filter(Boolean)
      .flatMap(e =>
        (e.claims?.P856 || [])
          .slice(0, 1)
          .map(c => ({ url: c.mainsnak?.datavalue?.value, why: 'wikidata', note: e.descriptions?.en?.value || '' }))
      )
      .filter(x => /^https?:/.test(x.url || ''));
  } catch {
    return [];
  }
}
export async function hunterEmails(domain, key) {
  let d;
  try {
    d = await getJson(
      `https://api.hunter.io/v2/domain-search?domain=${encodeURIComponent(rootDomain(hostOf(/^https?:/.test(domain) ? domain : `https://${domain}`)))}&limit=10`,
      { headers: { 'X-API-KEY': key } }
    );
  } catch (e) {
    if (e.status === 401) throw new NetError('key');
    if (e.status === 429 || e.status === 402) throw new NetError('limit');
    throw e;
  }
  return (d.data?.emails || [])
    .filter(e => e.value && (e.provenance ? e.provenance === 'found' : true) && (e.sources || []).length)
    .map(e => {
      const s = e.sources.find(x => x.still_on_page) || e.sources[0];
      return {
        email: e.value.toLowerCase(),
        fit: emailFit(e.value),
        kind: 'hunter',
        url: safeUrl(s.uri),
        seenAt: s.last_seen_on || s.extracted_on || '',
        who: clean(`${e.first_name || ''} ${e.last_name || ''}`),
        post: clean(e.position || ''),
        status: e.verification?.status || ''
      };
    })
    .filter(e => e.fit > 0)
    .sort((a, b) => b.fit - a.fit);
}
export async function adzuna({ id, key }, { what, where, country = 'in', page = 1 }) {
  const d = await getJson(
    `https://api.adzuna.com/v1/api/jobs/${country === 'CA' || country === 'ca' ? 'ca' : 'in'}/search/${page}?app_id=${encodeURIComponent(id)}&app_key=${encodeURIComponent(key)}&results_per_page=50&max_days_old=30&what=${encodeURIComponent(what)}${where ? `&where=${encodeURIComponent(where)}` : ''}`
  );
  return (d.results || []).map(r =>
    dress({
      ext: String(r.id),
      title: htmlToText(r.title),
      company: r.company?.display_name || '',
      city: r.location?.display_name || '',
      text: htmlToText(r.description),
      url: r.redirect_url,
      posted: r.created,
      source: 'adzuna',
      country: country.toUpperCase() === 'CA' ? 'CA' : 'IN',
      salary:
        r.salary_min && !+r.salary_is_predicted
          ? `${Math.round(r.salary_min)}${r.salary_max && r.salary_max !== r.salary_min ? ` - ${Math.round(r.salary_max)}` : ''} a year`
          : ''
    })
  );
}
export async function sheetRows(url) {
  const m = /docs\.google\.com\/spreadsheets\/d\/e\/([\w-]+)/.exec(url);
  const gid = /[?&#]gid=(\d+)/.exec(url)?.[1];
  if (!m) throw new NetError('badSheet');
  const r = await request(
    `https://docs.google.com/spreadsheets/d/e/${m[1]}/pub?output=csv${gid ? `&gid=${gid}&single=true` : ''}`,
    { timeout: 30000 }
  );
  if (!r.ok || /^\s*<(!doctype|html)/i.test(r.text)) throw new NetError('badSheet');
  return rowsFromSheet(r.text, url);
}

// Ready-made searches the person opens and looks through
export function searchLinks({ role, city, country }) {
  const q = encodeURIComponent,
    r = q(role),
    c = q(city || (country === 'CA' ? 'Canada' : 'India'));
  const slug = s =>
    String(s)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-');
  const g = s => `https://www.google.com/search?q=${q(s)}`;
  return [
    ['LinkedIn', `https://www.linkedin.com/jobs/search/?keywords=${r}&location=${c}&f_TPR=r604800`],
    ...(country === 'CA'
      ? [
          ['Job Bank', `https://www.jobbank.gc.ca/jobsearch/jobsearch?searchstring=${r}&locationstring=${c}`],
          ['Indeed', `https://ca.indeed.com/jobs?q=${r}&l=${c}&fromage=7`]
        ]
      : [
          ['Naukri', `https://www.naukri.com/${slug(role)}-jobs${city ? `-in-${slug(city)}` : ''}`],
          ['Indeed', `https://in.indeed.com/jobs?q=${r}&l=${c}&fromage=7`]
        ]),
    ['Google', g(`${role} jobs in ${city || (country === 'CA' ? 'Canada' : 'India')}`)],
    ['Email', g(`"${role}" ${city || ''} ("send your CV" OR "email your resume" OR "careers@" OR "hr@")`)]
  ];
}
export const emailSearchLink = co =>
  `https://www.google.com/search?q=${encodeURIComponent(`${co} careers contact email "hr@" OR "careers@" OR "recruitment@"`)}`;
export const siteSearchLink = co => `https://www.google.com/search?q=${encodeURIComponent(`${co} official website`)}`;

export const jobId = async j =>
  (
    await hash(
      j.board && j.ext
        ? `${j.board}:${j.ext}`
        : j.url && j.source !== 'sheet' && j.source !== 'paste' && j.source !== 'shot'
          ? j.url.split('#')[0]
          : jobKey(j) + (j.emails?.[0]?.email || '')
    )
  ).slice(0, 20);
