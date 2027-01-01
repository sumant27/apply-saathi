// Shapes a CV and a letter for one job using only facts from the profile, and checks any AI text against those facts.
import { clean, norm, uniq, esc } from './util.js';
import { findSkills, canonSkill } from './skills.js';
import { factText, provenSkills, currentJob, monthsWorked, EXTRA_LABEL } from './profile.js';
import { matchJob, jobSkills } from './match.js';

const words = s =>
  norm(s)
    .replace(/[^a-z0-9+#%]+/g, ' ')
    .split(' ')
    .filter(w => w.length > 2);
const COMMON = new Set(
  'the and for with from that this have has had was were are you your our will can not who all any but into out per each every over more than their they them his her its been being also work working team using used use job role experience candidate candidates required responsibilities skills good strong ability years year company including include must should'.split(
    ' '
  )
);
function relevance(b, js, jw) {
  const sk = findSkills(b).filter(s => js.has(s.name)).length;
  const w = uniq(words(b)).filter(x => !COMMON.has(x) && jw.has(x)).length;
  return sk * 3 + Math.min(w, 6) * 0.6 + (/\d/.test(b) ? 1.2 : 0);
}

// Order changes only. No sentence, number or skill is added.
export function tailorCv(p, j) {
  const js = new Set(jobSkills(j).all.map(s => s.name)),
    jw = new Set(words(`${j.title} ${j.text}`));
  const at = new Map(p.skills.map((s, i) => [s, i]));
  const hit = s => js.has(canonSkill(s)) || (s.length > 2 && norm(`${j.title} ${j.text}`).includes(norm(s)));
  const skills = [...p.skills].sort((a, b) => hit(b) - hit(a) || at.get(a) - at.get(b));
  const bullets = {};
  p.experience.forEach(e => {
    const ix = new Map(e.bullets.map((b, i) => [b, i]));
    bullets[e.id] = [...e.bullets].sort((a, b) => relevance(b, js, jw) - relevance(a, js, jw) || ix.get(a) - ix.get(b));
  });
  const held = [p.headline, ...p.targetRoles, ...p.experience.map(e => e.title)].filter(Boolean);
  const exact = held.find(t => norm(t) === norm(j.title));
  return { skills, bullets, headline: exact || '' };
}
export function bestPoints(p, j, n = 3) {
  const js = new Set(jobSkills(j).all.map(s => s.name)),
    jw = new Set(words(`${j.title} ${j.text}`));
  const now = currentJob(p);
  const near = b => relevance(b, js, jw) - (/\d/.test(b) ? 1.2 : 0) >= 0.6;
  const all = [
    ...p.experience.flatMap((e, i) =>
      e.bullets.map(b => ({ t: clean(b), s: relevance(b, js, jw) + (e === now ? 1.5 : 0) - i * 0.5, from: e, near: near(b) }))
    ),
    ...p.projects.flatMap(e => e.bullets.map(b => ({ t: clean(b), s: relevance(b, js, jw) - 0.5, from: e, near: near(b) })))
  ].filter(x => x.t && x.t.split(' ').length >= 4 && x.t.length < 210);
  return uniq(
    all.sort((a, b) => b.s - a.s),
    x => norm(x.t)
  ).slice(0, n);
}

// The letter pattern. The person approves it once; after that only the [slots] change.
export const DEFAULT_PATTERN = {
  greeting: 'Dear [hiring_team],',
  opening: 'I am applying for the [role] position at [company][seen_in]. [intro]',
  pointsLead: 'From my work that relates to this role:',
  fit: 'Your opening asks for [matching_skills], which I use in my work.',
  closing: 'My CV is attached. I would welcome a chance to speak with you[notice].',
  signoff: 'Regards,',
  approvedAt: '',
  approvedHash: ''
};
export const patternText = pt => ['greeting', 'opening', 'pointsLead', 'fit', 'closing', 'signoff'].map(k => pt[k]).join('\n');
export const SLOTS = ['hiring_team', 'role', 'company', 'seen_in', 'intro', 'matching_skills', 'notice', 'city'];
const SEEN = {
  link: 'your website',
  watch: 'your careers page',
  greenhouse: 'your careers page',
  lever: 'your careers page',
  ashby: 'your careers page',
  smartrecruiters: 'your careers page',
  recruitee: 'your careers page',
  linkedin: 'LinkedIn',
  naukri: 'Naukri',
  instagram: 'Instagram',
  facebook: 'Facebook',
  whatsapp: 'WhatsApp',
  newspaper: 'the newspaper',
  jobbank: 'Job Bank',
  adzuna: 'Adzuna'
};
const list = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export function introLine(p) {
  const e = currentJob(p),
    m = monthsWorked(p),
    y = Math.floor(m / 12);
  if (e)
    return `I currently work as ${/^[aeiou]/i.test(e.title) ? 'an' : 'a'} ${e.title} at ${e.company}${y >= 2 ? `, with ${y} years of experience in total` : ''}.`;
  if (p.experience.length && m >= 6) {
    const l = p.experience[0];
    return `I last worked as ${/^[aeiou]/i.test(l.title) ? 'an' : 'a'} ${l.title} at ${l.company}${y >= 2 ? `, and have ${y} years of experience` : ''}.`;
  }
  const d = p.education[0];
  return d
    ? `I completed ${d.degree}${d.school ? ` at ${d.school}` : ''}${/^\d{4}/.test(d.end) ? ` in ${d.end.slice(0, 4)}` : ''}.`
    : '';
}
export function makeLetter(p, j, pattern = DEFAULT_PATTERN, { general = false, via = '' } = {}) {
  const pt = { ...DEFAULT_PATTERN, ...pattern },
    m = matchJob(p, j),
    pts = bestPoints(p, j, 3).filter(x => x.s > 0);
  const skills = m.got.slice(0, 4);
  const role = clean(j.title) || p.targetRoles[0] || p.headline;
  const v = {
    hiring_team: 'Hiring Team',
    role,
    company: clean(j.company) || 'your organisation',
    seen_in:
      via && SEEN[via] && SEEN[via] !== 'your website'
        ? `, which I saw on ${SEEN[via]}`.replace('on the newspaper', 'in the newspaper')
        : '',
    intro: introLine(p),
    matching_skills: list(skills),
    notice: p.notice ? `. My notice period is ${clean(p.notice)}` : '',
    city: p.city
  };
  const fill = s =>
    clean(String(s).replace(/\[(\w+)\]/g, (x, k) => (k in v ? v[k] : x)))
      .replace(/\s+([.,])/g, '$1')
      .replace(/\.\./g, '.');
  const paras = [
    fill(pt.greeting),
    fill(general ? pt.opening.replace(/the \[role\] position at \[company\]/, '[role] openings at [company]') : pt.opening)
  ];
  if (pts.length)
    paras.push({
      lead: pts.some(x => x.near) ? fill(pt.pointsLead) : 'From my work so far:',
      items: pts.map(x => cap(x.t.replace(/[.;]+$/, '')))
    });
  if (skills.length >= 2) paras.push(fill(pt.fit));
  paras.push(fill(pt.closing));
  const sign = [fill(pt.signoff), p.name, p.phone, p.email].filter(Boolean);
  return { paras, sign, used: { points: pts.map(x => x.t), skills } };
}
export const letterText = l =>
  [...l.paras.map(x => (typeof x === 'string' ? x : [x.lead, ...x.items.map(i => `- ${i}`)].join('\n'))), l.sign.join('\n')].join(
    '\n\n'
  );
export function letterFromText(t) {
  const blocks = String(t ?? '')
    .trim()
    .split(/\n\s*\n/)
    .map(b => b.trim())
    .filter(Boolean);
  const si = blocks.findLastIndex(b => /^(regards|sincerely|yours|thank|best|warm|kind|with regards)/i.test(b));
  const body = si > 0 ? blocks.slice(0, si) : blocks;
  const paras = body.map(b => {
    const ls = b
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean);
    const k = ls.findIndex(x => /^[-\u2022*]\s/.test(x));
    return k >= 0 && ls.slice(k).every(x => /^[-\u2022*]\s/.test(x))
      ? { lead: ls.slice(0, k).join(' '), items: ls.slice(k).map(x => x.replace(/^[-\u2022*]\s+/, '')) }
      : ls.join(' ');
  });
  return {
    paras,
    sign:
      si > 0
        ? blocks
            .slice(si)
            .join('\n')
            .split('\n')
            .map(x => x.trim())
        : []
  };
}
export const subjectFor = (p, j, general) =>
  clean(
    general
      ? `Application from ${p.name}: ${p.headline || p.targetRoles[0] || 'CV'}`
      : `Application for ${clean(j.title) || p.headline}: ${p.name}${j.ref ? ` (Ref ${j.ref})` : ''}`
  ).slice(0, 150);
// Short email text; the full letter travels as an attachment too
export const emailBody = l => letterText(l);

// --- Fact check: numbers, skills, employers, degrees and claims must already be in the profile ---
const nums = s =>
  uniq(
    norm(s)
      .replace(/(\d),(?=\d)/g, '$1')
      .match(/\d+(?:\.\d+)?/g) || []
  );
const WORDNUM = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  hundred: 100
};
const withWords = s =>
  norm(s).replace(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred)\b/g,
    w => `${w} ${WORDNUM[w]}`
  );
const DEG =
  /\b(ph\.?d|doctorate|mba|m\.?tech|b\.?tech|master'?s?|bachelor'?s?|m\.?sc|b\.?sc|m\.?com|b\.?com|b\.?ed|m\.?ed|ctet|pmp|cpa|chartered accountant|gold medal\w*|certified)\b/gi;
const CLAIM =
  /\b(expert|award[- ]winning|world[- ]class|top performer|highest|best in|number one|guarantee\w*|permanent resident|citizen|work permit|authori[sz]ed to work|visa|security clearance)\b/gi;
export function factCheck(p, text, j = { title: '', company: '', text: '' }) {
  const own = factText(p),
    ownN = withWords(own),
    jt = `${j.title} ${j.company}`,
    out = [];
  const y = Math.floor(monthsWorked(p) / 12);
  const okNum = new Set([
    ...nums(ownN),
    ...nums(jt),
    String(y),
    String(new Date().getFullYear()),
    String(new Date().getFullYear() + 1)
  ]);
  nums(text)
    .filter(n => !okNum.has(n))
    .forEach(n => out.push({ kind: 'number', what: n }));
  const mine = new Set(provenSkills(p).map(s => norm(s)));
  findSkills([j.company, j.title].filter(Boolean).reduce((t, x) => t.split(x).join(' '), String(text)))
    .filter(
      s =>
        !s.soft &&
        !mine.has(norm(s.name)) &&
        !norm(own).includes(norm(s.name)) &&
        !new RegExp(`\\b${esc(norm(s.name))}\\b`).test(norm(jt))
    )
    .forEach(s => out.push({ kind: 'skill', what: s.name }));
  const sq = s => norm(s).replace(/[.\s']/g, ''),
    ownSq = sq(own);
  uniq((text.match(DEG) || []).map(norm))
    .filter(d => !ownSq.includes(sq(d)) && !sq(jt).includes(sq(d)))
    .forEach(d => out.push({ kind: 'degree', what: d }));
  uniq((text.match(CLAIM) || []).map(norm))
    .filter(c => !norm(own).includes(c))
    .forEach(c => out.push({ kind: 'claim', what: c }));
  for (const m of text.matchAll(
    /\b(?:at|for|with|from|joined|in)\s+((?:[A-Z][\w&.'-]+\s?){1,5}(?:Pvt|Ltd|Limited|Inc|School|College|University|Bank|Hospital|Technologies|Solutions|Group|LLP|Corp)\b\.?)/g
  )) {
    const n = norm(m[1]).replace(/\.$/, '');
    if (!norm(own).includes(n) && !norm(jt).includes(n)) out.push({ kind: 'name', what: clean(m[1]) });
  }
  return uniq(out, x => x.kind + norm(x.what));
}

// --- AI help: names, contacts, employers and colleges are masked before anything leaves the computer ---
export function masker(p) {
  const pairs = [];
  const add = (v, tag) => {
    const s = clean(v);
    if (s && s.length > 2 && !pairs.some(x => x[0] === s)) pairs.push([s, tag]);
  };
  add(p.name, '[NAME]');
  clean(p.name)
    .split(' ')
    .forEach(w => w.length > 2 && add(w, '[NAME]'));
  add(p.email, '[EMAIL]');
  add(p.phone, '[PHONE]');
  p.links.forEach((l, i) => add(l.url, `[LINK_${i + 1}]`));
  p.experience.forEach((e, i) => add(e.company, `[EMPLOYER_${i + 1}]`));
  p.education.forEach((e, i) => add(e.school, `[COLLEGE_${i + 1}]`));
  const sorted = [...pairs].sort((a, b) => b[0].length - a[0].length);
  return {
    hide: t =>
      sorted
        .reduce((s, [v, tag]) => s.replace(new RegExp(`(?<![\\p{L}\\d])${esc(v)}(?![\\p{L}\\d])`, 'giu'), tag), String(t))
        .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[EMAIL]')
        .replace(/\+?\d[\d\s()-]{8,}\d/g, '[PHONE]'),
    show: t => pairs.reduce((s, [v, tag]) => s.split(tag).join(v), String(t))
  };
}
const facts = p =>
  [
    p.headline && `Headline: ${p.headline}`,
    p.summary && `Summary: ${p.summary}`,
    ...p.experience.map(e => `Job: ${e.title}, ${e.company}\n${e.bullets.map(b => `- ${b}`).join('\n')}`),
    ...p.projects.map(e => `Project: ${e.name}\n${e.bullets.map(b => `- ${b}`).join('\n')}`),
    p.education.length && `Education: ${p.education.map(e => `${e.degree}, ${e.school}`).join('; ')}`,
    p.skills.length && `Skills: ${p.skills.join(', ')}`,
    ...Object.entries(p.extra)
      .filter(([k, v]) => v && EXTRA_LABEL[k])
      .map(([k, v]) => `${EXTRA_LABEL[k]}: ${v}`)
  ]
    .filter(Boolean)
    .join('\n');
const RULES =
  'Use only the facts given. Do not add any number, skill, employer, degree, award or result that is not in the facts. Keep the [TAGS] exactly as they are. Write plain, simple English with no clich\u00e9s. Return only the finished text, with no comments and no markdown.';
export function aiPrompt(kind, p, j, extra = '', mask = true) {
  const f = facts(p),
    job = j ? `\n\nJOB\nTitle: ${j.title}\nCompany: ${j.company}\n${clean(j.text).slice(0, 5000)}` : '';
  const ask = {
    summary: `Write a CV summary of two or three sentences (at most 55 words)${j ? ' aimed at this job' : ''}. Do not use "I".`,
    bullets: `Rewrite these CV points so each starts with a verb and says what was done and what came of it. Keep the same number of points, one per line starting with "- ". Keep every number.\n\nPOINTS\n${extra}`,
    letter:
      'Write a cover letter of 130 to 190 words: a greeting, why this job, two or three matching points from the facts, and a polite close. End with "Regards," and [NAME].',
    answer: `Answer this application question in at most 90 words, in first person.\n\nQUESTION\n${extra}`
  }[kind];
  const body = `${ask}\n\n${RULES}\n\nFACTS\n${f}${job}`;
  return mask ? masker(p).hide(body) : body;
}
export const cleanAi = t =>
  String(t ?? '')
    .replace(/^```\w*\n?|```$/g, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^(here(?:'s| is)[^\n]*:|sure[^\n]*)\n+/i, '')
    .replace(/[\u2014]/g, ', ')
    .replace(/ , /g, ', ')
    .trim();
