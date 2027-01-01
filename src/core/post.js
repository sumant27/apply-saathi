// A job advert the way people write it: a WhatsApp forward, a LinkedIn or Instagram post, the text of a picture, a cutting.
// Finds the post, the employer, the place and the pay. What is not clear stays empty for the person to fill.
import { clean, norm, plainLetters, titleCase, uniq } from './util.js';
import { FAMILIES } from './skills.js';
import { CITY_RX } from './parse-cv.js';
import { workMode } from './ats.js';

export const ROLE = new RegExp(
  Object.values(FAMILIES)
    .map(f => f.rx.source)
    .filter(s => s !== '$^')
    .join('|') +
    '|\\b(intern|trainee|executive|officer|manager|lead|head|analyst|consultant|associate|specialist|engineer|designer|representative|operator|helper|supervisor|worker|staff|librarian|counsell?or|coach|accountant)s?\\b',
  'i'
);
// Words that name a person's job, so "Sales" alone is no post but "Sales Executive" is
const JOB =
  '(?:teacher|educator|faculty|lecturer|professor|tutor|principal|instructor|pgt|tgt|prt|ntt|co-?ordinator|counsell?or|librarian|warden|coach|trainer|developer|programmer|engineer|architect|analyst|scientist|designer|animator|editor|[a-z]*writer|tester|visuali[sz]er|illustrator|artist|estimator|surveyor|dispatcher|scheduler|teller|broker|realtor|lawyer|advocate|paralegal|reporter|translator|interpreter|proofreader|administrator|admin|[a-z]{2,}ician|[a-z]{2,}grapher|(?!(?:check|short|wait|play)?list|exist|assist|persist|consist|insist|resist|enlist|twist)[a-z]{3,}ist|operator|assistant|clerk|secretary|executive|(?:tele ?)?caller|in-?charge|accountant|cashier|auditor|book-?keeper|manager|leader|head|supervisor|officer|director|representative|associate|specialist|consultant|advis[eo]r|agent|recruiter|nurse|anm|gnm|doctor|[a-z]*therapist|caregiver|attendant|compounder|driver|helper|peon|guard|cook|chef|waiter|waitress|server|steward|barista|cleaner|sweeper|housekeep(?:er|ing)|gardener|electrician|plumber|welder|[a-z]*fitter|turner|carpenter|painter|mechanic|mason|labou?rer|worker|picker|packer|loader|foreman|inspector|draughtsman|draftsman|intern|trainee|apprentice|staff|sales ?(?:man|men|person|woman|girl|boy)|merchandiser|promoter|tailor|hair ?dresser|barber|baker|bartender|host(?:ess)?|nanny|maid|janitor|superintendent|roofer|framer|landscaper|store ?keeper|rider|porter|valet|collector|investigator|examiner|invigilator|registrar|midwife|paramedic|pilot|cabin crew|(?:crew|team) member|scrum master|product owner|[a-z]*marketer|planner|buyer|researcher|lead|(?:office|delivery|pantry) boy|data entry)s?';
const MANY = new RegExp(`(?<![\\p{L}])${JOB.slice(0, -2)}s$`, 'iu');
const isJob = new RegExp(`(?<![\\p{L}\\d])${JOB}(?![\\p{L}\\d])`, 'iu');
const NO_JOB =
  /^(?:the\s+)?(?:urgent|now|immediately|immediate(?: joiners?)?|alert|update|drive|candidates?|applicants?|people|persons?|you|someone|talents?|freshers?|staff|team|managers?|job|jobs|interns? and freshers?|experienced|below|following|various|multiple|all)s?$/i;

// WhatsApp marks (*bold*, _slanted_, ~crossed~) go; an underscore inside an address stays
export const unmark = t =>
  plainLetters(t)
    .replace(/\r/g, '')
    .split('\n')
    .map(l =>
      l
        .replace(/(^|[\s(\u2022"'])[*_~`]+(?=[^\s*_~`])/g, '$1')
        .replace(/([^\s*_~`])[*_~`]+(?=[\s).,:;!?\-\u2013"']|$)/g, '$1')
        .replace(/[ \t]+$/, '')
    )
    .join('\n');
const PIC = '(?:[\\p{Extended_Pictographic}\\u{1f1e6}-\\u{1f1ff}]|[\\ufe0f\\u200d\\u20e3]|[\\u{1f3fb}-\\u{1f3ff}])';
const PICS = new RegExp(`${PIC}+`, 'gu');
const PIC_LABEL = [
  [/[\u{1f4cd}\u{1f4cc}\u{1f5fa}\u{1f3d9}\u{1f30d}-\u{1f30f}]/u, 'Location'],
  [/[\u{1f4b0}\u{1f4b5}\u{1f4b8}\u{1f911}\u{1f4b2}\u{1f4b4}\u{1f4b6}\u{1f4b7}]/u, 'Salary'],
  [/[\u{1f3e2}\u{1f3eb}\u{1f3e5}\u{1f3ed}\u{1f3ec}\u{1f3e6}\u{1f3e8}]/u, 'Company']
];
// Little pictures are often the only label a line has
const unpicture = l => {
  const m = new RegExp(`^[\\s\\u2022>-]*(${PIC}+)\\s*(.*)$`, 'u').exec(l);
  const rest = m && clean(m[2].replace(PICS, ' '));
  const lab = rest && PIC_LABEL.find(([r]) => r.test(m[1]))?.[1];
  if (
    lab &&
    !/^[\p{L} /]{2,26}\s*[:\u2013-]/u.test(rest) &&
    !(lab === 'Company' && /\b(work|wfo|office|on-?site|hybrid|remote|full|part|days?|shift)\b/i.test(rest))
  )
    return `${lab}: ${rest.replace(/^(salary|ctc|pay|package|location)\s*/i, '')}`;
  return l.replace(PICS, ' ');
};
const LEAD =
  /^\s*(?:[\u2022\u25cf\u25aa\u25e6\u2023\u2219\u00b7\u25cb\u25a0\u25ba\u27a2\u27a4\u2192\u00bb\u00a9\u00a2*>+]+|[-\u2013]\s|\(?\d{1,2}[.)]|[eo]\s(?=[A-Z\d]))\s*/;

const KEYS = {
  title:
    '(?:job|position|role|post) ?(?:title|name)|job position|job role|job profile|name of (?:the )?post|open positions?|open roles?|current openings?|job openings?|positions?|roles?|designations?|posts?|vacanc(?:y|ies)|profile|openings?(?: for)?|hiring for|requirements? for|title|\u092a\u0926(?: \u0915\u093e \u0928\u093e\u092e)?|\u092a\u094b\u0938\u094d\u091f|\u0a05\u0a39\u0a41\u0a26\u0a3e|\u0a2a\u0a4b\u0a38\u0a1f',
  company:
    'company(?: name)?|organi[sz]ation|employer|school(?: name)?|institute|hospital|firm|client|\u0915\u0902\u092a\u0928\u0940|\u0938\u0902\u0938\u094d\u0925\u093e|\u0938\u094d\u0915\u0942\u0932|\u0a15\u0a70\u0a2a\u0a28\u0a40|\u0a38\u0a15\u0a42\u0a32',
  city: '(?:job |work |office )?location|place(?: of (?:work|posting))?|city|based (?:in|at)|venue|job place|\u0938\u094d\u0925\u093e\u0928|\u0936\u0939\u0930|\u091c\u0917\u0939|\u0a25\u0a3e\u0a02|\u0a38\u0a25\u0a3e\u0a28|\u0a38\u0a3c\u0a39\u0a3f\u0a30',
  salary:
    '(?:offered |expected )?(?:salary|sal|ctc)(?: range| offered| package)?|package|pay(?: rate| range)?|wages?|stipend|remuneration|compensation|\u0935\u0947\u0924\u0928|\u0938\u0948\u0932\u0930\u0940|\u0a24\u0a28\u0a16\u0a3e\u0a39'
};
const ANY = `${Object.values(KEYS).join('|')}|experience|exp|qualifications?|education|eligibility|skills?|shift|timings?|joining|notice period|gender|age|contact|e-?mail|phone|mobile|interview|last date|job type|employment type|apply|send|number of|no\\.? of`;
const label = (t, k, loose) => {
  const m =
    new RegExp(`(?:^|\\n|\\s{2,}|[|.])\\s*(?:${KEYS[k]})\\s*[:\\-\\u2013\\u2014=]+\\s*([^\\n|]{2,120})`, 'iu').exec(t) ||
    new RegExp(
      `(?:^|\\n)\\s*(?:${KEYS[k]})\\s*[:\\-\\u2013]\\s*\\n+\\s*(?!(?:${ANY})\\s*[:\\-\\u2013])([^\\n|]{2,90})`,
      'iu'
    ).exec(t) ||
    // Copied from a job site: the label on one line, its value on the next
    (loose && new RegExp(`(?:^|\\n)(?:${KEYS[k]})\\n+(?!(?:${ANY})(?:\\n|$|\\s*[:\\-\\u2013]))([^\\n|]{2,90})`, 'iu').exec(t));
  // Line breaks get lost when copying, so the next label ends the value too
  return m
    ? clean(m[1].split(new RegExp(`[\\s,;]+(?:${ANY})\\s*[:\\u2013]`, 'iu'))[0]).replace(
        /[,;]$|(?<!\\b(?:ltd|inc|co|pvt|no))\\.$/i,
        ''
      )
    : '';
};

// "GREEN VALLEY SCHOOL" -> "Green Valley School", while DAV, HR and PGT stay as they are
const LOWER = new Set('OF AND THE FOR IN AT TO BY CUM'.split(' ')),
  WORDS = new Set(
    'ST SRI LTD PVT INC CO NEW OLD SON ALL ART CAR LAW BIG ONE TWO SUN SKY MAX TOP BUS VAN AIR TEA OIL GAS'.split(' ')
  );
export const soften = s =>
  /[A-Z]{4}/.test(s) && !/[a-z]{2}/.test(s)
    ? s.replace(/[A-Z][A-Z'\u2019]*/g, (w, at) => {
        const bare = w.replace(/['\u2019].*$/, '');
        if (LOWER.has(bare)) return at ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase();
        return (bare.length < 4 && !WORDS.has(bare)) || !/[AEIOUY]/.test(bare) ? w : w[0] + w.slice(1).toLowerCase();
      })
    : s;
const AMOUNT = '(?:posts?|openings?|positions?|vacanc(?:y|ies)|seats?|nos?\\.?)';
const roleName = x => {
  let s = clean(x)
    .replace(LEAD, '')
    .replace(
      new RegExp(
        `\\s*[([](?:\\s*\\d{1,3}\\s*|[^)\\]]*\\b(?:male|female|years?|yrs?|exp\\w*|freshers?|only|preferred|immediate|urgent|full[- ]?time|part[- ]?time|permanent|temporary|on-?site|hybrid|remote|wfh|wfo|${AMOUNT})\\b[^)\\]]*)[)\\]]`,
        'gi'
      ),
      ' '
    )
    .replace(new RegExp(`\\s*[-\\u2013\\u2014:,x\\u00d7]\\s*\\d{1,3}\\s*${AMOUNT}?\\s*$`, 'i'), '')
    .replace(new RegExp(`^\\d{1,3}\\s*(?:x|\\u00d7|${AMOUNT}(?:\\s+of)?)?\\s+(?=\\p{L})`, 'iu'), '')
    .replace(/^(?:an?|the|one|two|three|four|five|six)\s+(?=\p{L})/iu, '');
  const at = /\s*[,|\u2013-]\s*([^,|\u2013-]+)$/.exec(s);
  if (at && at.index > 2 && CITY_RX.test(at[1]) && !isJob.test(at[1])) s = s.slice(0, at.index);
  s = soften(clean(s).replace(/^[\s:;,.!\u2013-]+|[\s:;,!\u2013-]+$|\.$/g, ''));
  if (MANY.test(s)) s = s.slice(0, -1);
  return /^[a-z]/.test(s) ? s.replace(/(^|[\s(/-])(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase()) : s;
};
// "PGT Maths, TGT Science and PRT English" is three posts, "Manager, Sales and Marketing" is one
const split = x => {
  const parts = clean(x)
    .split(/\s*[,;]\s*(?:and\s+|&\s*)?|\s+and\s+|\s+&\s+|\s+\|\s+/i)
    .flatMap((y, n, all) => (y.split(/\s*\/\s*/).length + all.length > 3 ? y.split(/\s*\/\s*/) : [y]))
    .map(roleName)
    .filter(Boolean);
  return parts.length > 1 && parts.every(y => isJob.test(y) && y.split(' ').length < 7) ? uniq(parts, norm) : null;
};
const DO = '(?:hiring|looking for|looking to hire|seeking|recruiting|in search of|searching for)';
const ASK = new RegExp(
  `(?<![\\p{L}])(?:(?:we|i)(?:['\\u2019]?\\s?(?:a?re|am|m))?\\s+(?:are\\s+|am\\s+)?(?:currently\\s+|now\\s+|urgently\\s+|also\\s+|actively\\s+)?${DO}(?:\\s+for)?|(?:is|are|now|currently|urgently)\\s+(?:currently\\s+|now\\s+|urgently\\s+)?${DO}(?:\\s+for)?|${DO}(?:\\s+for)?|in\\s+need\\s+of|urgent(?:ly)?\\s+(?:requirement|required|requires?|hiring|needed|need)(?:\\s+(?:of|for))?|requirements?\\s+(?:of|for)|required|requires?|wanted|needs?|needed|vacanc(?:y|ies)\\s+(?:for|of)|applications?\\s+(?:are\\s+invited\\s+)?(?:for|from)|(?:openings?|opportunit(?:y|ies)|positions?|post|role)\\s+(?:for|of|as)|recruiting|join\\s+us\\s+as|walk[- ]?in\\s+for)(?![\\p{L}])\\s*[:!\\-\\u2013]*\\s*(?:(?:an?|the|our|(?:roles?|positions?|posts?|profiles?|job)\\s+of|experienced|dynamic|talented|passionate|smart|qualified|energetic|new|motivated|enthusiastic|some|skilled|creative|reliable|organi[sz]ed|detail-oriented|hard-?working|friendly|self-motivated|professional|dedicated|bright|young|one|two|three|four|five|six|full[- ]time|part[- ]time|\\d{1,3})[\\s,]+)*([\\p{L}][^\\n!?:|]{1,140})`,
  'giu'
);
const STOP_AT =
  /\s+(?:at|in|for|with|to|who|whose|having|from|near|across|within|under|through|via|based|on|required|needed|is|are|as|join(?:ing)?|immediately|urgently?|salary|experience|exp|min(?:imum)?|must|should|can|will)\b|[.!]\s|[.!]$|\s[-\u2013\u2014]\s|@|\s\u00b7\s|\s{3,}/i;
// The dot of "Sr. Accountant" does not end a sentence
const keepDots = s => s.replace(/\b(Sr|Jr|Asst|Asstt|Exec|Engg?|Govt|St|Dr|Mr|Mrs|Ms|No|Er)\.(?=\s*[\p{L}\d])/giu, '$1\u2024');
// "Truck Driver needed", "ek Sales Girl chahiye": the post stands in front of the verb
const BEFORE =
  /((?:[\p{L}\d&/+.'\u2019\u2024()-]+[ \t]+){1,8})(?:(?:is|are|urgently|immediately|also)\s+)?(?:needed|required|wanted|chahiye|chahie|chaiye|chahida|chahidi|ki (?:zaroorat|zarurat|jarurat))(?![\p{L}])/giu;
function before(t) {
  for (const m of t.matchAll(BEFORE)) {
    const w = clean(m[1]).split(' '),
      hit = [...w.join(' ').matchAll(new RegExp(isJob.source, 'giu'))].at(-1),
      last = hit
        ? w
            .join(' ')
            .slice(0, hit.index + hit[0].length)
            .split(' ').length - 1
        : -1;
    if (last < 0 || w.length - last > 3) continue;
    let from = last;
    while (from > 0 && last - from < 4 && /^[\p{Lu}(&]/u.test(w[from - 1]) && !/[.!]$/.test(w[from - 1])) from--;
    if (
      from === last &&
      /^\p{Ll}/u.test(w[last]) &&
      last > 0 &&
      !/^(ek|a|an|the|one|two|some|\d+|liye|ke|ko|for)$/i.test(w[last - 1])
    )
      from--;
    const x = roleName(w.slice(from).join(' ')).replace(/\u2024/g, '.');
    if (x && !NO_JOB.test(x)) return { t: x };
  }
  return null;
}
// "Vacancies in Dubai. Electrician, Plumber, Mason."
const bare = t => {
  const many = keepDots(t)
    .split(/[.!?\n]+/)
    .map(x => split(x.replace(/\u2024/g, '.')))
    .find(Boolean);
  return many && { t: many[0], many };
};
function asked(t) {
  const out = [];
  for (const m of keepDots(t).matchAll(ASK)) {
    const all = clean(m[1].split(STOP_AT)[0]).replace(/\u2024/g, '.');
    const many = split(all);
    if (many) out.push({ t: many[0], many });
    const one = roleName(all.split(/,|\s*\(/)[0]);
    const name = one && /\((?!.*\b(?:years?|yrs?|exp|male|female)\b)[^)]+\)$/i.test(all) && all.length < 60 ? roleName(all) : one;
    if (name && !NO_JOB.test(name) && name.split(' ').length < 8) out.push({ t: name });
  }
  return (
    out.find(x => isJob.test(x.t)) ||
    before(keepDots(t)) ||
    bare(t) ||
    out.find(x => ROLE.test(x.t) && x.t.split(' ').length < 6) ||
    null
  );
}
// Lines that are only the name of a post, one under the other
const NOT_ONE =
  /\b(with|to|for|the|our|by|as|from|will|must|should|you|your|we|a|an|is|are|experience|salary|skills?|please|send|share|apply|call|contact|interview|hiring|requires?|required|wanted|needed|vacanc(?:y|ies)|openings?)\b|[@:?]|https?:|\.\s|\.$/i;
function listed(lines) {
  const hit = lines.map(l => {
    const some = split(l);
    if (some) return some;
    const x = roleName(l);
    if (!x || x.length > 60 || x.split(' ').length > 7 || NOT_ONE.test(x) || NO_JOB.test(x) || !/^[\p{Lu}\d]/u.test(x)) return '';
    return new RegExp(
      `(?<![\\p{L}])${JOB}\\)?$|^(?:\\p{L}+\\s+)?(?:pgt|tgt|prt|ntt|teacher|lecturer|professor|faculty)s?\\s+[\\p{L}&/ .-]{2,30}$|(?<![\\p{L}])${JOB}\\s*[(/\\u2013-]`,
      'iu'
    ).test(x)
      ? x
      : '';
  });
  // The longest run of such lines, allowing one line of detail in between
  let best = [],
    run = [],
    gap = 0;
  hit.forEach((x, i) => {
    if (x) {
      run.push(...[].concat(x));
      gap = 0;
    } else if (lines[i].trim() && ++gap > 1) run = [];
    if (run.length > best.length) best = [...run];
  });
  return best.length > 1 ? uniq(best, norm).slice(0, 15) : [];
}
const GENERAL =
  /^(teacher|teaching staff|staff|nurse|engineer|executive|driver|faculty|manager|doctor|worker|operator|technician|designer|developer|professional)$/i;
const NOT_TITLE =
  /^(we are|we're|urgent|hiring|job|jobs|vacanc|career|walk|opening|apply|send|contact|salary|location|about|dear|hello|hi|note|dm|comment|follow|share|like|#|http|requirement|required|position|experience|qualification)/i;
const SIGNED =
  /^(warm |best |kind |thanks (?:and|&) )?(regards|thanks|thank you|sincerely|yours (?:truly|sincerely|faithfully)|cheers)\b[\s,!.-]*$/i;
const AGO = /^\s*\d{1,2}\s?(?:s|m|h|d|w|mo|yr|hrs?|days?|weeks?|months?)\b\s*(?:[\u2022\u00b7]|ago|$)/i;

const CO =
  /\b(pvt|ltd|limited|inc\.?|llp|corp|school|academy|college|hospital|clinic|institute|university|technologies|solutions|infotech|softech|consultants?|studios?|traders|industries|enterprises|motors|foods|logistics|hotels?|resorts?|restaurant|cafe|bakery|salon|foundation|group|labs|media|systems|infra|builders|constructions?|pharma(?:ceuticals)?|healthcare|steels?|textiles|mills|exports|overseas|realty|estates|jewellers|electronics|automobiles|packaging|plastics|interiors|garments|diagnostics|bank)\b/i;
const ADDRESS =
  /\b(mall|road|sector|phase|tower|building|plaza|market|complex|floor|street|chowk|nagar|colony|airport|industrial area|near|opp|plot|sco|block)\b/i;
const INLINE =
  /(?<![\p{L}])[\p{Lu}][\p{L}.'\u2019&-]*(?:[ \t]+[\p{Lu}&][\p{L}.'\u2019&-]*){0,5}[ \t]+(?:School|Academy|College|Hospital|Institute|University|Clinic|Hotel|Resort|Technologies|Solutions|Industries|Enterprises|Pvt\.? Ltd\.?|Private Limited|Limited|Inc\.?)(?![\p{L}])/u;
// "St. Mary's Hospital, Kitchener, ON": the town is kept apart from the name
const noTown = s => {
  const p = s.split(/\s*,\s*/),
    n = p.findIndex((x, i) => i && (CITY_RX.test(x) || /^(?:ON|BC|AB|MB|QC|NS|SK|NB|PE|NL)$/.test(x)));
  return n > 0 && p[n].length < 30 ? p.slice(0, n).join(', ') : s;
};
const tidyCo = s =>
  soften(
    noTown(clean(s))
      .split(/\s+[\u00b7\u2022|]\s+|\s{3,}|,\s*(?=(?:sector|phase|near|opp|plot|sco|block|industrial|street|road|shop|\d)\b)/i)[0]
      .replace(/^(?:m\/s\.?|messrs\.?)\s+/i, '')
      .replace(/[\s,;:!\u2013-]+$/, '')
      .replace(/(?<!\b(?:ltd|inc|co|pvt|corp))\.$/i, '')
  );
function company(t, lines, loose) {
  const l = label(t, 'company', loose);
  if (l && l.length < 70) return l;
  let m =
    /\bgreetings?\s+(?:of the day\s+)?from\s+([\p{Lu}][\p{L}\d&.,'\u2019() -]{1,60}?)(?:\s*[!.\n]|,\s|$)/iu.exec(t) ||
    /(?:^|\n|[.!]\s)\s*([\p{Lu}][\p{L}\d&.,'\u2019() -]{2,60}?)\s+(?:is|are)\s+(?:now |currently |urgently |actively )?(?:hiring|looking|seeking|recruiting|inviting|in need)/u.exec(
      t
    );
  const by = m && (/\bat\s+(\p{Lu}.*)$/u.exec(m[1])?.[1] || m[1]);
  if (by && !/^(we|they|our|who|team|i|hr|company|hi|hello|dear)\b/i.test(by)) return by;
  // LinkedIn puts "Company · Full-time" under the post
  m = lines.find(x =>
    /^[\p{Lu}\d][^\u00b7]{1,60}\s\u00b7\s(?:full|part|contract|temporary|intern|[\p{Lu}][^\u00b7]*\((?:on-site|hybrid|remote)\))/iu.test(
      x
    )
  );
  if (m) return m.split(/\s\u00b7\s/)[0];
  // "Infosys BPM Hiring | Process Executive"
  m = lines
    .map(x => /^([\p{Lu}][\p{L}\d&.'\u2019 -]{1,40}?)\s+(?:is\s+)?(?:hiring|recruitment|careers)\b(?!@)/iu.exec(x)?.[1])
    .find(
      x =>
        x &&
        !/^(urgent|now|immediate|mass|bulk|walk|we|job|jobs|freshers?|off|pool|campus|direct|currently|staff|latest|new|big|mega|hr|it|i|who|open|active|still|also|just)\b/i.test(
          x
        ) &&
        !isJob.test(x) &&
        !NOT_ONE.test(x)
    );
  if (m) return m;
  m =
    /\b(?:at|join(?:ing)?|(?:work(?:ing)?|careers?|jobs?|opportunit(?:y|ies)|openings?|positions?)\s+with)\s+([\p{Lu}][\p{L}\d&.'\u2019-]*(?:\s+(?:[\p{Lu}&][\p{L}\d&.'\u2019-]*|of|and|for)){0,6})/u.exec(
      t
    );
  if (
    m &&
    !CITY_RX.test(m[1].split(' ').slice(0, 2).join(' ')) &&
    !/^(Our|The|A|An|Us|Your|We|Email|Mail|CV|Resume)$|\b(mall|road|sector|phase|tower|building|plaza|market|complex|floor|street|chowk|nagar|colony|airport|area|park)$/i.test(
      m[1]
    )
  )
    return m[1].replace(/\s+(?:of|and|for)$/, '');
  // "Hilltop Resorts, Shimla"
  m = lines.find(x => {
    const y = /^([\p{Lu}][\p{L}\d&.'\u2019() -]{2,50}),\s*([^,]{3,30})$/u.exec(x.replace(LEAD, ''));
    return y && CITY_RX.test(y[2]) && !CITY_RX.test(y[1]) && !isJob.test(y[1]) && !ADDRESS.test(y[1]) && !NOT_ONE.test(y[1]);
  });
  if (m) return m.replace(LEAD, '');
  m = lines.find(x => x.length < 70 && CO.test(x) && !/[@:]|\b(our|your|we|years?|experience|requires?d?|wanted)\b/i.test(x));
  if (m) return m.replace(LEAD, '');
  m = INLINE.exec(t);
  if (
    m &&
    !/^(?:(?:primary|high|public|senior|secondary|play|convent|government|govt\.?|private|international|cbse|icse|our|the|a|any|all|for|in)\s+)+\S+$/i.test(
      m[0]
    )
  )
    return m[0];
  // A picture often says only "We are hiring" with the name above or below it
  const n = lines.findIndex(x =>
    /^(?:we(?:['\u2019]| a)?\s?re\s+)?(?:now\s+|urgently\s+)?hiring\W*$|^join (?:our|the) team\W*$/i.test(x)
  );
  const name = x =>
    x &&
    x.length < 42 &&
    x.split(' ').length < 6 &&
    /^[\p{Lu}\d]/u.test(x) &&
    !/[:@!?]|\d{4}/.test(x) &&
    !isJob.test(x) &&
    !CITY_RX.test(x) &&
    !NOT_TITLE.test(x) &&
    !NOT_ONE.test(x);
  return n >= 0 ? [lines[n - 1], lines[n + 1]].find(name) || '' : '';
}

// Places written in Hindi or Punjabi
const PLACE =
  '\u092e\u094b\u0939\u093e\u0932\u0940 \u0a2e\u0a4b\u0a39\u0a3e\u0a32\u0a40 Mohali|\u091a\u0902\u0921\u0940\u0917\u0922\u093c \u091a\u0923\u094d\u0921\u0940\u0917\u0922\u093c \u0a1a\u0a70\u0a21\u0a40\u0a17\u0a5c\u0a4d\u0a39 \u0a1a\u0a70\u0a21\u0a40\u0a17\u0a5c Chandigarh|\u091c\u0940\u0930\u0915\u092a\u0941\u0930 \u0a1c\u0a3c\u0a40\u0a30\u0a15\u0a2a\u0a41\u0a30 \u0a1c\u0a40\u0a30\u0a15\u0a2a\u0a41\u0a30 Zirakpur|\u092a\u0902\u091a\u0915\u0942\u0932\u093e \u0a2a\u0a70\u0a1a\u0a15\u0a42\u0a32\u0a3e Panchkula|\u0916\u0930\u0921\u093c \u0a16\u0a30\u0a5c Kharar|\u0921\u0947\u0930\u093e\u092c\u0938\u094d\u0938\u0940 \u0a21\u0a47\u0a30\u0a3e\u0a2c\u0a71\u0a38\u0a40 Derabassi|\u0905\u0902\u092c\u093e\u0932\u093e \u0905\u092e\u094d\u092c\u093e\u0932\u093e \u0a05\u0a70\u0a2c\u0a3e\u0a32\u0a3e Ambala|\u0932\u0941\u0927\u093f\u092f\u093e\u0928\u093e \u0a32\u0a41\u0a27\u0a3f\u0a06\u0a23\u0a3e Ludhiana|\u0905\u092e\u0943\u0924\u0938\u0930 \u0a05\u0a70\u0a2e\u0a4d\u0a30\u0a3f\u0a24\u0a38\u0a30 Amritsar|\u091c\u093e\u0932\u0902\u0927\u0930 \u0a1c\u0a32\u0a70\u0a27\u0a30 Jalandhar|\u092a\u091f\u093f\u092f\u093e\u0932\u093e \u0a2a\u0a1f\u0a3f\u0a06\u0a32\u0a3e Patiala|\u0915\u0930\u0928\u093e\u0932 Karnal|\u092f\u092e\u0941\u0928\u093e\u0928\u0917\u0930 Yamunanagar|\u091c\u0917\u093e\u0927\u0930\u0940 Jagadhri|\u0915\u0941\u0930\u0941\u0915\u094d\u0937\u0947\u0924\u094d\u0930 Kurukshetra|\u0926\u093f\u0932\u094d\u0932\u0940 \u0a26\u0a3f\u0a71\u0a32\u0a40 Delhi|\u0917\u0941\u0930\u0941\u0917\u094d\u0930\u093e\u092e Gurugram|\u0928\u094b\u090f\u0921\u093e Noida'
    .split('|')
    .map(x => x.split(' '));
const flat = s => s.normalize('NFC').replace(/[\u200c\u200d]/g, '');
export const cityName = s => {
  const t = String(s ?? ''),
    m = CITY_RX.exec(t);
  if (m) return titleCase(m[0]);
  if (!/[\u0900-\u0a7f]/.test(t)) return '';
  return PLACE.find(x => x.slice(0, -1).some(y => flat(t).includes(flat(y))))?.at(-1) || '';
};
function city(t, co, loose) {
  const l = label(t, 'city', loose);
  if (l) return /[\u0900-\u0a7f]/.test(l) ? cityName(l) || l : l.length > 60 ? cityName(l) || l : l;
  // "Delhi Public School, Karnal" is in Karnal
  return cityName(co ? t.split(co).join(' ') : t) || cityName(t);
}

const MONEY = '(?:\\u20b9|(?<![a-z])(?:rs\\.?|inr|cad)|c\\$|\\$)',
  NUM = '\\d[\\d,.]*\\s*(?:k|lakhs?|lacs?|lpa|l)?(?![a-z])',
  PER = '(?:\\s*(?:\\/|per|an?|p\\.?)\\s*(?:hour|hr|month|year|annum|m|a)\\b\\.?)?';
const SAL = new RegExp(
  `(?:up ?to\\s+)?${MONEY}\\s*${NUM}(?:\\s*(?:-|to|\\u2013)\\s*${MONEY}?\\s*${NUM})?${PER}|(?:up ?to\\s+)?\\d[\\d.]*(?:\\s*(?:-|to|\\u2013)\\s*\\d[\\d.]*)?\\s*(?:lpa|lakhs?|lacs?)\\b(?: per annum)?|up ?to\\s+\\d[\\d,.]*\\s*k\\b${PER}|\\d{2,3}(?:\\.\\d\\d)?\\s*(?:\\/|per|an)\\s*(?:hr|hour)\\b|\\d[\\d,]{3,6}\\s*(?:(?:-|to|\\u2013)\\s*\\d[\\d,]{3,6}\\s*)?(?:pm\\b|p\\.m\\b|per month|\\/\\s?month|monthly|a month|per annum|p\\.?a\\b)|\\d{1,3}\\s*k?\\s*(?:-|to|\\u2013)\\s*\\d{1,3}\\s*k\\b${PER}`,
  'i'
);
// After the word "Salary" a number needs no sign
const BARE = new RegExp(
  `^(?:up ?to\\s+|from\\s+)?${NUM}(?:\\s*(?:-|to|\\u2013)\\s*${NUM})?(?:\\s*(?:\\/|per|a|p\\.?)\\s*(?:hour|hr|month|year|annum|m|a)\\b\\.?)?`,
  'i'
);
export function salaryOf(text) {
  const t = String(text ?? ''),
    l = label(t, 'salary');
  const m = SAL.exec(l && /\d/.test(l) ? l : t);
  if (m) return clean(m[0]).replace(/[,.]$/, '');
  const n = l && BARE.exec(l);
  return n && /\d{4}|\d,\d{3}|k\b/i.test(n[0]) ? clean(n[0]).replace(/[,.]$/, '') : '';
}

// `page`: the text of a whole web page, where a word alone on a line is often only a menu
export function readPost(text, { page } = {}) {
  const shown = unmark(text),
    loose = !page;
  const raw = shown
    .split('\n')
    .flatMap(l => (l.split(/\s\|\s/).length > 2 ? l.split(/\s\|\s/) : [l]))
    .map(l => unpicture(l).replace(/#(?=\p{L})/gu, ''));
  const t = raw.map(l => l.replace(LEAD, '')).join('\n');
  let lines = raw.map(clean).filter(Boolean);
  const co = tidyCo(company(t, lines, loose)),
    at = city(t, co, loose);
  // Copied from LinkedIn, the top holds the writer's own job, and a signature ends the post
  const from = lines.slice(0, 12).findIndex(l => AGO.test(l));
  if (from >= 0) lines = lines.slice(from + 1);
  const end = lines.findIndex(l => SIGNED.test(l));
  if (end > 0) lines = lines.slice(0, end);
  const body = lines.map(l => l.replace(LEAD, '')).join('\n');
  const l = label(body, 'title', loose),
    many = l && split(l.split(STOP_AT)[0]);
  let title = '',
    roles = many || [];
  if (l && l.length < 90) title = roles[0] || roleName(l.split(/\s{3,}|\s+(?:at|for)\s+(?=\p{Lu})/u)[0]);
  if (!title || NO_JOB.test(title)) {
    title = '';
    const a = asked(body);
    if (a) {
      title = a.t;
      roles = a.many || [];
    }
  }
  if (!roles.length) {
    const list = listed(lines);
    if (!title || (GENERAL.test(title) && list.length) || list.some(x => norm(x) === norm(title))) roles = list;
    if (roles.length && !roles.some(x => norm(x) === norm(title))) title = roles[0];
  }
  if (!title) {
    const line = lines.find(
      x => x.length < 75 && ROLE.test(x) && !NOT_TITLE.test(x) && !/@|http|[.!?]$/.test(x) && norm(x) !== norm(co)
    );
    title = line ? roleName(line.split(/\s+\|\s+|\s+[\u2013\u2014-]\s+/)[0]) : '';
  }
  return {
    text: shown.trim(),
    title: title.slice(0, 140),
    company: co,
    city: clean(at.replace(/\s*\((?:on-?site|hybrid|remote|wfo|wfh|work from (?:home|office)|in[- ]office)[^)]*\)/i, '')),
    mode: workMode(at),
    salary: salaryOf(t),
    ...(roles.length > 1 ? { roles: roles.slice(0, 15) } : {})
  };
}
