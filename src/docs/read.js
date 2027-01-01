// Reading files: old CVs, finished files we are about to send, and screenshots
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import JSZip from 'jszip';
import mammoth from 'mammoth/mammoth.browser.js';
import { clean, htmlToText, norm, decodeEntities } from '../core/util.js';
import { parseCv, parseLinkedIn, looksLinkedIn, marginal, isHeading } from '../core/parse-cv.js';
import { docWords } from '../core/profile.js';
import { fileText, rtfText } from '../core/rtf.js';
import { tokens, printable } from './styles.js';

export const setLibBase = b => {
  pdfjs.GlobalWorkerOptions.workerSrc = `${b}lib/pdf.worker.min.mjs`;
};
const words = bytes => {
  const t = fileText(bytes);
  return /^\{\\rtf/.test(t) ? rtfText(t) : t;
};
const fail = code => Object.assign(new Error(code), { code });
export const openPdf = bytes => pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, useSystemFonts: false }).promise;
// Lines in reading order. A page with a clear empty gutter is read column by column.
async function pageLines(page) {
  const vp = page.getViewport({ scale: 1 }),
    tc = await page.getTextContent();
  const it = tc.items
    .filter(i => i.str && i.str.trim())
    .map(i => ({
      s: i.str,
      x: i.transform[4],
      y: vp.height - i.transform[5],
      w: i.width,
      h: Math.abs(i.transform[3]) || i.height || 10
    }));
  if (!it.length) return { main: [], side: [], empty: true };
  const W = vp.width;
  let cut = 0,
    best = 0;
  for (let x = W * 0.2; x < W * 0.75; x += 4) {
    const cross = it.filter(i => i.x < x - 2 && i.x + i.w > x + 2).length,
      L = it.filter(i => i.x + i.w <= x + 2),
      R = it.filter(i => i.x >= x - 2);
    if (L.length < 6 || R.length < 6 || cross > it.length * 0.04) continue;
    const rows = a => new Set(a.map(i => Math.round(i.y / 6))).size;
    const starts = R.filter(i => i.x < x + 40).length;
    const sc = Math.min(rows(L), rows(R)) + (starts > R.length * 0.3 ? 8 : 0);
    const nearL = Math.max(...L.map(i => i.x + i.w)),
      nearR = Math.min(...R.map(i => i.x));
    if (nearR - nearL < 9) continue;
    if (sc > best) {
      best = sc;
      cut = x;
    }
  }
  const DOT = /^\s*[\u2022\u25cf\u25aa\u25e6\u00b7\uf0b7*-]/;
  const toLines = a => {
    const rows = [];
    for (const i of [...a].sort((p, q) => p.y - q.y || p.x - q.x)) {
      const r = rows.find(r => Math.abs(r.y - i.y) < Math.max(2.5, i.h * 0.35));
      if (r) r.a.push(i);
      else rows.push({ y: i.y, h: i.h, a: [i] });
    }
    const out = [];
    for (const r of rows.sort((p, q) => p.y - q.y)) {
      r.a.sort((p, q) => p.x - q.x);
      // Pieces with a wide gap between them: the cells of a table, or a date on the right
      const cell = [];
      for (const i of r.a) {
        const c = cell.at(-1);
        if (c && i.x - c.end <= 16) {
          c.s += (i.x - c.end > 1 && !c.s.endsWith(' ') && !i.s.startsWith(' ') ? ' ' : '') + i.s;
          c.end = i.x + i.w;
        } else cell.push({ x: i.x, end: i.x + i.w, s: i.s });
      }
      // The second line of a narrow table cell belongs to that cell, not to a row of its own
      const up = out.at(-1),
        under = c =>
          up.cell.find(
            (q, n) =>
              (Math.abs(q.x - c.x) < 3 || Math.abs((q.x + q.end - c.x - c.end) / 2) < 3) &&
              (n + 1 === up.cell.length || c.end < up.cell[n + 1].x - 2)
          );
      if (
        up?.cell.length > 2 &&
        cell.length < up.cell.length &&
        r.y - up.y < r.h * 1.75 &&
        /\d/.test(up.cell.map(c => c.s).join(' ')) &&
        !DOT.test(cell[0].s) &&
        !isHeading(cell[0].s) &&
        cell.every(under)
      ) {
        for (const c of cell) {
          const q = under(c);
          q.s += ` ${c.s}`;
          q.end = Math.max(q.end, c.end);
        }
        up.y = r.y;
        continue;
      }
      out.push({
        y: r.y,
        cell,
        x: r.a[0].x,
        end: r.a.at(-1).x + r.a.at(-1).w,
        tx: (DOT.test(r.a[0].s) && r.a[0].s.trim().length < 2 && r.a[1] ? r.a[1] : r.a[0]).x
      });
    }
    return out.map(({ cell, x, end, tx }) => ({ t: cell.map(c => c.s).join('    '), x, end, tx }));
  };
  // Bullets drawn as shapes leave no character behind, so an indented line that starts a new point gets one back
  const dots = ls => {
    const starts = ls.map(l => l.x),
      right = Math.max(0, ...ls.map(l => l.end));
    let prev = null;
    return ls.map(l => {
      const has = DOT.test(l.t);
      // Under the words of a real bullet, the line goes on with the same point
      if (!has && prev?.list && Math.abs(prev.tx - l.x) < 2.5) {
        prev = { ...l, list: true, tx: prev.tx };
        return l;
      }
      const ind = starts.some((x, i) => l.x - x > 5 && l.x - x < 30 && starts.filter(y => Math.abs(y - x) < 1.5).length > 1);
      const cont = prev && Math.abs(prev.x - l.x) < 1.5 && right - prev.end < 60 && !/[.]$/.test(prev.t.trim());
      const t = ind && !has && !(cont && prev.ind) ? `\u2022 ${l.t}` : l.t;
      prev = { ...l, ind, list: has && l.tx > l.x };
      return { ...l, t };
    });
  };
  // A dates column on the right is not a second column: its rows line up with text on the left
  if (cut) {
    const L = it.filter(i => i.x < cut),
      R = it.filter(i => i.x >= cut);
    const aligned = R.filter(r => L.some(l => Math.abs(l.y - r.y) < 2)).length / R.length;
    const short = R.reduce((n, r) => n + r.s.length, 0) / R.length < 22;
    if ((aligned > 0.8 && short && !/skills|contact|languages/i.test(R.map(r => r.s).join(' '))) || best < 9) cut = 0;
  }
  // Nor is a margin that holds only headings and dates: each belongs to the text beside it
  if (cut) {
    const left = toLines(it.filter(i => i.x < cut)),
      from = left.findIndex(l => isHeading(l.t)),
      own = left.slice(Math.max(0, from));
    if (from >= 0 && own.length > 3 && own.filter(l => marginal(l.t)).length / own.length > 0.8)
      return {
        top: [],
        side: [],
        main: toLines(it).flatMap(l => {
          const [a, ...b] = l.t.split(/\s{4,}/);
          return b.length && isHeading(a)
            ? [
                { ...l, t: a },
                { ...l, t: b.join('    ') }
              ]
            : [l];
        })
      };
  }
  if (!cut) return { top: [], main: dots(toLines(it)), side: [] };
  const top = it.filter(i => i.x < cut - 2 && i.x + i.w > cut + 2);
  const L = it.filter(i => i.x < cut && !top.includes(i)),
    R = it.filter(i => i.x >= cut);
  const leftSide = cut < W * 0.5,
    yR = Math.min(...R.map(i => i.y));
  const up = leftSide ? L.filter(i => i.y < yR - 4) : [];
  return {
    top: toLines([...top, ...up]),
    main: dots(toLines(leftSide ? R : L)),
    side: toLines(leftSide ? L.filter(i => !up.includes(i)) : R),
    cut
  };
}
export async function pdfLines(bytes) {
  const d = await openPdf(bytes),
    top = [],
    main = [],
    side = [];
  let chars = 0;
  for (let n = 1; n <= Math.min(d.numPages, 12); n++) {
    const p = await pageLines(await d.getPage(n));
    (p.cut ? top : main).push(...(p.top || []).map(l => l.t));
    main.push(...p.main.map(l => l.t));
    side.push(...p.side.map(l => l.t));
  }
  chars = [...top, ...main, ...side].join('').length;
  return { top, main, side, chars, pages: d.numPages, doc: d };
}
export async function renderPage(d, n, canvas, width, dpr = 1) {
  const p = await d.getPage(n),
    v0 = p.getViewport({ scale: 1 }),
    v = p.getViewport({ scale: (width / v0.width) * dpr });
  canvas.width = Math.round(v.width);
  canvas.height = Math.round(v.height);
  await p.render({ canvasContext: canvas.getContext('2d'), viewport: v, canvas }).promise;
  return { w: width, h: (width * v0.height) / v0.width };
}

// A row of short cells reads as one line, "B.Com | Panjab University | 2018 | 68%". A table used for layout keeps its own lines.
// Many people keep their name and number in the page header, which the converter leaves out.
async function wordLines(bytes) {
  const { value } = await mammoth.convertToHtml({ arrayBuffer: bytes.buffer });
  const d = new DOMParser().parseFromString(value, 'text/html');
  d.querySelectorAll('img').forEach(x => x.remove());
  for (const row of d.querySelectorAll('tr')) {
    const c = [...row.children];
    if (
      c.length > 1 &&
      !row.querySelector('table') &&
      c.every(x => x.querySelectorAll('p,li,h1,h2,h3,h4,br').length < 2 && x.textContent.trim().length < 110)
    )
      c[0].innerHTML = clean(c.map(x => x.textContent.trim()).join(' | '))
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;');
    else continue;
    c.slice(1).forEach(x => x.remove());
  }
  const body = htmlToText(d.body.innerHTML),
    z = await JSZip.loadAsync(bytes),
    has = norm(body).replace(/\s+/g, '');
  const above = [];
  for (const n of Object.keys(z.files).filter(f => /^word\/header\d*\.xml$/.test(f)))
    for (const l of xmlText(await z.file(n).async('string')).split('\n')) {
      const t = clean(l);
      if (t && !has.includes(norm(t).replace(/\s+/g, '')) && !above.includes(t)) above.push(t);
    }
  // Every paragraph arrives with an empty line after it, which says nothing about where an entry ends
  return [...above, body.replace(/\n{2,}/g, '\n')].join('\n');
}
export async function importCv(file, ocr) {
  const bytes = new Uint8Array(await file.arrayBuffer()),
    name = file.name.toLowerCase(),
    type = file.type;
  const is = (...x) => x.some(e => name.endsWith(e));
  const sig = String.fromCharCode(...bytes.slice(0, 4));
  if (sig === '%PDF') {
    const r = await pdfLines(bytes);
    if (r.chars < 80) {
      if (!ocr) throw fail('scanned');
      const out = [];
      for (let n = 1; n <= Math.min(r.pages, 4); n++) {
        const c = document.createElement('canvas');
        await renderPage(r.doc, n, c, 1700);
        out.push(await ocr(c));
      }
      return { profile: parseCv(out.join('\n'), { wrapped: true }), how: 'ocr' };
    }
    const all = [...r.top, ...r.side, '', ...r.main].join('\n');
    if (looksLinkedIn(all)) return { profile: parseLinkedIn([...r.top, ...r.side], r.main), how: 'linkedin' };
    return { profile: parseCv([...r.top, ...r.main, '', ...r.side]), how: 'pdf' };
  }
  if ((sig.startsWith('PK') && is('.docx', '.docm', '.dotx')) || /wordprocessingml/.test(type)) {
    return { profile: parseCv(await wordLines(bytes)), how: 'word' };
  }
  if (is('.doc')) throw fail('oldDoc');
  if (/^image\//.test(type) || is('.png', '.jpg', '.jpeg', '.webp')) {
    if (!ocr) throw fail('scanned');
    return { profile: parseCv(await ocr(file), { wrapped: true }), how: 'ocr' };
  }
  if (is('.txt', '.md', '.rtf') || /^text\//.test(type)) return { profile: parseCv(words(bytes)), how: 'text' };
  throw fail('badType');
}
// The words of a job advert sent as a file: PDF, Word or text. Scanned pages go through text recognition.
export async function adText(file, ocr) {
  const bytes = new Uint8Array(await file.arrayBuffer()),
    name = (file.name || '').toLowerCase(),
    sig = String.fromCharCode(...bytes.slice(0, 4));
  if (sig === '%PDF') {
    const r = await pdfLines(bytes);
    if (r.chars >= 60) return [...r.top, ...r.main, '', ...r.side].join('\n');
    const out = [];
    for (let n = 1; n <= Math.min(r.pages, 3); n++) {
      const c = document.createElement('canvas');
      await renderPage(r.doc, n, c, 1700);
      out.push(await ocr(c));
    }
    return out.join('\n');
  }
  if (sig.startsWith('PK') && (/\.do[ct][xm]$/.test(name) || /wordprocessingml/.test(file.type)))
    return htmlToText((await mammoth.convertToHtml({ arrayBuffer: bytes.buffer })).value.replace(/<img[^>]*>/g, ''));
  if (name.endsWith('.doc') || file.type === 'application/msword') throw fail('oldDoc');
  if (/^text\//.test(file.type) || /\.(txt|rtf)$/.test(name)) return words(bytes);
  throw fail('badType');
}
const xmlText = xml =>
  decodeEntities(
    xml
      .replace(/<w:tab\/>/g, ' ')
      .replace(/<\/w:p>|<w:br\/>/g, '\n')
      .replace(/<[^>]+>/g, '')
  );
export async function wordText(bytes) {
  const z = await JSZip.loadAsync(bytes);
  return xmlText(await z.file('word/document.xml').async('string'));
}
// Both finished files are opened again and every word of the CV must be in each of them
export async function checkExport(pdf, word, source, cv) {
  const k = tokens(cv),
    sq = s => norm(printable(s, k.font)).replace(/[^a-z0-9%@.+#\u0900-\u0a7f]+/g, '');
  const d = await openPdf(pdf);
  let pt = '';
  for (let n = 1; n <= d.numPages; n++)
    pt += (await (await d.getPage(n)).getTextContent()).items.map(i => i.str).join(' ') + '\n';
  const wt = word ? await wordText(word) : null;
  const words = [
    ...new Set(
      (typeof source === 'string' ? source : docWords(source))
        .split(/\s+/)
        .map(sq)
        .filter(w => w.length > 1)
    )
  ];
  const P = sq(pt),
    W = wt && sq(wt);
  const miss = (T, skip) => words.filter(w => !T.includes(w) && !(skip && /[\u0900-\u0a7f]/.test(w)));
  const p1 = await d.getPage(1),
    v = p1.getViewport({ scale: 1 });
  return {
    pages: d.numPages,
    words: words.length,
    missPdf: miss(P, true),
    missWord: wt ? miss(W) : [],
    images: word ? Object.keys((await JSZip.loadAsync(word)).files).filter(f => /^word\/media\//.test(f)).length : 0,
    paper: `${Math.round(v.width)}x${Math.round(v.height)}`,
    ok: !miss(P, true).length && (!wt || !miss(W).length)
  };
}
