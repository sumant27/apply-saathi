// How close a job is to the profile. An estimate from four visible parts, never a promise of selection.
import { clean, norm, uniq, clamp } from './util.js';
import { findSkills, familyOf, canonSkill } from './skills.js';
import { provenSkills, monthsWorked, profileFamily } from './profile.js';

const STOP = new Set(
  'senior junior lead jr sr assistant associate the and for of in to a an with full time part remote hybrid contract permanent ii iii i urgent required hiring'.split(
    ' '
  )
);
const words = s =>
  norm(s)
    .replace(/[^a-z0-9+#]+/g, ' ')
    .split(' ')
    .filter(w => w.length > 1 && !STOP.has(w));
const SAME_PLACE = [
  ['zirakpur', 'chandigarh', 'mohali', 'panchkula', 'kharar', 'derabassi', 'dera bassi', 'sas nagar', 'baltana', 'dhakoli'],
  [
    'toronto',
    'mississauga',
    'brampton',
    'scarborough',
    'north york',
    'etobicoke',
    'markham',
    'vaughan',
    'richmond hill',
    'oakville'
  ],
  ['delhi', 'gurugram', 'gurgaon', 'noida', 'greater noida', 'faridabad', 'ghaziabad'],
  ['bengaluru', 'bangalore'],
  ['mumbai', 'navi mumbai', 'thane'],
  ['vancouver', 'surrey', 'burnaby'],
  ['ambala', 'ambala cantt'],
  ['kitchener', 'waterloo']
];
export const nearby = (a, b) => {
  const x = norm(a),
    y = norm(b);
  if (!x || !y) return false;
  if (x.includes(y) || y.includes(x)) return true;
  return SAME_PLACE.some(g => g.some(c => x.includes(c)) && g.some(c => y.includes(c)));
};

export function jobSkills(j) {
  const f = findSkills(`${j.title}\n${j.text}`);
  const hard = f.filter(s => !s.soft);
  return { hard, soft: f.filter(s => s.soft), all: f };
}
const titlesOf = p => uniq([p.headline, ...p.targetRoles, ...p.experience.slice(0, 3).map(e => e.title)].filter(Boolean));
const sameFamily = (p, title) => {
  const fam = familyOf(title);
  return fam !== 'other' && (fam === profileFamily(p) || p.targetRoles.some(t => familyOf(t) === fam));
};
// One post can name several openings. The nearest to the person's own work comes first, or the first one when none is near.
export function nearestRole(p, roles) {
  const like = (a, b) => a === b || (a.length > 3 && b.length > 3 && a.slice(0, 4) === b.slice(0, 4)),
    mine = uniq([...titlesOf(p), p.extra?.subjects || ''].flatMap(words));
  const fit = r => words(r).filter(x => mine.some(y => like(x, y))).length + (sameFamily(p, r) ? 0.5 : 0);
  return roles.reduce((a, b) => (fit(b) > fit(a) ? b : a));
}
export function matchJob(p, j, now = new Date()) {
  const mine = provenSkills(p),
    has = new Set(mine.map(s => norm(canonSkill(s) || s)));
  const text = norm(`${j.title}\n${j.text}`);
  const { hard, soft } = jobSkills(j);
  const typed = p.skills
    .filter(
      s =>
        !canonSkill(s) &&
        clean(s).length > 2 &&
        new RegExp(`(^|[^a-z0-9])${norm(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(text)
    )
    .map(clean);
  const need = hard.map(s => s.name),
    got = need.filter(s => has.has(norm(s))),
    miss = need.filter(s => !has.has(norm(s)));
  const thin = (j.text || '').length < 160 || need.length < 2;
  const sk =
    thin && !need.length ? null : clamp((got.length + typed.length * 0.7 + 0.5) / (Math.min(need.length, 10) + 0.5), 0, 1);
  const titles = titlesOf(p);
  const jw = words(j.title);
  const best = Math.max(
    0,
    ...titles.map(t => {
      const w = words(t);
      return w.length && jw.length ? w.filter(x => jw.includes(x)).length / Math.min(w.length, jw.length) : 0;
    })
  );
  const ti = clamp(Math.max(best, sameFamily(p, j.title) ? 0.65 : 0), 0, 1);
  const yrs = monthsWorked(p, now) / 12;
  let ex = null;
  if (j.years)
    ex =
      yrs >= j.years.min
        ? j.years.max && yrs > j.years.max + 4
          ? 0.6
          : 1
        : clamp(1 - (j.years.min - yrs) / Math.max(2, j.years.min), 0, 1);
  const place =
    j.mode === 'remote'
      ? 1
      : !j.city
        ? null
        : nearby(j.city, p.city)
          ? 1
          : p.relocate &&
              norm(p.relocate)
                .split(/[,;/]/)
                .some(c => nearby(j.city, clean(c)))
            ? 0.9
            : j.country && p.country && j.country !== p.country
              ? 0
              : 0.35;
  const parts = [
    ['skills', 50, sk],
    ['title', 22, ti],
    ['years', 14, ex],
    ['place', 14, place]
  ];
  const known = parts.filter(x => x[2] != null);
  const tot = known.reduce((a, x) => a + x[1], 0);
  const score = Math.round((known.reduce((a, x) => a + x[1] * x[2], 0) / tot) * 100);
  return {
    score,
    sure: !thin && tot >= 70,
    parts: parts.map(([k, w, v]) => ({ k, w, v })),
    got: uniq([...got, ...typed]),
    miss: miss.slice(0, 8),
    soft: soft.map(s => s.name),
    yrs: Math.round(yrs * 10) / 10,
    abroad: !!(j.country && p.country && j.country !== p.country && j.mode !== 'remote')
  };
}
