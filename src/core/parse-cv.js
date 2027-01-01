// Turns the text of an old CV into facts. It never throws text away: anything not understood goes to `leftover`.
import { clean, norm, parseYm, uid, uniq } from './util.js';
import { emptyProfile, EXTRA_LABEL } from './profile.js';
import { findSkills, familyOf, FAMILIES } from './skills.js';

const HEAD = {
  summary:
    /^(professional |career |executive |personal )?(summary|profile|objective|about( me)?|career objective|profile summary|overview)$/,
  experience:
    /^(professional |work |relevant |teaching |employment |industry )?(experience|employment|work history|employment history|career history|internships?|professional background|experience details|experience summary)( details)?$/,
  education:
    /^(education|academics?|academic (qualifications?|background|details|record)|educational (qualifications?|background|details)|qualifications?|education (and|&) (training|qualifications?|certifications?))$/,
  skills:
    /^((key|core|technical|professional|top|other|computer|soft|it|personal) )?(skills?|competenc(y|ies)|expertise|strengths|technologies|tools|proficiency|technical proficiency|skills? set|skills (and|&) (tools|abilities|expertise))$/,
  projects: /^((academic|personal|key|major|selected) )?projects?( details| undertaken)?$/,
  certs:
    /^(certifications?|certificates?|licen[cs]es?( (and|&) certifications?)?|courses?|trainings?|training (and|&) certifications?|certifications? (and|&) (training|courses|licen[cs]es?))$/,
  languages: /^languages?( known| proficiency)?$/,
  awards:
    /^(awards?|achievements?|honou?rs?( (and|&) awards?)?|accomplishments?|awards? (and|&) (achievements?|recognition)|extra[- ]?curricular( activities)?|honors-awards|activities)$/,
  extra: /^(key (details|facts|highlights)|additional (information|details|info)|other (information|details)|highlights)$/,
  skip: /^(references?|declaration|personal (details|information|profile|data)|hobbies|interests?|hobbies (and|&) interests|contact( details| information| me)?|publications|signature|volunteer(ing)?( experience)?)$/
};
const headKey = l => {
  const s = norm(l)
    .replace(/[:\-\u2013\u2014_|.*#\u2022]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || s.length > 42) return null;
  for (const k in HEAD) if (HEAD[k].test(s)) return k;
  return null;
};
const HUMAN =
  /\b(english|hindi|punjabi|urdu|french|gujarati|tamil|telugu|marathi|bengali|haryanvi|malayalam|kannada|spanish|arabic|mandarin)\b/i;
const BULLET =
  /^\s*(?:[\u2022\u25cf\u25aa\u25e6\u2023\u2219\u00b7\u25cb\u25a0\u27a2\u27a4\u2713\u2714\uf0b7\uf0a7\uf0d8*]|-\s|\u2013\s|o\s(?=[A-Z])|>\s|\d{1,2}[.)]\s)\s*/;
const MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\\.?';
const D1 = `(?:${MON}\\s*,?\\s*'?\\d{2,4}|\\d{1,2}[/-]\\d{4}|\\d{1,2}[/-]\\d{1,2}[/-]\\d{4}|(?:19|20)\\d{2})`;
const RANGE = new RegExp(
  `(${D1})\\s*(?:-|\\u2013|\\u2014|\\bto\\b|\\btill\\b|\\bupto\\b)\\s*(${D1}|present|current(?:ly)?|now|till date|til date|till now|to date|today|ongoing|continuing|pursuing|date|\\d{2}(?=\\s*$|\\)))`,
  'i'
);
const SINGLE = new RegExp(`\\b(?:since|from|passing year|year of passing|batch)?\\s*:?\\s*(${D1})\\b`, 'i');
const DEGREE =
  /\b(b\.?\s?tech|m\.?\s?tech|b\.?\s?e\b\.?|b\.?\s?sc|m\.?\s?sc|b\.?\s?com|m\.?\s?com|b\.?\s?a\b\.?|m\.?\s?a\b\.?|b\.?\s?ed|m\.?\s?ed|bba|mba|bca|mca|ph\.?\s?d|llb|llm|mbbs|bds|gnm|anm|bachelor'?s?|master'?s?|diploma|d\.?\s?el\.?\s?ed|ntt|ett|jbt|pgdca|pgdm|pg diploma|post[- ]graduat|graduat(e|ion)|associate degree|high school|senior secondary|secondary|matriculation|intermediate|10th|12th|10\+2|class x{1,2}(ii)?\b|ssc|hsc|iti|polytechnic|certificate (in|of)|nursing)\b/i;
const SCHOOL =
  /\b(university|college|institute|school|academy|vidyalaya|polytechnic|iit|nit|board|cbse|icse|pseb|hbse|ignou|campus|faculty)\b/i;
const COMPANY =
  /\b(pvt|private|ltd|limited|inc|llp|llc|corp|corporation|company|co\.|technologies|technology|solutions|services|systems|group|industries|enterprises|school|college|university|academy|institute|hospital|clinic|bank|hotel|foundation|trust|consultan(t|cy|ts)|associates|agency|labs?|stores?|mart|retail|logistics|infotech|software|ministry|department|board|council|international|global|traders|works|motors|foods|pharma)\b/i;
const ROLE = new RegExp(
  Object.values(FAMILIES)
    .map(f => f.rx.source)
    .filter(s => s !== '$^')
    .join('|') +
    '|\\b(intern|trainee|executive|officer|manager|lead|head|analyst|consultant|associate|specialist|engineer|designer|architect|representative|operator|helper|apprentice|volunteer|freelancer?|founder|owner|partner|advisor|inspector|worker)\\b',
  'i'
);
const EMAIL = /[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
const PHONE = /(?:\+?\d[\d\s().-]{7,17}\d)/;
const URLRX =
  /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/[\w%-]+\/?|github\.com\/[\w-]+\/?|behance\.net\/[\w-]+|[a-z0-9-]+\.(?:github\.io|vercel\.app|netlify\.app|dev|me|portfolio)\/?[\w/-]*|https?:\/\/[^\s|,)]+)/gi;
const PLACES =
  /\b(zirakpur|chandigarh|mohali|sas nagar|panchkula|kharar|derabassi|dera bassi|ludhiana|amritsar|jalandhar|patiala|ambala(?: cantt)?|karnal|kurukshetra|yamunanagar|jagadhri|delhi|new delhi|gurugram|gurgaon|noida|greater noida|faridabad|ghaziabad|bengaluru|bangalore|hyderabad|pune|mumbai|navi mumbai|thane|chennai|kolkata|ahmedabad|jaipur|lucknow|indore|bhopal|kochi|coimbatore|shimla|dehradun|toronto|mississauga|brampton|scarborough|north york|etobicoke|markham|vaughan|richmond hill|oakville|hamilton|ottawa|kitchener|waterloo|london|windsor|barrie|guelph|vancouver|surrey|burnaby|calgary|edmonton|winnipeg|montreal|halifax|regina|saskatoon)\b/i;
export const CITY_RX = PLACES;
const CA =
  /toronto|mississauga|brampton|scarborough|north york|etobicoke|markham|vaughan|richmond hill|oakville|hamilton|ottawa|kitchener|waterloo|windsor|barrie|guelph|vancouver|surrey|burnaby|calgary|edmonton|winnipeg|montreal|halifax|regina|saskatoon|canada|ontario/i;

const cut = (l, m) =>
  clean(
    l
      .replace(m, ' ')
      .replace(/[()|]+\s*$/, '')
      .replace(/^\s*[()|,\-\u2013\u2014]+/, '')
      .replace(/[,|\-\u2013\u2014(]+\s*$/, '')
  );
function range(l) {
  const m = RANGE.exec(l);
  if (!m) return null;
  let a = parseYm(m[1]),
    b = parseYm(m[2]);
  if (/^\d{2}$/.test(m[2])) b = a.slice(0, 2) + m[2];
  return { start: a, end: b, raw: m[0] };
}
const splitHead = s =>
  s
    .split(/\s+\|\s+|\s{3,}|\t|\s+[\u2013\u2014]\s+|\s+-\s+|,\s+(?=[A-Z])|\s+(?:at|@)\s+(?=[A-Z])/)
    .map(clean)
    .filter(Boolean);

function nameFrom(lines, email) {
  for (const l of lines.slice(0, 8)) {
    const s = clean(
      l
        .replace(EMAIL, '')
        .replace(PHONE, '')
        .replace(/\b(name|resume|curriculum vitae|cv|bio-?data)\b\s*:?/gi, '')
        .split(/\s{3,}|\||\t/)[0]
    ).replace(/^(mr|mrs|ms|miss|dr|er|ca)\.?\s+/i, '');
    if (
      /^[\p{L}][\p{L}\p{M}.'\u2019 -]{2,40}$/u.test(s) &&
      s.split(/\s+/).length <= 5 &&
      !headKey(s) &&
      !ROLE.test(s) &&
      !COMPANY.test(s) &&
      !PLACES.test(s)
    )
      return /^[A-Z .'-]+$/.test(s) ? s.toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : s;
  }
  return '';
}

function entries(lines, kind) {
  // An entry starts at the heading lines around each date range
  const marks = [];
  lines.forEach((l, i) => {
    if (!BULLET.test(l)) {
      const r =
        range(l) ||
        (kind === 'education' && SINGLE.exec(l) ? { start: '', end: parseYm(SINGLE.exec(l)[1]), raw: SINGLE.exec(l)[0] } : null);
      if (r) marks.push({ i, r });
    }
  });
  const isBody = l => BULLET.test(l) || clean(l).length > 95 || (/[.;]$/.test(clean(l)) && clean(l).split(' ').length > 9);
  const out = [],
    left = [];
  if (!marks.length) return { out, left: lines };
  const firstAt = lines.slice(0, marks[0].i).filter(l => clean(l)).length,
    before = Math.min(firstAt, 2);
  const starts = marks.map((m, k) => {
    const lo = k ? marks[k - 1].i + 1 : 0;
    let s = m.i;
    const need = before;
    while (s > lo && m.i - s < need && !isBody(lines[s - 1]) && clean(lines[s - 1])) s--;
    return s;
  });
  lines.slice(0, starts[0]).forEach(l => left.push(l));
  marks.forEach((m, k) => {
    const end = k + 1 < marks.length ? starts[k + 1] : lines.length;
    const heads = [];
    let body = [];
    for (let i = starts[k]; i < end; i++) {
      const l = lines[i];
      if (!clean(l)) continue;
      if (i <= m.i) {
        const t = i === m.i ? cut(l, m.r.raw) : clean(l);
        if (t) heads.push(t);
      } else if (!body.length && heads.length < (kind === 'education' ? 3 : 2) && !isBody(l)) heads.push(clean(l));
      else body.push(l);
    }
    out.push({ heads, body, start: m.r.start, end: m.r.end });
  });
  return { out, left };
}
const bulletsOf = body => {
  const b = [];
  for (const l of body) {
    const t = clean(l.replace(BULLET, ''));
    if (!t) continue;
    if (BULLET.test(l) || !b.length || (/[.!?]$/.test(b[b.length - 1]) && /^[A-Z\d]/.test(t))) b.push(t);
    else b[b.length - 1] += ` ${t}`;
  }
  return b
    .map(x => x.replace(/^(responsibilities|roles? (and|&) responsibilities|key responsibilities|job profile)\s*:?-?\s*/i, ''))
    .filter(x => x.length > 2);
};

const roleish = x =>
  ROLE.test(x) &&
  (!COMPANY.test(x) ||
    /\b(manager|head|lead|officer|executive|engineer|teacher|assistant|analyst|accountant|nurse|clerk|supervisor|coordinator|director|consultant|developer|intern|associate|trainee)\s*(\(.*\))?$/i.test(
      x
    ));
const unlabel = x =>
  x
    .replace(/^(designation|role|position|title|company|organi[sz]ation|employer)\s*[:\-]\s*/i, '')
    .replace(/^[^\w\u0900-\u0a7f]+/, '');
const cityOff = s => {
  const m = new RegExp(`[,|(\\-\\u2013]\\s*(${PLACES.source}[^|]*)$`, 'i').exec(s);
  return m ? [clean(s.slice(0, m.index)), clean(m[1]).split(/[,(]/)[0]] : [s, ''];
};
function expEntry({ heads, body, start, end }) {
  // Title on one line and employer on the next: keep each line whole
  if (heads.length === 2) {
    const [a, b] = heads.map(unlabel),
      one = x => !/\s+[|\u2013\u2014]\s+|\s{3,}|\s-\s/.test(x);
    const ra = roleish(a),
      rb = roleish(b);
    if (one(a) && one(b) && ra !== rb) {
      const [title] = cityOff(ra ? a : b),
        [company, city] = cityOff(ra ? b : a);
      return { id: uid('e'), title, company, city, start, end, bullets: bulletsOf(body) };
    }
  }
  let parts = heads
    .flatMap(splitHead)
    .map(x =>
      x.replace(/^(designation|role|position|title|company|organi[sz]ation|employer)\s*[:\-]\s*/i, '').replace(/^\W+/, '')
    )
    .filter(x => x && !/^\(?\d+ (years?|yrs?|months?|mos?)/i.test(x));
  let city = '';
  parts = parts.filter(x => {
    const m = PLACES.exec(x);
    if (m && !city && x.length - m[0].length < 14 && !COMPANY.test(x.replace(m[0], '')) && !ROLE.test(x)) {
      city = clean(x);
      return false;
    }
    return !/^(india|canada|punjab|haryana|ontario|on|bc|karnataka)$/i.test(x);
  });
  const score = x => (ROLE.test(x) ? 2 : 0) - (COMPANY.test(x) ? 2.5 : 0);
  const order = [...parts].sort((a, b) => score(b) - score(a));
  const title = order[0] && (score(order[0]) > -1 || parts.length > 1) ? order[0] : '';
  const company = parts.filter(x => x !== title).sort((a, b) => score(a) - score(b))[0] || '';
  if (!city) {
    const m = PLACES.exec(heads.join(' '));
    if (m && !company.includes(m[0])) city = m[0];
  }
  const rest = parts.filter(x => x !== title && x !== company);
  const bullets = bulletsOf(body);
  if (rest.length) bullets.unshift(...rest.filter(x => x.length > 12));
  return { id: uid('e'), title, company, city, start, end, bullets };
}
function eduEntry({ heads, body, start, end }) {
  const all = [...heads, ...body.map(l => clean(l.replace(BULLET, '')))].filter(Boolean);
  const text = all.join(' | ');
  const g =
    /(?:cgpa|gpa|sgpa|percentage|marks|grade|score|aggregate)?\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?\s*%|\d(?:\.\d{1,2})?\s*(?:\/\s*10|\/\s*4(?:\.0)?|cgpa|gpa)|(?:cgpa|gpa)\s*[:\-]?\s*\d(?:\.\d{1,2})?)/i.exec(
      text
    ) ||
    /\b([A-F][+-]?\s+grade|grade\s*[:\-]?\s*[A-F][+-]?\d?|(?:first|second) (?:class|division)(?: with distinction)?|distinction)\b/i.exec(
      text
    );
  const parts = all
    .flatMap(splitHead)
    .map(x => clean(g ? x.replace(g[0], ' ') : x).replace(/^[\W]+|[,|\-\s]+$/g, ''))
    .filter(x => x.length > 1);
  const degree = parts.find(x => DEGREE.test(x) && !/^(university|college|institute)/i.test(x)) || '';
  const school = parts.find(x => x !== degree && SCHOOL.test(x)) || parts.find(x => x !== degree && !PLACES.test(x)) || '';
  const field = parts.find(
    x =>
      x !== degree &&
      x !== school &&
      /^(in|of)\s|engineering|science|commerce|arts|mathematics|english|management|computer/i.test(x) &&
      !SCHOOL.test(x)
  );
  return {
    id: uid('s'),
    degree: clean(degree + (field && !degree.includes(field) ? `, ${field.replace(/^(in|of)\s/i, '')}` : '')),
    school,
    city: (PLACES.exec(text) || [''])[0],
    start,
    end,
    grade: g ? clean(g[0].replace(/^[\s:\-]+/, '')) : ''
  };
}

// lines: string[]  ->  profile draft
export function parseCv(input) {
  const lines = (Array.isArray(input) ? input : String(input ?? '').split(/\r?\n/)).map(l =>
    String(l)
      .replace(/[\u00a0]/g, ' ')
      .replace(/\s+$/, '')
  );
  const all = lines.join('\n'),
    p = emptyProfile(),
    sec = { top: [] };
  let cur = 'top';
  for (const raw of lines) {
    let l = raw;
    let k = headKey(l);
    if (!k) {
      const m = /^\s*([A-Za-z &]{4,40}?)\s*[:\-\u2013]\s+(.{3,})$/.exec(l);
      const kk = m && headKey(m[1]);
      if (
        kk &&
        kk !== 'skip' &&
        cur !== 'experience' &&
        cur !== 'projects' &&
        cur !== 'extra' &&
        !(cur === 'skills' && (kk === 'skills' || kk === 'certs' || (kk === 'languages' && !HUMAN.test(m[2]))))
      ) {
        cur = kk;
        (sec[cur] ||= []).push(m[2]);
        continue;
      }
    }
    if (k) {
      cur = k;
      sec[cur] ||= [];
      if (k === 'skip') sec.skip.push(l);
      continue;
    }
    (sec[cur] ||= []).push(l);
  }
  const top = sec.top.filter(l => clean(l));
  p.email = (EMAIL.exec(all) || [''])[0].toLowerCase();
  const ph = [...all.matchAll(new RegExp(PHONE, 'g'))]
    .map(m => clean(m[0]))
    .find(x => {
      const d = x.replace(/\D/g, '');
      return d.length >= 10 && d.length <= 13 && !/^(19|20)\d{2}\D+(19|20)\d{2}$/.test(x);
    });
  p.phone = ph || '';
  p.links = uniq([...all.matchAll(URLRX)].map(m => m[0].replace(/[.,;]$/, '')).filter(u => !EMAIL.test(u)))
    .slice(0, 4)
    .map(u => ({ label: /linkedin/i.test(u) ? 'LinkedIn' : /github/i.test(u) ? 'GitHub' : 'Website', url: u }));
  p.name = nameFrom(top.length ? top : lines, p.email);
  const near = top.slice(0, 10).map(clean);
  p.headline =
    near.find(
      l => l !== p.name && norm(l) !== norm(p.name) && ROLE.test(l) && l.length < 80 && !EMAIL.test(l) && !/[.]$/.test(l)
    ) || '';
  const pl = PLACES.exec(near.join(' ')) || PLACES.exec((sec.skip || []).join(' '));
  if (pl) p.city = pl[0].replace(/\b\w/g, c => c.toUpperCase());
  if (CA.test(near.join(' ')) || /\+1[\s(-]/.test(p.phone)) p.country = 'CA';
  p.summary = clean((sec.summary || []).map(l => l.replace(BULLET, '')).join(' '));
  if (!p.summary) {
    const s = top.find(l => clean(l).length > 110);
    if (s) p.summary = clean(s);
  }
  const ex = entries(sec.experience || [], 'experience');
  p.experience = ex.out.map(expEntry);
  p.leftover.push(...ex.left.map(clean).filter(Boolean));
  const ed = entries(sec.education || [], 'education');
  p.education = ed.out.map(eduEntry).filter(e => e.degree || e.school);
  p.leftover.push(
    ...ed.left.map(clean).filter(x => x && !/^(s\.? ?no|year|degree|course|board|percentage|institution)/i.test(x))
  );
  const sk = (sec.skills || [])
    .flatMap(l =>
      clean(l.replace(BULLET, ''))
        .replace(/^[A-Za-z &/]{3,32}:\s*/, '')
        .split(/\s*[,;|\u2022\u00b7]\s*|\s{3,}|\t/)
    )
    .map(x => clean(x).replace(/[.]$/, ''))
    .filter(x => x.length > 1);
  p.skills = uniq(
    [
      ...sk.filter(x => x.length <= 42 && x.split(' ').length <= 6),
      ...(sk.length ? [] : findSkills((sec.experience || []).join('\n')).map(s => s.name))
    ],
    norm
  ).slice(0, 40);
  p.leftover.push(...sk.filter(x => x.length > 42 || x.split(' ').length > 6));
  let pr = null;
  for (const l of sec.projects || []) {
    const t = clean(l.replace(BULLET, ''));
    if (!t) continue;
    if (!BULLET.test(l) && t.length < 90 && !/[.]$/.test(t)) {
      const r = range(t) || null;
      pr = {
        id: uid('p'),
        name: cut(t, r?.raw || '\u0000'),
        link: (t.match(/(https?:\/\/|github\.com)\S+/) || [''])[0],
        date: r ? t.match(r.raw)?.[0] || '' : '',
        bullets: []
      };
      p.projects.push(pr);
    } else if (pr) pr.bullets.push(t);
    else {
      pr = { id: uid('p'), name: t.split(/[:\u2013-]\s/)[0].slice(0, 80), link: '', date: '', bullets: [t] };
      p.projects.push(pr);
    }
  }
  p.certs = (sec.certs || [])
    .map(l => clean(l.replace(BULLET, '')))
    .filter(Boolean)
    .map(t => {
      const y = /\b((?:19|20)\d{2})\b/.exec(t);
      const [name, by = ''] = clean(y ? t.replace(y[0], '').replace(/[(),|\-\s]+$/, '') : t).split(
        /\s+[\u2013\u2014|-]\s+|,\s+(?=[A-Z])| by | from /
      );
      return { id: uid('c'), name: clean(name), by: clean(by), date: y ? y[1] : '' };
    });
  p.languages = uniq(
    (sec.languages || [])
      .join(',')
      .split(/[,;|\u2022\u00b7\n]/)
      .map(x => clean(x.replace(BULLET, '')))
      .filter(x => x && x.length < 40)
      .map(x => {
        const m = /^([A-Za-z]+)\s*[(:\-\u2013]?\s*([^)]*)\)?$/.exec(x);
        return m ? { name: m[1], level: clean(m[2]) } : { name: x, level: '' };
      }),
    l => norm(l.name)
  );
  p.awards = bulletsOf(sec.awards || []);
  for (const l of sec.extra || []) {
    const m = /^\s*([^:]{3,30}):\s*(.+)$/.exec(clean(l.replace(BULLET, '')));
    const k = m && Object.keys(EXTRA_LABEL).find(x => norm(EXTRA_LABEL[x]) === norm(m[1]));
    if (k && !p.extra[k]) p.extra[k] = clean(m[2]);
    else if (clean(l)) p.leftover.push(clean(l));
  }
  if (!p.experience.length && !p.education.length) p.leftover.push(...top.slice(1).map(clean));
  return finish(p);
}
function finish(p) {
  p.family = familyOf([p.headline, ...p.experience.slice(0, 2).map(e => e.title), ...p.education.map(e => e.degree)].join(' '));
  if (p.family === 'other') p.family = '';
  p.leftover = uniq(p.leftover.filter(x => x.length > 2)).slice(0, 60);
  p.unchecked = ['contact', 'summary', 'experience', 'education', 'skills', 'projects', 'certs', 'languages', 'awards'].filter(
    k => k === 'contact' || (k === 'summary' ? p.summary : p[k].length)
  );
  return p;
}

// LinkedIn "Save to PDF": a side column, then name, headline, place, and jobs listed company first
export const looksLinkedIn = t =>
  /linkedin\.com\/in\//i.test(t) &&
  /(^|\n)\s*(Top Skills|Contact|Experience)\s*(\n|$)/.test(t) &&
  /\(\d+ (years?|months?|yrs?|mos?)|\bPage 1 of \d/i.test(t);
export function parseLinkedIn(side, main) {
  const p = emptyProfile(),
    s = side.map(clean).filter(Boolean),
    m = main.map(clean).filter(l => l && !/^Page \d+ of \d+$/i.test(l));
  let k = '';
  for (const l of s) {
    if (/^(contact|top skills|languages|certifications|honors-awards|publications)$/i.test(l)) {
      k = l.toLowerCase();
      continue;
    }
    if (k === 'contact' || !k) {
      const e = EMAIL.exec(l);
      if (e) p.email = e[0].toLowerCase();
      else if (/linkedin\.com\/in\//i.test(l)) p.links.push({ label: 'LinkedIn', url: l.replace(/\s*\(.*$/, '') });
      else if (/\(linkedin\)/i.test(l) && p.links[0]) p.links[0].url += l.replace(/\s*\(.*$/, '');
      else if (PHONE.test(l) && !p.phone) p.phone = clean(l.replace(/\((mobile|home|work)\)/i, ''));
    } else if (k === 'top skills') p.skills.push(l);
    else if (k === 'languages') {
      const x = /^(.+?)\s*(?:\((.+)\))?$/.exec(l);
      p.languages.push({ name: x[1], level: x[2] || '' });
    } else if (k === 'certifications') p.certs.push({ id: uid('c'), name: l, by: '', date: '' });
    else if (k === 'honors-awards') p.awards.push(l);
  }
  const at = h => m.findIndex(l => new RegExp(`^${h}$`, 'i').test(l));
  const iS = at('Summary'),
    iE = at('Experience'),
    iD = at('Education');
  const first = [iS, iE, iD].filter(i => i >= 0).sort((a, b) => a - b)[0] ?? m.length;
  const top = m.slice(0, first);
  p.name = top[0] || '';
  p.city =
    top.length > 1 && /,|area|region|india|canada/i.test(top[top.length - 1])
      ? top[top.length - 1].split(',')[0].replace(/^greater\s|\s(area|region)$/gi, '')
      : '';
  p.headline = clean(top.slice(1, p.city ? -1 : undefined).join(' '));
  if (CA.test(top.join(' '))) p.country = 'CA';
  if (iS >= 0)
    p.summary = clean(
      m
        .slice(
          iS + 1,
          [iE, iD, m.length].find(x => x > iS)
        )
        .join(' ')
    );
  if (iE >= 0) {
    const x = m.slice(iE + 1, iD > iE ? iD : m.length);
    let company = '',
      prev = -1;
    const marks = x.map((l, i) => [i, range(l)]).filter(([, r]) => r);
    marks.forEach(([i, r], n) => {
      const title = x[i - 1] || '';
      const before = x.slice(prev + 1, i - 1);
      const tot = before.findLastIndex(l => /^\d+ (years?|months?)/i.test(l));
      let used = 0;
      if (tot > 0) {
        company = before[tot - 1];
        used = before.length - tot + 1;
      } else if (!n) company = before[before.length - 1] || '';
      else if (before.length && before[before.length - 1].length < 60 && !/[.]$/.test(before[before.length - 1])) {
        company = before[before.length - 1];
        used = 1;
      }
      if (n && p.experience.length) {
        const b = before.slice(0, before.length - used);
        const e = p.experience[p.experience.length - 1];
        if (b.length && PLACES.test(b[0]) && b[0].length < 70) e.city = b.shift().split(',')[0];
        e.bullets = bulletsOf(b);
      }
      p.experience.push({ id: uid('e'), title, company, city: '', start: r.start, end: r.end, bullets: [] });
      prev = i;
    });
    const b = x.slice(prev + 1),
      e = p.experience[p.experience.length - 1];
    if (e) {
      if (b.length && (PLACES.test(b[0]) || /,\s*(india|canada)/i.test(b[0])) && b[0].length < 70)
        e.city = b.shift().split(',')[0];
      e.bullets = bulletsOf(b);
    }
  }
  if (iD >= 0) {
    const d = m.slice(iD + 1);
    let school = '';
    for (const l of d) {
      const y = /\(?\s*((?:[A-Z][a-z]+ )?(?:19|20)\d{2})\s*[-\u2013]\s*((?:[A-Z][a-z]+ )?(?:19|20)\d{2})\s*\)?/.exec(l);
      if (y || /\u00b7/.test(l) || (DEGREE.test(l) && school)) {
        p.education.push({
          id: uid('s'),
          degree: clean((y ? l.replace(y[0], '') : l).replace(/\s*\u00b7\s*$/, '').replace(/\s*\u00b7\s*/, ' ')),
          school,
          city: '',
          start: y ? parseYm(y[1]) : '',
          end: y ? parseYm(y[2]) : '',
          grade: ''
        });
        school = '';
      } else {
        if (school) p.education.push({ id: uid('s'), degree: '', school, city: '', start: '', end: '', grade: '' });
        school = l;
      }
    }
    if (school) p.education.push({ id: uid('s'), degree: '', school, city: '', start: '', end: '', grade: '' });
  }
  return finish(p);
}
