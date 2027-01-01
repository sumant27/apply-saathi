// What an application form is asking, and which verified fact answers it
import { clean, norm } from './util.js';
import { monthsWorked, currentJob } from './profile.js';

// Short and full names of provinces and states, because forms use either
const REGIONS = {
  ON: 'Ontario',
  BC: 'British Columbia',
  AB: 'Alberta',
  MB: 'Manitoba',
  QC: 'Quebec',
  NS: 'Nova Scotia',
  SK: 'Saskatchewan',
  NB: 'New Brunswick',
  PE: 'Prince Edward Island',
  NL: 'Newfoundland and Labrador',
  YT: 'Yukon',
  NT: 'Northwest Territories',
  NU: 'Nunavut',
  PB: 'Punjab',
  HR: 'Haryana',
  HP: 'Himachal Pradesh',
  CH: 'Chandigarh',
  DL: 'Delhi',
  UP: 'Uttar Pradesh',
  RJ: 'Rajasthan',
  MH: 'Maharashtra',
  KA: 'Karnataka',
  TG: 'Telangana',
  TS: 'Telangana',
  TN: 'Tamil Nadu',
  GJ: 'Gujarat',
  WB: 'West Bengal',
  KL: 'Kerala',
  JK: 'Jammu and Kashmir',
  UK: 'Uttarakhand'
};
export const regionName = s => REGIONS[clean(s).toUpperCase()] || clean(s);

export function formFacts(p, a) {
  const n = clean(p.name).split(' ').filter(Boolean),
    e = currentJob(p),
    d = p.education[0],
    link = rx => p.links.find(l => rx.test(l.url))?.url || '';
  const full = u => (u && !/^https?:/i.test(u) ? `https://${u}` : u);
  const country = { IN: 'India', CA: 'Canada' }[p.country] || '';
  const digits = (p.phone || '').replace(/[^\d+]/g, '');
  const y = Math.floor(monthsWorked(p) / 12);
  const other = p.links.find(l => !/linkedin\.com|github\.com/i.test(l.url))?.url || '';
  const phone = /^\+/.test(digits)
    ? digits
    : digits.length === 10
      ? `${{ IN: '+91', CA: '+1' }[p.country] || ''}${digits}`
      : digits;
  const phoneCode = ['+91', '+1'].find(c => phone.startsWith(c)) || '';
  return {
    firstName: n.length > 1 ? n.slice(0, -1).join(' ') : n[0] || '',
    lastName: n.length > 1 ? n[n.length - 1] : '',
    fullName: p.name,
    email: p.email,
    phone,
    phoneCode,
    phoneLocal: phone.slice(phoneCode.length),
    phoneCountry: { '+91': 'India', '+1': 'Canada' }[phoneCode] || '',
    city: p.city,
    region: regionName(p.region),
    country,
    place: [p.city, p.region, country].filter(Boolean).join(', '),
    linkedin: full(link(/linkedin\.com/i)),
    github: full(link(/github\.com/i)),
    website: full(other),
    company: e?.company || '',
    title: e?.title || p.headline,
    years: p.experience.length ? String(y) : '0',
    notice: p.notice || '',
    degree: d?.degree || '',
    school: d?.school || '',
    gradYear: (d?.end || '').slice(0, 4),
    letter: a?.letter || '',
    applyingFor: a?.job?.title || ''
  };
}
// Questions that are never answered from guesswork: only from an answer the person saved for that exact question
const SENSITIVE =
  /salary|compensation|\bctc\b|expected pay|pay expectation|wage|remuneration|gender|\bsex\b|pronoun|race\b|ethnic|hispanic|latino|indigenous|aboriginal|minority|veteran|military|disab|date of birth|\bdob\b|birth ?date|\bage\b|marital|married|religio|caste|category \(|nationality|citizen|visa|sponsor|work permit|legally (authori[sz]ed|entitled|eligible)|authori[sz]ed to work|eligible to work|right to work|entitled to work|criminal|convict|felony|background check|medical|health condition|pregnan|aadhaa?r|\bpan\b (?:no|number|card)|passport|\bsin\b|social (security|insurance)|bank account|father|mother|spouse|blood group/i;
const SKIP =
  /honeypot|leave (this )?(field )?(blank|empty)|do not fill|newsletter|job alert|talent (community|network)|subscribe|search|filter|coupon|comment-form|\botp\b|one[- ]time|verification code|captcha/i;
const TERMS =
  /\b(i (have read|agree|accept|consent|acknowledge|certify|confirm|understand)|terms|privacy (policy|notice)|consent|declaration|gdpr)\b/i;
const AUTO = {
  'given-name': 'firstName',
  'family-name': 'lastName',
  name: 'fullName',
  email: 'email',
  tel: 'phone',
  'tel-national': 'phone',
  'tel-country-code': 'phoneCode',
  'address-level2': 'city',
  'address-level1': 'region',
  'country-name': 'country',
  country: 'country',
  organization: 'company',
  'organization-title': 'title'
};
const RULES = [
  ['firstName', /\b(first|given|fore) ?name\b|\bfname\b|^first$/],
  ['lastName', /\b(last|family|sur) ?name\b|\blname\b|^last$/],
  [
    '',
    /\b(middle|preferred|nick|maiden|user|display|reference|referee|referrer|recruiter|emergency|manager'?s?|supervisor'?s?) ?(contact )?(first |last )?name\b/
  ],
  ['email', /\be-?mail( address| id)?\b/],
  ['phoneCode', /\b(country|dial(l?ing)?|phone) ?code\b/],
  ['phone', /\b(phone|mobile|cell|telephone|whatsapp|contact (no|number)|tel)\b/],
  ['linkedin', /linked ?in/],
  ['github', /git ?hub/],
  ['website', /\b(portfolio|personal (web)?site|website|web ?page|blog|other url|online profile)\b/],
  [
    'company',
    /\b(current|present|most recent|last|latest) (company|employer|organi[sz]ation|school|workplace)\b|^(company|employer|org)$/
  ],
  [
    'applyingFor',
    /\b(position|post|job|role|designation|vacancy)\b.{0,24}\bappl(y|ied|ying)\b|\bappl(ied|ying|y) for (the )?(post|position|job|role)\b/
  ],
  ['title', /\b(current|present|most recent|last|latest) (job )?(title|designation|role|position)\b|^(designation|job title)$/],
  [
    'years',
    /\b(total|overall|relevant|work|professional)?\s*(years?|yrs?) (of )?(total |overall |relevant |work |working |professional |teaching )?(experience|exp)\b$|\btotal (work |professional |teaching )?experience\b|^(work |total )?experience( \(?in years\)?)?$/
  ],
  ['notice', /\bnotice period\b/],
  ['degree', /\b(highest (qualification|education|degree|level of education)|qualification|degree)\b/],
  ['school', /\b(university|college|institute|school) ?(name|attended)?$/],
  ['gradYear', /\b(graduation|passing) (year|date)|year of (graduation|passing)\b/],
  ['country', /\bcountry\b/],
  ['region', /\b(state|province)\b/],
  ['place', /\b(current )?location\b|where (are you|do you) (currently )?(based|located|live|reside)/],
  ['city', /\b(city|town)\b/],
  ['letter', /\bcover(ing)? ?letter\b|know about your interest|\bmessage to (the )?(hiring|recruit)|\badditional information\b/],
  [
    'fullName',
    /^name of (the )?(candidate|applicant|teacher|employee)\b|^(full |legal |your |candidate('?s)? |applicant('?s)? |complete )*name( \(.*\))?$|\b(full|legal|candidate|applicant|your) name\b/
  ]
];
const unc = s =>
  clean(
    String(s ?? '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_\-[\].]+/g, ' ')
  ).toLowerCase();
// The right answer changes with every employer, so these are never stored or reused
export const PER_JOB =
  /\bwhy\b|\bhow (did|do) you (hear|find|learn|know)|where did you (hear|see|find)|what (interests|attracts|excites|motivates|draws|makes)|know (any|some)one|referred|referral|worked (for|at|with) (us|this|our)|applied (to|with|for) (us|this|our)|relative|related to|start date|when can you (start|join)|earliest/i;
export const askKey = s =>
  norm(s)
    .replace(/\((optional|required)\)|\*|\brequired\b|\boptional\b/g, ' ')
    .replace(/[^a-z0-9\u0900-\u0a7f]+/g, ' ')
    .trim()
    .slice(0, 110);
// Plain questions about the person ("What is your current location?") have the same answer everywhere
const PLAIN_QUESTION = /^(what|which|where)\b.{0,70}\b(you|your)\b/;
const PLAIN_KEYS = [
  'firstName',
  'lastName',
  'fullName',
  'email',
  'phone',
  'linkedin',
  'github',
  'website',
  'city',
  'region',
  'country',
  'place',
  'company',
  'title',
  'notice',
  'degree',
  'school',
  'applyingFor'
];
// Where somebody would like to work, or a second number, is a different question from where they are
const WISH =
  /\b(prefer(red|ence)?|desired|willing|relocat\w*|would you|want|like to|interested|choose|alternat(e|ive)|second(ary)?|other|guardian|parent|home ?town|permanent|birth|last worked|reason)\b/;
// f: {label, name, id, type, auto, placeholder, long}
export function classify(f) {
  const label = clean(f.label).replace(/\*|✱/g, '').trim(),
    l = label.toLowerCase(),
    code = unc(`${f.name || ''} ${f.id || ''}`),
    t = (f.type || '').toLowerCase();
  const any = `${l} ${code} ${unc(f.placeholder)}`;
  if (t === 'password') return { kind: 'login' };
  if (SKIP.test(any) && t !== 'file') return { kind: 'skip' };
  if (t === 'file') {
    if (/auto-? ?(fill|complete)|parse (my|your)? ?(cv|resume)/i.test(any)) return { kind: 'skip' };
    if (/cover/i.test(any)) return { kind: 'file', key: 'letter' };
    if (/resume|résumé|\bcv\b|curriculum/i.test(any)) return { kind: 'file', key: 'cv' };
    return { kind: 'you', why: 'file' };
  }
  if (t === 'checkbox') return TERMS.test(l) ? { kind: 'you', why: 'terms' } : { kind: 'ask' };
  if (SENSITIVE.test(l) || (l.length < 3 && SENSITIVE.test(code))) return { kind: 'you', why: 'sensitive', sensitive: true };
  if (AUTO[f.auto]) return { kind: 'fact', key: AUTO[f.auto] };
  if (t === 'email') return { kind: 'fact', key: 'email' };
  if (t === 'tel' && !/emergency|reference|code/.test(l) && !WISH.test(l)) return { kind: 'fact', key: 'phone' };
  const question = /\?\s*$/.test(label),
    plain = question && PLAIN_QUESTION.test(l);
  if ((question && !plain) || label.split(' ').length > (plain || (f.long && /interest/.test(l)) ? 14 : 11))
    return { kind: 'ask' };
  for (const src of [l, l ? '' : code, l.length < 3 ? code : '']) {
    if (!src) continue;
    for (const [k, rx] of RULES)
      if (rx.test(src)) {
        if (!k) return { kind: 'ask' };
        if (/\b(reference|referee|emergency|friend|employee)\b/.test(src)) return { kind: 'ask' };
        if (k === 'years' && /\b(with|in|using)\b (?!years)/.test(src)) return { kind: 'ask' };
        if (f.long && k !== 'letter') return { kind: 'ask' };
        if (plain && !PLAIN_KEYS.includes(k)) return { kind: 'ask' };
        if (k !== 'letter' && k !== 'email' && WISH.test(src)) return { kind: 'ask' };
        return { kind: 'fact', key: k };
      }
  }
  const c = /\b(first ?name)\b/.test(code) ? 'firstName' : /\b(last ?name)\b/.test(code) ? 'lastName' : '';
  return c ? { kind: 'fact', key: c } : { kind: 'ask' };
}
export function savedAnswer(label, bank, sensitive) {
  if (PER_JOB.test(label)) return null;
  const k = askKey(label);
  if (!k) return null;
  if (bank[k]) return bank[k];
  if (sensitive) return null;
  const w = new Set(k.split(' '));
  let best = null,
    s = 0;
  for (const [q, v] of Object.entries(bank)) {
    if (v.sensitive) continue;
    const x = new Set(q.split(' '));
    const both = [...w].filter(y => x.has(y)).length,
      j = both / (w.size + x.size - both);
    if (j > s) {
      s = j;
      best = v;
    }
  }
  return s >= 0.85 ? best : null;
}
const COUNTRY = { india: ['india', 'in', '+91', 'india (+91)', 'भारत'], canada: ['canada', 'ca', '+1', 'canada (+1)'] };
const COUNTRY_OF_CODE = { '+91': 'india', '+1': 'canada' };
export function pickOption(options, value) {
  const v = norm(value);
  if (!v) return -1;
  const o = options.map(x => norm(x));
  if (/^\+\d+$/.test(v)) {
    // A dialling code: "+91", "India +91" or "(+91) India", but never "+911"
    const has = o.map(x => new RegExp(`(^|[^\\d])\\${v}([^\\d]|$)`).test(x));
    const own = o.findIndex((x, n) => has[n] && COUNTRY_OF_CODE[v] && x.includes(COUNTRY_OF_CODE[v]));
    return own >= 0 ? own : has.indexOf(true);
  }
  const full = norm(regionName(value)),
    short = norm(Object.keys(REGIONS).find(r => norm(REGIONS[r]) === v) || '');
  const names = COUNTRY[v] || [...new Set([v, full, short].filter(Boolean))];
  for (const n of names) {
    const i = o.indexOf(n);
    if (i >= 0) return i;
  }
  const i = o.findIndex(x =>
    names.some(
      n =>
        n.length > 2 &&
        (x.startsWith(n) ||
          x
            .replace(/[^a-z0-9+ ]/g, ' ')
            .split(/\s+/)
            .join(' ')
            .startsWith(n))
    )
  );
  if (i >= 0) return i;
  if (/^\d+$/.test(v)) {
    const n = +v;
    const r = o.findIndex(x => {
      const m = /(\d+)\s*(?:-|to|\u2013)\s*(\d+)/.exec(x);
      if (m) return n >= +m[1] && n <= +m[2];
      const p = /(\d+)\s*\+|(?:more than|over)\s*(\d+)/.exec(x);
      return p && n >= +(p[1] || p[2]);
    });
    if (r >= 0) return r;
  }
  return v.length > 3 ? o.findIndex(x => x.includes(v)) : -1;
}
// Well-known application systems. On any other site than the one the person chose, the app asks before it fills.
const SYSTEMS =
  /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|smartrecruiters\.com|recruitee\.com|myworkdayjobs\.com|myworkdaysite\.com|workable\.com|bamboohr\.com|icims\.com|jobvite\.com|breezy\.hr|teamtailor\.com|personio\.(com|de)|successfactors\.(com|eu)|oraclecloud\.com|taleo\.net|zohorecruit\.(com|in)|keka\.com|darwinbox\.(in|com)|freshteam\.com|paylocity\.com|ultipro\.(com|ca)|dayforcehcm\.com|njoyn\.com|applytojobs\.ca|adp\.com|paycomonline\.net|rippling\.com|pinpointhq\.com|jazz\.co|applytojob\.com)$/i;
export const knownSystem = host => SYSTEMS.test(host);
export const THANKS =
  /(thank you|thanks) for (applying|your application|submitting|your submission)|application (has been |was |is )?(successfully )?(submitted|received|sent|complete)|(we('ve| have)|have) received your application|successfully (applied|submitted)|you('ve| have) (successfully )?applied|\bresponse (has been|was) (recorded|submitted|received)|\bwe[\u2019']ve received your application/i;
