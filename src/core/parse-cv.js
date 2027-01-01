// Turns the text of an old CV into facts. It never throws text away: anything not understood goes to `leftover`.
import { clean, norm, parseYm, plainLetters, uid, uniq } from './util.js';
import { emptyProfile, EXTRA_LABEL } from './profile.js';
import { findSkills, familyOf, FAMILIES } from './skills.js';

const HEAD = {
  summary:
    /^((professional|career|executive|personal|brief) )?(summary|profile|objectives?|overview|synopsis|snapshot|about( me)?|career objectives?|profile summary)$/,
  experience:
    /^((professional|work|working|relevant|teaching|employment|industry|industrial|total|organi[sz]ational|corporate|previous|past|present|current|job) )*(experience|employment|history|internships?|background|career (graph|path|progression)|industrial training|summer training|internships? and trainings?|trainings? and internships?)( (details|summary|profile|history|record))?$/,
  education:
    /^(((academic|educational?|professional|technical|other|additional|scholastic|highest) )*(and )?((academic|educational?|professional|technical) )?(qualifications?|education|academics?|background|credentials|record)( (details|record|profile))?|academics?|academic (details|profile)|educational (details|profile)|scholastics|education and (training|qualifications?|certifications?|credentials))$/,
  skills:
    /^(((key|core|technical|professional|top|other|additional|computer|soft|it|personal|interpersonal|software|functional) )*(skills?|competenc(y|ies)|expertise|strengths?|technologies|tools|proficiency|knowledge|literacy)( set)?|skill ?sets?|areas? of expertise|(skills?|strengths?|tools) and (tools|abilities|expertise|competenc(y|ies)|technologies|skills?|strengths?)|software known)$/,
  projects: /^((academic|personal|key|major|minor|selected|live) )?projects?( (details|undertaken|work|handled|experience))?$/,
  certs:
    /^((professional|online|additional) )?(certifications?|certificates?|licen[cs]es?|courses?|trainings?|workshops?|seminars?)( (and) (certifications?|certificates?|licen[cs]es?|courses?|trainings?|workshops?|seminars?))?( (attended|completed|courses?))?$/,
  languages: /^(languages?|linguistics?)( (known|proficiency|skills?|abilities))?$/,
  awards:
    /^((key|scholastic|academic|professional|major) )?(awards?|achievements?|honou?rs|accomplishments?|accolades|recognitions?|honors awards|activities|(extra|co) ?curricular( (activities|achievements))?|positions? of responsibilit(y|ies))( and (awards?|achievements?|honou?rs|recognitions?|activities|(extra|co) ?curricular( activities)?))?$/,
  extra: /^(key (details|facts|highlights)|additional (information|details|info)|other (information|details)|highlights)$/,
  // Kept aside for the person to place, never thrown away
  aside:
    /^(hobbies|interests?|(hobbies|interests?) and (interests?|hobbies)|areas? of interest|publications?|research papers?|registrations?( details)?|(professional )?memberships?|(professional )?affiliations?|patents?|conferences?( attended)?|scholarships?|availability|volunteer(ing)?( (work|experience|activities))?|social work|community (service|work))$/,
  skip: /^(references?|declaration|personal (details|information|profile|data|dossier|vitae|minutiae|particulars|snippets)|contact( (details|information|me))?|signature)$/
};
// Headings and dates are all that stands in the margin of some CVs
export const marginal = t => !!headKey(t) || !!range(t) || /^\W*(?:19|20)\d{2}\W*$/.test(t);
export const isHeading = t => !!headKey(t);
const headKey = l => {
  const s = norm(l)
    .replace(/[:\-\u2013\u2014_|.*#\u2022]+/g, ' ')
    .replace(/\s\(?\d+\+? ?(years?|yrs?|months?)\)?\s*$/, '')
    .replace(/\s*(?:&|\/|\band\b)\s*/g, ' and ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || s.length > 46) return null;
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
  /\b(b\.?\s?tech|m\.?\s?tech|b\.?\s?e\b\.?|b\.?\s?sc|m\.?\s?sc|b\.?\s?com|m\.?\s?com|b\.?\s?a\b\.?|m\.?\s?a\b\.?|b\.?\s?ed|m\.?\s?ed|bba|mba|bca|mca|ph\.?\s?d|llb|llm|mbbs|bds|gnm|anm|bachelor'?s?|master'?s?|diploma|d\.?\s?el\.?\s?ed|ntt|ett|jbt|pgdca|pgdm|pg diploma|post[- ]graduat|graduat(e|ion)|associate degree|high school|senior secondary|secondary|matric(?:ulation)?|intermediate|10th|12th|10\+2|class x{1,2}(ii)?\b|ssc|hsc|iti|polytechnic|certificate (in|of)|nursing)\b/i;
const SCHOOL =
  /\b(university|college|institute|school|academy|vidyalaya|polytechnic|iit|nit|board|cbse|icse|pseb|hbse|ignou|campus|faculty)\b/i;
const COMPANY =
  /\b(pvt|private|ltd|limited|inc|llp|llc|corp|corporation|company|co\.|technologies|technology|solutions|services|systems|group|industries|enterprises|school|college|university|academy|institute|hospital|clinic|bank|hotel|foundation|trust|consultan(t|cy|ts)|associates|agency|labs?|stores?|mart|retail|logistics|infotech|software|developers|builders|engineers|designers|architects|caterers|promoters|planners|decorators|printers|publishers|distributors|suppliers|dealers|contractors|jewellers|transport(?:ers)?|roadways|travels|hospitality|media|studios?|resorts?|airlines?|insurance|finserv|automobiles|steels?|textiles|mills|infra|constructions?|estates?|pharmacy|pharmaceuticals|diagnostics?|ministry|department|board|council|international|global|traders|works|motors|foods|pharma)\b/i;
const ROLE = new RegExp(
  Object.values(FAMILIES)
    .map(f => f.rx.source)
    .filter(s => s !== '$^')
    .join('|') +
    '|\\b(intern|trainee|executive|officer|manager|lead|head|analyst|consultant|associate|specialist|engineer|designer|architect|representative|operator|helper|apprentice|volunteer|freelancer?|founder|owner|partner|advisor|inspector|worker)\\b',
  'i'
);
const EMAIL = /[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
const PHONE = /(?:\(?\+?\d[\d\s().-]{7,17}\d)/;
const URLRX =
  /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/[\w%-]+\/?|github\.com\/[\w-]+\/?|behance\.net\/[\w-]+|[a-z0-9-]+\.(?:github\.io|vercel\.app|netlify\.app|dev|me|portfolio)\/?[\w/-]*|https?:\/\/[^\s|,)]+)/gi;
const PLACES =
  /\b(zirakpur|chandigarh|mohali|sas nagar|panchkula|kharar|derabassi|dera bassi|ludhiana|amritsar|jalandhar|patiala|ambala(?: cantt)?|karnal|kurukshetra|yamunanagar|jagadhri|delhi|new delhi|gurugram|gurgaon|noida|greater noida|faridabad|ghaziabad|bengaluru|bangalore|hyderabad|pune|mumbai|navi mumbai|thane|chennai|kolkata|ahmedabad|jaipur|lucknow|indore|bhopal|kochi|coimbatore|shimla|dehradun|rajpura|khanna|phagwara|hoshiarpur|pathankot|bathinda|moga|firozpur|sangrur|barnala|ropar|nawanshahr|panipat|sonipat|rohtak|hisar|sirsa|bhiwani|rewari|kaithal|baddi|solan|dharamshala|haridwar|roorkee|rishikesh|meerut|agra|kanpur|varanasi|prayagraj|bareilly|moradabad|aligarh|jodhpur|udaipur|ajmer|bikaner|surat|vadodara|rajkot|nagpur|nashik|raipur|ranchi|patna|bhubaneswar|guwahati|siliguri|visakhapatnam|vijayawada|mysuru|mysore|mangalore|madurai|thiruvananthapuram|trivandrum|kozhikode|goa|jammu|srinagar|gwalior|howrah|manesar|lalru|banur|kurali|morinda|dhakoli|baltana|pinjore|kalka|parwanoo|nalagarh|barwala|kala amb|paonta sahib|toronto|mississauga|brampton|scarborough|north york|etobicoke|markham|vaughan|richmond hill|oakville|hamilton|ottawa|kitchener|waterloo|london|windsor|barrie|guelph|vancouver|surrey|burnaby|calgary|edmonton|winnipeg|montreal|halifax|regina|saskatoon|brantford|ajax|pickering|whitby|oshawa|newmarket|caledon|niagara falls|st\.? catharines|kingston|sudbury|thunder bay|sarnia|red deer|lethbridge|medicine hat|kelowna|kamloops|abbotsford|langley|coquitlam|nanaimo|moncton|fredericton|charlottetown|laval|gatineau)\b/i;
export const CITY_RX = PLACES;
const CA =
  /toronto|mississauga|brampton|scarborough|north york|etobicoke|markham|vaughan|richmond hill|oakville|hamilton|ottawa|kitchener|waterloo|windsor|barrie|guelph|vancouver|surrey|burnaby|calgary|edmonton|winnipeg|montreal|halifax|regina|saskatoon|brantford|ajax|pickering|whitby|oshawa|newmarket|caledon|niagara falls|st\.? catharines|sudbury|thunder bay|sarnia|red deer|lethbridge|medicine hat|kelowna|kamloops|abbotsford|coquitlam|nanaimo|moncton|fredericton|charlottetown|gatineau|canada|ontario/i;

const cut = (l, m) => {
  const t = l
    .replace(m, ' ')
    .replace(/[(|]+[)\s]*$/, '')
    .replace(/^\s*[()|,:\-\u2013\u2014]+/, '')
    .replace(/[,|\-\u2013\u2014(]+\s*$/, '');
  return clean(t.split(')').length > t.split('(').length ? t.replace(/\)\s*$/, '') : t);
};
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
        .replace(/^[\s|:.-]+/, '')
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

// Columns arrive as tabs, wide gaps or " | "
const cells = l => l.replace(/\s*\t\s*|\s{3,}/g, ' | ').replace(/^\s*\d{1,2}[.)]?\s*\|\s*/, '');
// "Examination | Board | Year | Percentage" names the columns and is no entry
const COLUMN =
  /\b(examination|exam|degree|course|class|qualifications?|s\.? ?no|sr\.? ?no|board|university|institut(?:e|ion)|college|school|year|passing|percentage|marks|division|cgpa|grade|stream|subjects?|organi[sz]ation|company|employer|designation|duration|period)\b/gi;
const isColumns = l => !/\d{2}/.test(l) && (l.match(COLUMN) || []).length > 2 && clean(l).split(' ').length < 15;
// "Sales Executive, Airtel, Patiala" has the post and the employer, so the next line is already about the work
const whole = heads => {
  const q = heads.flatMap(splitHead).filter(x => !(PLACES.test(x) && x.length < 20));
  return q.length > 1 && q.some(x => ROLE.test(x));
};
// "Example Logistics Ltd., Gurugram": only names, so still the employer
const employer = l => {
  const w = clean(l).split(' ');
  return (
    w.length < 12 &&
    (COMPANY.test(l) || !!cityOff(clean(l))[1]) &&
    !w.some(x => /^[a-z]/.test(x) && !/^(of|and|the|for|at|in|de)$/.test(x))
  );
};
function entries(all, kind) {
  const names = all.find(isColumns),
    percent = names && /%|percent|marks/i.test(names),
    lines = all
      .filter(l => !isColumns(l))
      .map(l => (percent ? cells(l).replace(/(\|\s*)(\d{2}(?:\.\d{1,2})?)(?=\s*(?:\||$))/g, '$1$2%') : l));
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
        const t = i === m.i ? cut(cells(l), m.r.raw) : clean(cells(l));
        if (t) heads.push(t);
      } else if (
        !body.length &&
        heads.length < (kind === 'education' ? 3 : 2) &&
        !isBody(l) &&
        !(kind === 'experience' && whole(heads) && !employer(l))
      )
        heads.push(clean(cells(l)));
      else body.push(l);
    }
    out.push({ heads, body, start: m.r.start, end: m.r.end });
  });
  return { out, left };
}
// `wrapped`: the lines of a PDF or a scan, where one sentence runs over several lines
const bulletsOf = (body, wrapped) => {
  const b = [];
  for (const l of body) {
    const t = clean(l.replace(BULLET, '')),
      last = b.at(-1);
    if (!t) continue;
    if (
      BULLET.test(l) ||
      !last ||
      (/[.!?]$/.test(last) && /^[A-Z\d]/.test(t)) ||
      (!wrapped && /^[\p{Lu}\d]/u.test(t) && !/[,;&]$|\b(and|or|of|the|with|for|to|in)$/i.test(last))
    )
      b.push(t);
    else b[b.length - 1] += ` ${t}`;
  }
  return b.map(x => x.replace(new RegExp(`^${DUTIES}\\s*:?-?\\s*`, 'i'), '')).filter(x => x.length > 2);
};
const DUTIES =
  '(?:(?:key |main |job |work |major )?(?:responsibilit(?:y|ies)|duties)(?: handled)?|roles? (?:and|&) responsibilit(?:y|ies)|job (?:profile|description)|nature of (?:work|job)|work profile)';

// "Worked as Accountant with Bansal Traders, Rajpura from June 2019 to March 2021"
const WORK = '(?:work(?:ed|ing|s)?|serv(?:ed|ing)|employed|joined|job|experience|internship|training)';
const AS = new RegExp(
    `\\b${WORK}\\s+as\\s+(?:an?\\s+)?(.{3,60}?)\\s+(?:with|at|in|for|by|under|of)\\s+(?:an?\\s+|the\\s+)?(.{3,90})$`,
    'i'
  ),
  WITH = new RegExp(`\\b${WORK}\\s+(?:with|at|in|for|by|under)\\s+(?:the\\s+)?(.{3,80}?)\\s+as\\s+(?:an?\\s+)?(.{3,60})$`, 'i'),
  SINCE = new RegExp(`\\b(?:since|from|w\\.?e\\.?f\\.?)\\s+(${D1})(?:\\s+(?:onwards?|till (?:date|now)|to date))?`, 'i');
function told(line) {
  const t = clean(line.replace(BULLET, '')),
    r = range(t),
    f = !r && SINCE.exec(t);
  const rest = clean(
    (r ? t.replace(r.raw, ' ') : f ? t.replace(f[0], ' ') : t)
      .replace(/\s+(?:from|since|during|for the period(?: of)?|w\.?e\.?f\.?)\s*(?=[.,;]?\s*$)/i, '')
      .replace(/[\s.,;]+$/, '')
  );
  const a = AS.exec(rest),
    b = !a && WITH.exec(rest);
  if (!a && !b) return null;
  const [company, city] = cityOff(clean(a ? a[2] : b[1]));
  return {
    id: uid('e'),
    title: clean(a ? a[1] : b[2]).replace(/[.,;]$/, ''),
    company: company.replace(/[.,;]$/, ''),
    city,
    start: r ? r.start : f ? parseYm(f[1]) : '',
    end: r ? r.end : f ? 'present' : '',
    bullets: [],
    dated: !!(r || f)
  };
}

const roleish = x =>
  ROLE.test(x) &&
  (!COMPANY.test(x) ||
    /\b(manager|head|lead|officer|executive|engineer|teacher|assistant|analyst|accountant|nurse|clerk|supervisor|coordinator|director|consultant|developer|intern|associate|trainee)\s*(\(.*\))?$/i.test(
      x
    ));
const OF =
  /^(?:(?:name of (?:the )?)?(?:hospital|company|organi[sz]ation|school|institut(?:e|ion)|employer|firm|college)(?: name)?|designation|role|position(?: held)?|post(?: held)?|title|worked (?:at|with|in))\s*[:\-]\s*/i;
const unlabel = x => x.replace(OF, '').replace(/^[^\w\u0900-\u0a7f]+/, '');
const cityOff = s => {
  const m = new RegExp(`[,|(\\-\\u2013]\\s*(${PLACES.source}[^|]*)$`, 'i').exec(s);
  return m ? [clean(s.slice(0, m.index)), clean(m[1]).split(/[,(]/)[0]] : [s, ''];
};
function expEntry({ heads, body, start, end }, wrapped) {
  // Title on one line and employer on the next: keep each line whole
  if (heads.length === 2) {
    const [a, b] = heads.map(unlabel),
      one = x => !/\s+[|\u2013\u2014]\s+|\s{3,}|\s-\s/.test(x);
    const ra = roleish(a),
      rb = roleish(b);
    if (one(a) && one(b) && ra !== rb) {
      const [title] = cityOff(ra ? a : b),
        [company, city] = cityOff(ra ? b : a);
      return { id: uid('e'), title, company, city, start, end, bullets: bulletsOf(body, wrapped) };
    }
  }
  let parts = heads
    .flatMap(splitHead)
    .map(x => x.replace(OF, '').replace(/^\W+/, ''))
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
  const bullets = bulletsOf(body, wrapped);
  if (rest.length) bullets.unshift(...rest.filter(x => x.length > 12));
  return { id: uid('e'), title, company, city, start, end, bullets, rest: rest.filter(x => x.length < 13 && x.length > 2) };
}
const GRADE =
    /(?:cgpa|gpa|sgpa|percentage|marks|grade|score|aggregate)?\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?\s*%|\d(?:\.\d{1,2})?\s*(?:\/\s*10|\/\s*4(?:\.0)?|cgpa|gpa)|(?:cgpa|gpa)\s*[:\-]?\s*\d(?:\.\d{1,2})?(?:\s*\/\s*\d{1,2}(?:\.0)?)?)/i,
  DIVISION =
    /\b([A-F][+-]?\s+grade|grade\s*[:\-]?\s*[A-F][+-]?\d?|(?:first|second|1st|2nd) (?:class|division)(?: with distinction)?|distinction)\b/i,
  FIELD =
    /^(in|of)\s|engineering|science|commerce|arts|mathematics|english|management|computer|medical|humanities|economics|business|administration/i;
function eduEntry({ heads, body, start, end }) {
  const all = [...heads, ...body.map(l => clean(cells(l).replace(BULLET, '')))].filter(Boolean);
  const text = all.join(' | ');
  const g = GRADE.exec(text) || DIVISION.exec(text);
  // What is left once the year and the marks are out: "M.Sc. Mathematics from Kurukshetra University in with"
  const bare = x => {
    let t = clean(g ? x.replace(clean(g[0]), ' ') : x),
      was;
    do {
      was = t;
      t = clean(
        t
          .replace(
            /\s+(?:in|with|during|passed|passing|session|year|and|secured|securing|obtained|scored|scoring|having|by|batch)$/i,
            ''
          )
          .replace(/^[^\p{L}\d]+|[\s,;|(\u2013-]+$/gu, '')
      );
    } while (t !== was);
    return t;
  };
  const cell = all
    .flatMap(x => x.split(/\s*\|\s*|\s+from\s+(?=\p{Lu})/u))
    .map(bare)
    .filter(x => x.length > 1);
  const parts = cell
    .flatMap(splitHead)
    .map(bare)
    .filter(x => x.length > 1);
  const isDeg = x => DEGREE.test(x) && !/^(university|college|institute)/i.test(x);
  const town = x => PLACES.test(x) && x.replace(PLACES, '').replace(/[^\p{L}]/gu, '').length < 3;
  const school =
    parts.find(x => SCHOOL.test(x) && !isDeg(x)) ||
    parts.find(x => SCHOOL.test(x) && x !== parts.find(isDeg)) ||
    parts.find(x => !isDeg(x) && !town(x) && !FIELD.test(x)) ||
    '';
  // The degree keeps its own words, commas included, without the school and the town
  const at = cell.find(isDeg) || '';
  const own = at.split(/(\s*,\s+|\s+[-\u2013\u2014]\s+|\s+at\s+)/).reduce((out, x, n, a) => {
    if (n % 2) return out;
    const y = bare(x);
    return !y || y === school || town(y) || /^(india|canada|punjab|haryana|ontario|on|bc)$/i.test(y)
      ? out
      : out + (out ? a[n - 1] : '') + x;
  }, '');
  const more = cell.find(x => x !== at && x !== school && !x.includes(school) && !town(x) && FIELD.test(x) && !SCHOOL.test(x));
  const degree = bare(own + (own && more ? `, ${more.replace(/^(in|of)\s/i, '')}` : ''));
  return {
    id: uid('s'),
    degree,
    school,
    city: (PLACES.exec(text.replace(school, ' ')) || PLACES.exec(text) || [''])[0],
    start,
    end,
    grade: g ? clean(g[0].replace(/^[\s:\-]+/, '')) : '',
    rest: cell.filter(
      x =>
        x.length > 3 &&
        !norm(`${degree} ${school} ${text.match(PLACES)?.[0] || ''}`).includes(norm(x)) &&
        !splitHead(x).every(y => town(y) || norm(`${degree} ${school}`).includes(norm(y)) || y.length < 3) &&
        !/^(regular|pass(ed)?|full[- ]?time|distance|private|percentage|marks|result|\d+)$/i.test(x)
    )
  };
}
// Newest first is how a CV is read; a list written oldest first is turned round
const newest = (list, least) => {
  const k = e => (e.end === 'present' ? '9999' : e.end || e.start || ''),
    up = list.every((e, n) => k(e) && (!n || k(list[n - 1]) < k(e)));
  return list.length >= least && up ? [...list].reverse() : list;
};
// A comma inside brackets does not end a skill: "AWS (EC2, S3)"
const splitList = s => {
  const out = [''];
  let deep = 0;
  for (const c of s) {
    if (c === '(') deep++;
    else if (c === ')') deep = Math.max(0, deep - 1);
    if (!deep && /[,;|\u2022\u00b7\t]/.test(c)) out.push('');
    else out[out.length - 1] += c;
  }
  return out.flatMap(x => x.split(/\s{3,}/));
};

// A bio-data sheet is a list of labels without headings
const BIO = [
  [
    'drop',
    /^((father|mother|husband|guardian|spouse)( ?s)?( name)?|[sdw] ?o|d ?o ?b|date of birth|age|gender|sex|marital status|nationality|religion|caste|category|height|weight|blood group|pin ?code|state|country|hobb(y|ies)|strengths?|interests?|(expected|present|current|last|salary)( salary| ctc| expected| expectations?)|date|place|signature)$/
  ],
  [
    'contact',
    /^((mobile|phone|contact|cell|whatsapp|e ?mail|mail|tel)( (no|number|id|address))?|name|full name|((present|permanent|current|correspondence|postal|residential|local) )?(address|residence|city))$/
  ],
  ['headline', /^((post|position|job)( applied)?( for)?|applied for|(current |present )?designation|occupation|profession)$/],
  ['education', /^((educational|academic|highest) )?(qualifications?|education)$/],
  ['experience', /^((total|work|working|job) )?experience$/],
  [
    'company',
    /^((last|previous|present|current|past) (company|employer|job|organi[sz]ation|employment)|(presently |currently )?working (with|at|in)|employer|company)$/
  ],
  ['licence', /^(driving )?licen[cs]e( (type|details))?$/],
  ['languages', /^languages?( known)?$/],
  ['skills', /^((computer|technical|key) )?(skills?|knowledge|proficiency)$/],
  ['notice', /^(notice period|joining( time)?)$/]
];
const LABEL = /^\s*(?:\d{1,2}[.)]\s*)?([\p{L}][\p{L} .'\u2019/()-]{1,30}?)(?:\s*[:|\u2013-]+\s*|\s{3,}|\t+)(.+)$/u;
const bioOf = l => {
  const m = LABEL.exec(l),
    k =
      m &&
      norm(m[1])
        .replace(/[.'\u2019/()-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
  const hit = k && BIO.find(([, rx]) => rx.test(k));
  return hit && { k: hit[0], v: clean(m[2]) };
};

// lines: string[]  ->  profile draft
export function parseCv(input, { wrapped = Array.isArray(input) } = {}) {
  let lines = (Array.isArray(input) ? input : String(input ?? '').split(/\r?\n/)).map(l =>
    plainLetters(l)
      .replace(/[\u00a0]/g, ' ')
      .replace(/\s+$/, '')
  );
  const all = lines.join('\n'),
    p = emptyProfile(),
    sec = { top: [] },
    bio = {};
  // Without headings, and with at least four known labels, it is a bio-data sheet
  const sheet = lines.map(l => bioOf(l));
  if (sheet.filter(Boolean).length > 3 && !lines.some((l, n) => !sheet[n] && /^(experience|education)$/.test(headKey(l) || ''))) {
    sheet.forEach(b => b && (bio[b.k] ||= []).push(b.v));
    lines = lines.filter((l, n) => !sheet[n] || sheet[n].k === 'contact');
  }
  let cur = 'top',
    aside = '';
  for (const l of lines) {
    const k = headKey(l);
    if (!k) {
      const m = /^\s*([A-Za-z &]{4,40}?)(?:\s*[:|\-\u2013]\s+|\s{3,}|\t+)(.{3,})$/.exec(l);
      const kk = m && headKey(m[1]);
      if (
        kk &&
        kk !== 'skip' &&
        kk !== 'aside' &&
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
      if (k === 'aside') aside = clean(l).replace(/[:\s-]+$/, '');
      continue;
    }
    if (cur === 'aside') {
      const t = clean(l.replace(BULLET, ''));
      if (t && /^registration/i.test(aside) && !p.extra.reg) p.extra.reg = t;
      else if (t) p.leftover.push(`${aside[0].toUpperCase()}${aside.slice(1).toLowerCase()}: ${t}`);
    } else (sec[cur] ||= []).push(l);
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
  const said = [];
  const work = (sec.experience || []).filter(l => {
    const e = told(l);
    if (!e) return true;
    if (!e.dated) p.leftover.push(clean(l.replace(BULLET, '')));
    delete e.dated;
    said.push(e);
    return false;
  });
  const ex = entries(work, 'experience');
  p.experience = [
    ...said,
    ...ex.out.map(e => {
      const { rest = [], ...own } = expEntry(e, wrapped);
      p.leftover.push(...rest);
      return own;
    })
  ];
  if (said.length && !ex.out.length) {
    // Duties listed after such sentences belong to the job held now, or to the first one named
    const own = said.find(e => e.end === 'present') || said[0];
    own.bullets = bulletsOf(
      ex.left.filter(l => !new RegExp(`^\\W*${DUTIES}\\W*$`, 'i').test(l)),
      wrapped
    );
  } else p.leftover.push(...ex.left.map(clean).filter(Boolean));
  for (const v of bio.company || []) {
    const r = range(v),
      [company, city] = cityOff(cut(v, r?.raw || '\u0000'));
    p.experience.push({ id: uid('e'), title: '', company, city, start: r?.start || '', end: r?.end || '', bullets: [] });
  }
  p.experience = newest(p.experience, 2);
  const ed = entries([...(sec.education || []), ...(bio.education || [])], 'education');
  const learnt = e => {
    const { rest, ...own } = eduEntry(e);
    p.leftover.push(...rest);
    return own;
  };
  p.education = ed.out.map(learnt).filter(e => e.degree || e.school);
  // A single qualification without a year, as on a bio-data sheet
  if (!p.education.length) {
    const own = ed.left.filter(l => DEGREE.test(l));
    p.education = own.map(l => learnt({ heads: [clean(cells(l.replace(BULLET, '')))], body: [], start: '', end: '' }));
    ed.left = ed.left.filter(l => !own.includes(l));
  }
  p.education = newest(p.education, 3);
  p.leftover.push(
    ...ed.left.map(clean).filter(x => x && !/^(s\.? ?no|year|degree|course|board|percentage|institution)/i.test(x))
  );
  const sk = [...(sec.skills || []), ...(bio.skills || [])]
    .flatMap(l => splitList(l.replace(BULLET, '').replace(/^\s*[A-Za-z &/]{3,32}:\s*/, '')))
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
      const r = range(t),
        link = (t.match(/(https?:\/\/|github\.com)\S+/) || [''])[0],
        y = !r && /(?:^|[\s|(,])((?:19|20)\d{2})\)?\s*$/.exec(t),
        date = r?.raw || y?.[1] || '';
      const [name, ...tools] = cut(t.replace(link || '\u0000', ''), date || '\u0000')
        .split(/\s*\|\s*/)
        .filter(Boolean);
      pr = { id: uid('p'), name: clean(name + (tools.length ? ` (${tools.join(', ')})` : '')), link, date, bullets: [] };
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
      // "… Architect \u2013 Associate": the level is part of the name
      const [name, by = ''] = clean(y ? t.replace(y[0], '').replace(/[(),|\-\s]+$/, '') : t).split(
        /\s+[\u2013\u2014|-]\s+(?!(?:associate|professional|foundation|specialty|practitioner|expert|advanced|intermediate|beginner|level|part|paper|module|stage)\b)|,\s+(?=[A-Z])| by | from /i
      );
      return { id: uid('c'), name: clean(name), by: clean(by), date: y ? y[1] : '' };
    });
  p.languages = uniq(
    [...(sec.languages || []), ...(bio.languages || [])]
      .flatMap(splitList)
      .map(x => clean(x.replace(BULLET, '')))
      .filter(x => x && x.length < 40)
      .map(x => {
        const m = /^([A-Za-z]+)\s*[(:\-\u2013]?\s*([^)]*)\)?$/.exec(x);
        return m ? { name: m[1], level: clean(m[2]) } : { name: x, level: '' };
      }),
    l => norm(l.name)
  );
  p.awards = bulletsOf(sec.awards || [], wrapped);
  if (bio.licence) p.extra.licence = bio.licence.join(', ');
  if (bio.notice) p.notice = bio.notice[0];
  if (bio.headline) p.headline ||= bio.headline[0];
  if (bio.experience) p.summary ||= bio.experience[0];
  for (const l of sec.extra || []) {
    const m = /^\s*([^:]{3,30}):\s*(.+)$/.exec(clean(l.replace(BULLET, '')));
    const k = m && Object.keys(EXTRA_LABEL).find(x => norm(EXTRA_LABEL[x]) === norm(m[1]));
    if (k && !p.extra[k]) p.extra[k] = clean(m[2]);
    else if (clean(l)) p.leftover.push(clean(l));
  }
  // Lines at the top that are not the name, the headline, an address or a number
  const used = [p.name, p.headline, p.summary].map(norm);
  p.leftover.push(
    ...top
      .map(clean)
      .filter(
        l =>
          !used.includes(norm(l)) &&
          !EMAIL.test(l) &&
          !PHONE.test(l) &&
          !l.match(URLRX) &&
          !bioOf(l) &&
          !(
            PLACES.test(l) &&
            l.split(' ').length < 14 &&
            !/\b(i|did|have|has|am|was|worked|working|years?|experience)\b/i.test(l)
          ) &&
          norm(nameFrom([l], '')) !== norm(p.name) &&
          !/^\W*(curriculum vitae|resume|cv|bio-?data)\W*$/i.test(l)
      )
  );
  return finish(p);
}
function finish(p) {
  // The headline is the person's own job title when the CV has none under the name
  p.headline ||= (p.experience.find(e => e.end === 'present') || p.experience[0])?.title || '';
  p.city ||= p.experience.find(e => e.end === 'present')?.city || '';
  const fam = (...x) => familyOf(x.join(' ').replace(/non[- ]?medical/gi, ''));
  p.family =
    [
      fam(p.headline, ...p.experience.slice(0, 2).map(e => e.title)),
      fam(...p.education.map(e => e.degree)),
      fam(p.summary, ...p.skills)
    ].find(f => f !== 'other') || '';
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
