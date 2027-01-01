// Makes every style for every sample person in real Chrome, then opens the Word files in LibreOffice and compares
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const OUT = process.env.OUT || '/tmp/docs';
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const only = process.argv[2];
const srv = http
  .createServer(async (q, r) => {
    const u = q.url.split('?')[0];
    if (u === '/') {
      r.setHeader('content-type', 'text/html');
      return r.end('<!doctype html><meta charset=utf-8><script src="/.lab/lab.js"></script>');
    }
    try {
      r.setHeader('content-type', u.endsWith('js') ? 'text/javascript' : 'application/octet-stream');
      r.end(await readFile('.' + u));
    } catch {
      r.statusCode = 404;
      r.end();
    }
  })
  .listen(8123);
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const p = await b.newPage();
const errs = [];
p.on('pageerror', e => errs.push(e.message));
p.on('console', m => m.type() === 'error' && errs.push(m.text()));
await p.goto('http://localhost:8123/');
await p.waitForFunction(() => window.lab?.ready);
const names = await p.evaluate(() => Object.keys(lab.profile.SAMPLES)),
  styles = ['classic', 'clean', 'compact', 'timeline', 'sidebar', 'split', 'academic', 'executive'];
const rows = [];
for (const s of styles)
  for (const n of names) {
    if (only && !`${s}-${n}`.includes(only)) continue;
    const t0 = Date.now();
    const r = await p.evaluate(
      async ([s, n]) => {
        const P = lab.profile.SAMPLES[n],
          cv = { ...lab.profile.defaultCv(P), template: s, font: '' };
        let photo = '';
        if (n === 'freshTeacher' || n === 'manager') {
          const c = document.createElement('canvas');
          c.width = 350;
          c.height = 450;
          const x = c.getContext('2d');
          x.fillStyle = '#9fb8cc';
          x.fillRect(0, 0, 350, 450);
          x.fillStyle = '#54708a';
          x.beginPath();
          x.arc(175, 170, 80, 0, 7);
          x.fill();
          x.fillRect(65, 290, 220, 160);
          photo = c.toDataURL('image/jpeg', 0.85);
        }
        const d = lab.profile.buildDoc(P, cv);
        const pdf = await lab.cvPdf(d, cv, photo);
        const c0 = await lab.read.checkExport(pdf, null, d, cv);
        const w = await lab.cvWord(d, cv, photo, c0.pages);
        const c = await lab.read.checkExport(pdf, w, d, cv);
        return { pdf: lab.b64(pdf), w: lab.b64(w), c };
      },
      [s, n]
    );
    const f = `${OUT}/${s}-${n}`;
    await writeFile(`${f}.pdf`, Buffer.from(r.pdf, 'base64'));
    await writeFile(`${f}.docx`, Buffer.from(r.w, 'base64'));
    rows.push({ f: `${s}-${n}`, ...r.c, ms: Date.now() - t0 });
  }
await b.close();
srv.close();
await mkdir(`${OUT}/lo`, { recursive: true });
execFileSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', `${OUT}/lo`, ...rows.map(r => `${OUT}/${r.f}.docx`)], {
  stdio: 'ignore',
  timeout: 280000
});
let bad = 0;
for (const r of rows) {
  const pg = +/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', [`${OUT}/lo/${r.f}.pdf`]).toString())[1];
  const ok = r.ok && pg === r.pages;
  if (!ok) bad++;
  if (!ok || process.argv.includes('-v'))
    console.log(
      ok ? 'ok ' : 'BAD',
      r.f.padEnd(26),
      'pdf',
      r.pages,
      'word',
      pg,
      r.paper,
      'img',
      r.images,
      `${r.ms}ms`,
      r.missPdf.length ? `missPdf ${r.missPdf.slice(0, 6)}` : '',
      r.missWord.length ? `missWord ${r.missWord.slice(0, 6)}` : ''
    );
}
console.log(`${rows.length} files, ${bad} to look at`, errs.slice(0, 5));
execFileSync(
  'bash',
  [
    '-c',
    `cd ${OUT} && for f in *.pdf; do n=\${f%.pdf}; pdftoppm -r 50 -png -f 1 -l 1 $f p-$n; pdftoppm -r 50 -png -f 1 -l 1 lo/$f w-$n; done; fc-list | grep -ci carlito >/dev/null; pdffonts clean-dataEngineer.pdf 2>/dev/null | tail -n +3 | head -4`
  ],
  { stdio: 'inherit' }
);
