// Long CVs, Hindi and Punjabi text, letters, forced page breaks, and reading our own files back in
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const OUT = '/tmp/docs2';
await rm(OUT, { recursive: true, force: true });
await mkdir(`${OUT}/lo`, { recursive: true });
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
  .listen(8124);
const b = await chromium.launch();
const p = await b.newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:8124/');
await p.waitForFunction(() => window.lab?.ready);
const list = [];
for (const s of ['classic', 'clean', 'compact', 'timeline', 'sidebar', 'split', 'academic', 'executive']) {
  const r = await p.evaluate(async s => {
    const P = structuredClone(lab.profile.SAMPLES.manager);
    P.name = 'हरप्रीत कौर Harpreet ਹਰਪ੍ਰੀਤ';
    P.experience = Array.from({ length: 7 }, (_, i) => ({
      ...P.experience[i % 3],
      id: 'x' + i,
      company: `Example Company Number ${i + 1} Pvt. Ltd.`,
      bullets: Array.from(
        { length: 6 },
        (_, n) =>
          `Point ${n + 1} for job ${i + 1}: ran a project with ${20 + n * 7} people and cut the cost by ${5 + n}% while keeping every store open during the change`
      )
    }));
    P.skills.push(...Array.from({ length: 14 }, (_, i) => `Special skill ${i}`));
    const cv = { ...lab.profile.defaultCv(P), template: s, breaks: s === 'classic' ? ['education'] : [] };
    const d = lab.profile.buildDoc(P, cv);
    const pdf = await lab.cvPdf(d, cv, '');
    const c0 = await lab.read.checkExport(pdf, null, d, cv);
    const w = await lab.cvWord(d, cv, '', c0.pages);
    return { pdf: lab.b64(pdf), w: lab.b64(w), c: await lab.read.checkExport(pdf, w, d, cv) };
  }, s);
  await writeFile(`${OUT}/long-${s}.pdf`, Buffer.from(r.pdf, 'base64'));
  await writeFile(`${OUT}/long-${s}.docx`, Buffer.from(r.w, 'base64'));
  list.push([`long-${s}`, r.c]);
}
{
  const r = await p.evaluate(async () => {
    const P = lab.profile.SAMPLES.seniorTeacher,
      cv = lab.profile.defaultCv(P),
      j = lab.jobFromText(
        'Position: PGT Mathematics\nCompany: ABC School\nLocation: Chandigarh\nCBSE Mathematics teacher, assessment and grading.'
      );
    const l = lab.tailor.makeLetter(P, j);
    const h = {
      name: P.name,
      contacts: lab.profile.buildDoc(P, cv).contacts,
      date: '1 January 2027',
      to: 'Hiring Team\nABC School, Chandigarh',
      subject: 'Application for PGT Mathematics'
    };
    const pdf = await lab.letterPdf(l, h, cv),
      w = await lab.letterWord(l, h, cv);
    return { pdf: lab.b64(pdf), w: lab.b64(w), c: await lab.read.checkExport(pdf, w, lab.tailor.letterText(l), cv) };
  });
  await writeFile(`${OUT}/letter.pdf`, Buffer.from(r.pdf, 'base64'));
  await writeFile(`${OUT}/letter.docx`, Buffer.from(r.w, 'base64'));
  list.push(['letter', r.c]);
}
execFileSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', `${OUT}/lo`, ...list.map(l => `${OUT}/${l[0]}.docx`)], {
  stdio: 'ignore',
  timeout: 200000
});
for (const [n, c] of list) {
  const pg = +/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', [`${OUT}/lo/${n}.pdf`]).toString())[1];
  console.log(
    c.ok ? 'ok ' : 'BAD',
    n.padEnd(16),
    'pdf',
    c.pages,
    'word',
    pg,
    c.missPdf.slice(0, 5).join(),
    c.missWord.slice(0, 5).join()
  );
}
// Round trip: our own PDF and Word files for eight people go back through the importer
const dirs = { pdf: '/tmp/docs', docx: '/tmp/docs', lo: '/tmp/docs/lo' };
const rt = [];
for (const s of ['classic', 'clean', 'compact', 'timeline', 'sidebar', 'split'])
  for (const ext of ['pdf', 'docx', 'lo'])
    for (const n of ['freshTeacher', 'seniorTeacher', 'dataEngineer', 'freshCs', 'finance', 'nurse', 'manager', 'changer']) {
      const f = (await readFile(`${dirs[ext]}/${s}-${n}.${ext === 'lo' ? 'pdf' : ext}`)).toString('base64');
      const r = await p.evaluate(
        async ([f, ext, n]) => {
          const P = lab.profile.SAMPLES[n];
          const { profile: q } = await lab.read.importCv(new File([lab.unb64(f)], `x.${ext}`), null);
          const eq = (a, b) =>
            String(a || '')
              .toLowerCase()
              .replace(/\W/g, '') ===
            String(b || '')
              .toLowerCase()
              .replace(/\W/g, '');
          let ok = 0,
            all = 0;
          const miss = [];
          const t = (k, a, b) => {
            all++;
            if (eq(a, b)) ok++;
            else miss.push(`${k}: "${a}" vs "${b}"`);
          };
          t('name', q.name, P.name);
          t('email', q.email, P.email);
          t('phone', q.phone, P.phone);
          t('nExp', q.experience.length, P.experience.length);
          P.experience.forEach((e, i) => {
            const x = q.experience[i] || {};
            t('title', x.title, e.title);
            t('company', x.company, e.company);
            t('start', x.start, e.start);
            t('end', x.end, e.end);
            t('bullets', x.bullets?.length, e.bullets.length);
          });
          t('nEdu', q.education.length, P.education.length);
          P.education.forEach((e, i) => {
            const x = q.education[i] || {};
            t('degree', x.degree, e.degree);
            t('school', x.school, e.school);
            t('grade', x.grade, e.grade);
          });
          t('skills', q.skills.length, P.skills.length);
          return { ok, all, miss };
        },
        [f, ext, n]
      );
      rt.push({ k: `${s}.${ext}`, n, ...r });
    }
const by = {};
rt.forEach(r => {
  const x = (by[r.k] ||= { ok: 0, all: 0 });
  x.ok += r.ok;
  x.all += r.all;
});
console.log(
  Object.entries(by)
    .map(([k, v]) => `${k} ${v.ok}/${v.all}`)
    .join('  ')
);
const tally = {};
rt.forEach(r =>
  r.miss.forEach(m => {
    const k = m.split(':')[0];
    (tally[k] ||= []).push(`${r.k}-${r.n} ${m}`);
  })
);
for (const [k, v] of Object.entries(tally)) console.log(k, v.length, v.slice(0, 3).join(' || ').slice(0, 330));
// CVs made by other people's hands: a table for marks and jobs, two columns made with a table, a sheet of labels
const WANT = {
  table: [
    'Manpreet Kaur, Kharar, +91-98765-43210',
    'Accountant @ Green City Developers 2021-04..present; Accounts Assistant @ Bansal Steel Traders 2019-06..2021-03',
    'B.Com @ Panjab University 68%; 12th (Commerce) @ P.S.E.B. 74%; 10th @ P.S.E.B. 81%',
    'English Hindi Punjabi'
  ],
  columns: [
    'Arshdeep Gill, Mohali, +91 70000 12345',
    'Digital Marketing Executive @ BrightLeaf Media Pvt. Ltd. 2022-03..present; SEO Intern @ Webnauts Technologies 2021-08..2022-02',
    'B.Com @ Punjabi University 71%',
    'English Punjabi'
  ],
  biodata: ['Harjit Singh, Zirakpur, 7888812345', ' @ Sahara Transport 2016..2025', '10th Pass @ PSEB ', 'Punjabi Hindi']
};
for (const [n, want] of Object.entries(WANT))
  for (const ext of ['docx', 'pdf']) {
    const f = (await readFile(`tests/fixtures/cv/${n}.${ext}`)).toString('base64');
    const got = await p.evaluate(
      async ([f, ext]) => {
        const { profile: q } = await lab.read.importCv(new File([lab.unb64(f)], `x.${ext}`), null);
        return [
          [q.name, q.city, q.phone].join(', '),
          q.experience.map(e => `${e.title} @ ${e.company} ${e.start}..${e.end}`).join('; '),
          q.education.map(e => `${e.degree} @ ${e.school} ${e.grade}`).join('; '),
          q.languages.map(l => l.name).join(' '),
          q.leftover.join(' / ')
        ];
      },
      [f, ext]
    );
    const ok = want.every((x, i) => x === got[i]) && !got[4];
    console.log(ok ? 'ok ' : 'FAIL', `foreign ${n}.${ext}`, ok ? '' : JSON.stringify(got, null, 1));
  }
await b.close();
srv.close();
execFileSync('bash', [
  '-c',
  `cd ${OUT}; for s in classic sidebar timeline; do pdftoppm -r 42 -png long-$s.pdf a-$s; pdftoppm -r 42 -png lo/long-$s.pdf b-$s; done; pdftoppm -r 60 -png letter.pdf a-letter; pdftoppm -r 60 -png lo/letter.pdf b-letter; convert a-sidebar*.png +append x1.png; convert b-sidebar*.png +append x2.png; convert a-classic*.png +append x3.png; convert x1.png x2.png x3.png -append long.png; convert a-letter*.png b-letter*.png +append letter.png`
]);
