// Look of every CV style. The PDF and the Word builder both read these tokens, so the two files match.
import { plainLetters } from '../core/util.js';
export const FONTS = {
  calibri: { label: 'Calibri', pdf: 'Carlito', word: 'Calibri', rupee: true },
  arial: { label: 'Arial', pdf: 'LiberationSans', word: 'Arial', rupee: false },
  times: { label: 'Times New Roman', pdf: 'LiberationSerif', word: 'Times New Roman', rupee: false },
  georgia: { label: 'Georgia', pdf: 'Gelasio', word: 'Georgia', rupee: true },
  cambria: { label: 'Cambria', pdf: 'Caladea', word: 'Cambria', rupee: false }
};
export const TEMPLATES = {
  classic: {
    name: 'Classic',
    hint: ['Schools, government, traditional offices', 'School, sarkari aur purane dhang ke office'],
    font: 'times',
    layout: 'single',
    head: 'center',
    title: 'rule',
    upper: true,
    nameSize: 22
  },
  clean: {
    name: 'Clean',
    hint: ['Online forms, IT, Canada', 'Online form, IT, Canada'],
    font: 'calibri',
    layout: 'single',
    head: 'left',
    title: 'rule',
    upper: false,
    nameSize: 24
  },
  compact: {
    name: 'Compact',
    hint: ['Long history on fewer pages', 'Zyada experience, kam pages'],
    font: 'arial',
    layout: 'single',
    head: 'left',
    title: 'tint',
    upper: false,
    nameSize: 19,
    dense: 0.72,
    sizeBy: -1
  },
  timeline: {
    name: 'Timeline',
    hint: ['Dates in their own column', 'Dates alag column mein'],
    font: 'calibri',
    layout: 'dates',
    head: 'left',
    title: 'plain',
    upper: false,
    nameSize: 24
  },
  sidebar: {
    name: 'Sidebar',
    hint: ['Design, sales, email applications', 'Design, sales, email se apply'],
    font: 'calibri',
    layout: 'left',
    head: 'left',
    title: 'plain',
    upper: false,
    nameSize: 26,
    side: ['contact', 'skills', 'extra', 'certs', 'languages']
  },
  split: {
    name: 'Split',
    hint: ['Marketing, HR, office', 'Marketing, HR, office'],
    font: 'arial',
    layout: 'right',
    head: 'left',
    title: 'rule',
    upper: false,
    nameSize: 22,
    sizeBy: -0.7,
    side: ['contact', 'skills', 'extra', 'certs', 'languages', 'awards']
  },
  academic: {
    name: 'Academic',
    hint: ['Lecturers, senior teachers', 'Lecturer aur senior teacher'],
    font: 'cambria',
    layout: 'single',
    head: 'center',
    title: 'plain',
    upper: false,
    nameSize: 23
  },
  executive: {
    name: 'Executive',
    hint: ['Managers and directors', 'Manager aur director'],
    font: 'georgia',
    layout: 'single',
    head: 'band',
    title: 'rule',
    upper: false,
    nameSize: 23,
    sizeBy: -0.5
  }
};
export const ACCENTS = ['#1f4e79', '#1d5c4d', '#7a1f2b', '#4a3b73', '#8a4b10', '#333333'];
export const PAPER = { A4: { w: 595.28, h: 841.89, label: 'A4' }, LETTER: { w: 612, h: 792, label: 'Letter' } };

export function tokens(cv) {
  const t = TEMPLATES[cv.template] || TEMPLATES.classic,
    font = FONTS[cv.font] || FONTS[t.font],
    paper = PAPER[cv.paper] || PAPER.A4;
  const dense = (t.dense || 1) * (cv.spacing || 1);
  const size = Math.round(((cv.size || 10.5) + (t.sizeBy || 0)) * 2) / 2;
  const accent = /^#[0-9a-f]{6}$/i.test(cv.accent || '') ? cv.accent : '#1f4e79';
  const mx = t.dense ? 42 : 50,
    my = t.dense ? 36 : 44;
  return {
    ...t,
    font,
    paper,
    size,
    accent,
    tint: mix(accent, 0.09),
    line: t.dense ? 1.02 : 1.08,
    mx,
    my,
    width: paper.w - 2 * mx,
    gap: { section: 11 * dense, head: 4 * dense, entry: 7 * dense, bullet: 1.6 * dense, top: 12 * dense },
    titleSize: size + 1.5,
    dateCol: 98,
    sideCol: 158,
    gutter: 20,
    ink: '#1c1c1c',
    soft: '#4d4d4d'
  };
}
export function mix(hex, a) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return `#${c
    .map(x =>
      Math.round(255 - (255 - x) * a)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
}

// Characters a font cannot draw are replaced the same way in both files
const SWAP = {
  '\u25cf': '\u2022',
  '\u25aa': '\u2022',
  '\uf0b7': '\u2022',
  '\u2192': 'to',
  '\u2011': '-',
  '\u2010': '-',
  '\u2212': '-',
  '\u00a0': ' ',
  '\u00ad': '',
  '\u2713': '',
  '\u2714': '',
  '\u2705': '',
  '\u200b': '',
  '\ufe0f': ''
};
export function printable(s, font) {
  let t = plainLetters(s)
    .normalize('NFC')
    .replace(/[\u25cf\u25aa\uf0b7\u2192\u2011\u2010\u2212\u00a0\u00ad\u2713\u2714\u2705\u200b\ufe0f]/g, c => SWAP[c])
    .replace(/(?<![\u0900-\u0a7f])[\u200c\u200d]/g, '');
  if (!font.rupee) t = t.replace(/\u20b9\s?/g, 'Rs ');
  return t
    .replace(
      /[^\u0020-\u024f\u0300-\u036f\u0370-\u04ff\u0900-\u097f\u0a00-\u0a7f\u1e00-\u1eff\u200c\u200d\u2013\u2014\u2018-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u20b9\u2122\u2264\u2265\n]/gu,
      ''
    )
    .replace(/ {2,}/g, ' ');
}
// Split a line where the script changes, because Hindi and Punjabi need their own font
export function scriptRuns(s) {
  const out = [];
  for (const m of String(s).matchAll(
    /[\u0900-\u097f][\u0900-\u097f\u200c\u200d ]*[\u0900-\u097f]|[\u0900-\u097f]|[\u0a00-\u0a7f][\u0a00-\u0a7f\u200c\u200d ]*[\u0a00-\u0a7f]|[\u0a00-\u0a7f]|[^\u0900-\u097f\u0a00-\u0a7f]+/g
  ))
    out.push({ t: m[0], s: /[\u0900-\u097f]/.test(m[0]) ? 'deva' : /[\u0a00-\u0a7f]/.test(m[0]) ? 'guru' : '' });
  return out;
}
