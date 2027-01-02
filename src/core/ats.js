// Public job boards that companies publish through an open address, without a key or a login.
import { clean, htmlToText, hostOf, titleCase } from './util.js';
import { countryOf, land } from './place.js';

const name = s => titleCase(decodeURIComponent(s).replace(/[-_]+/g, ' '));
// Of several countries, the one that matters here
const home = list => list.find(c => c === 'CA' || c === 'IN') || list.find(Boolean) || '';
// Pay that an employer publishes next to the advert
const payOf = meta => {
  const all = (Array.isArray(meta) ? meta : [])
    .filter(m => m?.value_type === 'currency_range' && m.value?.min_value)
    .map(m => m.value);
  const v = all.find(x => x.unit === 'CAD' || x.unit === 'INR') || all[0];
  const n = x => Math.round(+x).toLocaleString('en-CA');
  return v ? `${v.unit} ${n(v.min_value)}${+v.max_value > +v.min_value ? ` to ${n(v.max_value)}` : ''}` : '';
};
export const ATS = {
  greenhouse: {
    label: 'Greenhouse',
    match: (h, p, q) => {
      let m;
      if (/^(boards|job-boards)(\.eu)?\.greenhouse\.io$/.test(h)) {
        if ((m = /^\/embed\/job_(?:board|app)/.exec(p)))
          return q.get('for') ? { token: q.get('for'), job: q.get('token') || '' } : null;
        m = /^\/([\w-]+)(?:\/jobs\/(\d+))?/.exec(p);
        return m && { token: m[1], job: m[2] || '' };
      }
      if (h === 'boards-api.greenhouse.io') {
        m = /^\/v1\/boards\/([\w-]+)/.exec(p);
        return m && { token: m[1], job: '' };
      }
      return null;
    },
    find: /(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/(?:embed\/job_board(?:\/js)?\?for=)?([\w-]{2,})/i,
    list: t => `https://boards-api.greenhouse.io/v1/boards/${t}/jobs?content=true`,
    one: (t, id) => `https://boards-api.greenhouse.io/v1/boards/${t}/jobs/${id}`,
    rows: d => d.jobs || [],
    map: (j, t) => ({
      ext: String(j.id),
      title: j.title,
      company: j.company_name || '',
      city: j.location?.name || '',
      url: j.absolute_url,
      text: htmlToText(j.content),
      salary: payOf(j.metadata),
      posted: j.first_published || j.updated_at
    })
  },
  lever: {
    label: 'Lever',
    match: (h, p) => {
      if (!/^(jobs|api)(\.eu)?\.lever\.co$/.test(h)) return null;
      const m = /^(?:\/v0\/postings)?\/([\w.-]+)(?:\/([0-9a-f-]{30,}))?/.exec(p);
      return m && { token: m[1], job: m[2] || '', eu: h.includes('.eu.') };
    },
    find: /jobs(?:\.eu)?\.lever\.co\/([\w.-]{2,})/i,
    list: (t, eu) => `https://api${eu ? '.eu' : ''}.lever.co/v0/postings/${t}?mode=json`,
    one: (t, id, eu) => `https://api${eu ? '.eu' : ''}.lever.co/v0/postings/${t}/${id}?mode=json`,
    rows: d => (Array.isArray(d) ? d : []),
    map: j => ({
      ext: j.id,
      title: j.text,
      city: (j.categories?.allLocations?.length ? j.categories.allLocations : [j.categories?.location])
        .filter(Boolean)
        .join('; '),
      mode: j.workplaceType,
      country: land(j.country),
      type: j.categories?.commitment,
      url: j.hostedUrl,
      applyUrl: j.applyUrl,
      text: [
        j.descriptionPlain || htmlToText(j.description),
        ...(j.lists || []).map(l => `${l.text}\n${htmlToText(l.content)}`),
        j.additionalPlain || ''
      ]
        .filter(Boolean)
        .join('\n\n'),
      posted: j.createdAt && new Date(j.createdAt).toISOString()
    })
  },
  ashby: {
    label: 'Ashby',
    match: (h, p) => {
      if (h === 'jobs.ashbyhq.com') {
        const m = /^\/([^/?#]+)(?:\/([0-9a-f-]{30,}))?/.exec(p);
        return m && { token: m[1], job: m[2] || '' };
      }
      const m = h === 'api.ashbyhq.com' && /job-board\/([^/?#]+)/.exec(p);
      return m ? { token: m[1], job: '' } : null;
    },
    find: /jobs\.ashbyhq\.com\/([^"'/?#\s<>]{2,})/i,
    list: t => `https://api.ashbyhq.com/posting-api/job-board/${t}?includeCompensation=true`,
    rows: d => (d.jobs || []).filter(j => j.isListed !== false),
    map: j => ({
      ext: j.id,
      title: j.title,
      city: [j.location, ...(j.secondaryLocations || []).map(l => l.location)].filter(Boolean).join('; '),
      mode: j.workplaceType || (j.isRemote ? 'remote' : ''),
      type: j.employmentType,
      url: j.jobUrl,
      applyUrl: j.applyUrl,
      text: j.descriptionPlain || htmlToText(j.descriptionHtml),
      country: home(
        [j.address, ...(j.secondaryLocations || []).map(l => l.address)].map(a => land(a?.postalAddress?.addressCountry))
      ),
      salary: j.compensation?.compensationTierSummary || '',
      posted: j.publishedAt
    })
  },
  smartrecruiters: {
    label: 'SmartRecruiters',
    match: (h, p) => {
      if (h === 'jobs.smartrecruiters.com' || h === 'careers.smartrecruiters.com') {
        const m = /^\/(?:oneclick-ui\/company\/)?([\w-]+)(?:\/(?:publication\/)?(\d{6,}))?/.exec(p);
        return m && m[1] !== 'oneclick-ui' && { token: m[1], job: m[2] || '' };
      }
      const m = h === 'api.smartrecruiters.com' && /companies\/([\w-]+)/.exec(p);
      return m ? { token: m[1], job: '' } : null;
    },
    find: /(?:jobs|careers)\.smartrecruiters\.com\/(?!oneclick-ui|external-referrals|sr-jobs)([\w-]{2,})/i,
    list: t => `https://api.smartrecruiters.com/v1/companies/${t}/postings?limit=100`,
    // Large companies have thousands of openings, so only the two countries that matter are asked for
    pages: (t, country, n) =>
      `https://api.smartrecruiters.com/v1/companies/${t}/postings?limit=100&offset=${n * 100}&country=${country}`,
    one: (t, id) => `https://api.smartrecruiters.com/v1/companies/${t}/postings/${id}`,
    rows: d => d.content || [],
    map: (j, t) => ({
      ext: String(j.id),
      title: j.name,
      company: j.company?.name,
      city:
        j.location?.fullLocation ||
        [j.location?.city, j.location?.region, (j.location?.country || '').toUpperCase()].filter(Boolean).join(', '),
      country: land(j.location?.country),
      mode: j.location?.remote ? 'remote' : j.location?.hybrid ? 'hybrid' : '',
      url: j.postingUrl || `https://jobs.smartrecruiters.com/${t}/${j.id}`,
      applyUrl: j.applyUrl,
      type: j.typeOfEmployment?.label,
      text: Object.values(j.jobAd?.sections || {})
        .map(s => `${s.title || ''}\n${htmlToText(s.text)}`)
        .join('\n\n')
        .trim(),
      posted: j.releasedDate,
      partial: !j.jobAd
    })
  },
  recruitee: {
    label: 'Recruitee',
    match: (h, p) => {
      const m = /^([\w-]+)\.recruitee\.com$/.exec(h);
      return m && !/^(www|api|app|docs|support)$/.test(m[1])
        ? { token: m[1], job: (/^\/o\/([^/?#]+)/.exec(p) || [])[1] || '' }
        : null;
    },
    find: /https?:\/\/(?!www|api|app|docs|support|careers-analytics)([\w-]{2,})\.recruitee\.com/i,
    list: t => `https://${t}.recruitee.com/api/offers/`,
    rows: d => d.offers || [],
    map: j => ({
      ext: String(j.slug || j.id),
      title: j.title,
      company: j.company_name,
      city: j.location || [j.city, j.country].filter(Boolean).join(', '),
      country: land(j.country_code),
      mode: j.remote ? 'remote' : j.hybrid ? 'hybrid' : '',
      url: j.careers_url,
      applyUrl: j.careers_apply_url,
      text: htmlToText(`${j.description || ''}<br>${j.requirements || ''}`),
      type: j.employment_type_code,
      posted: j.published_at || j.created_at
    })
  }
};
export function boardFromUrl(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  for (const [ats, a] of Object.entries(ATS)) {
    const m = a.match(u.hostname.toLowerCase(), u.pathname, u.searchParams);
    if (m) return { ats, ...m };
  }
  const gh = u.searchParams.get('gh_jid');
  return gh ? { ats: 'greenhouse', token: '', job: gh } : null;
}
// A company's careers page usually links to, or embeds, its board
export function boardFromHtml(html) {
  for (const [ats, a] of Object.entries(ATS)) {
    const m = a.find.exec(String(html ?? ''));
    if (m && !/^(embed|static|assets|js|css|v1|api)$/i.test(m[1]))
      return { ats, token: decodeURIComponent(m[1]), job: '', eu: ats === 'lever' && /jobs\.eu\.lever/.test(m[0]) };
  }
  return null;
}
export const boardJobs = (b, data, company) =>
  ATS[b.ats]
    .rows(data)
    .map(j => {
      const r = ATS[b.ats].map(j, b.token);
      return {
        ...r,
        title: clean(r.title),
        company: clean(company || r.company || name(b.token)),
        city: clean(r.city).replace(/,(\s*,)+/g, ','), // "Bengaluru, , India"
        mode: workMode(r.mode, r.city, r.title),
        // The title counts only when the place says nothing: "Manager, Canada and West" can sit in New York
        country: home([countryOf(r.city), r.country]) || countryOf(r.title),
        source: b.ats,
        board: `${b.ats}:${b.token}`
      };
    })
    .filter(j => j.title && j.url);
export function workMode(...bits) {
  const s = bits.filter(Boolean).join(' ').toLowerCase();
  return /hybrid/.test(s)
    ? 'hybrid'
    : /remote|work from home|wfh|anywhere/.test(s)
      ? 'remote'
      : /on-?site|in[- ]office/.test(s)
        ? 'onsite'
        : '';
}

// Places where this app never reads pages by itself and never adds anything to a page: their rules do not allow it
const CLOSED = [
  ['linkedin.com', 'LinkedIn'],
  ['naukri.com', 'Naukri'],
  ['instagram.com', 'Instagram'],
  ['facebook.com', 'Facebook'],
  ['apollo.io', 'Apollo'],
  ['rocketreach.co', 'RocketReach'],
  ['indeed.com', 'Indeed'],
  ['indeed.co.in', 'Indeed'],
  ['glassdoor.com', 'Glassdoor'],
  ['glassdoor.ca', 'Glassdoor'],
  ['glassdoor.co.in', 'Glassdoor'],
  ['x.com', 'X'],
  ['twitter.com', 'X'],
  ['whatsapp.com', 'WhatsApp'],
  ['t.me', 'Telegram'],
  ['web.telegram.org', 'Telegram']
];
export const closedSite = url => {
  const h = hostOf(url);
  const c = CLOSED.find(([d]) => h === d || h.endsWith(`.${d}`) || (d.startsWith('indeed.') && /(^|\.)indeed\.[a-z.]+$/.test(h)));
  return c ? c[1] : '';
};
