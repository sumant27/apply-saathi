// The form helper on look-alikes of real application forms
import { start, ok, done, until, W } from './world.mjs';
import { SAMPLES } from '../../src/core/profile.js';
const w = await start();
const { app, go, db, ctx } = w;
const P = structuredClone(SAMPLES.seniorTeacher);
P.links = [{ label: 'LinkedIn', url: 'linkedin.com/in/harpreet-example' }];
const apps = () => db(async d => d.all('apps'));
const J = (id, title, company, url, o = {}) => ({
  id,
  title,
  company,
  city: 'Mohali, Punjab',
  country: 'IN',
  url,
  applyUrl: url,
  text: 'CBSE Mathematics teacher, assessment and grading, mentoring, 5 years experience. '.repeat(4),
  source: 'greenhouse',
  emails: [],
  signs: [],
  addedAt: new Date().toISOString(),
  years: { min: 5, max: null },
  ...o
});
await db(
  async (d, P, js) => {
    await d.put('kv', { k: 'profile', v: P });
    await d.put('kv', { k: 'settings', v: { rules: { practice: false } } });
    for (const j of js) await d.put('jobs', j);
  },
  P,
  [
    J('g1', 'PGT Mathematics', 'Example Heights', 'https://job-boards.greenhouse.io/exampleheights/jobs/101'),
    J('l1', 'Maths Lead', 'Example Labs', 'https://jobs.lever.co/examplelabs/apply'),
    J('s1', 'TGT Maths', 'Sunrise School', 'https://www.sunriseschool.in/apply'),
    J('e1', 'Maths Teacher', 'EmbedCo', 'https://careers.embedco.ca/jobs/5'),
    J('r1', 'Maths Faculty', 'Redirect School', 'https://jobs.redirector.in/5'),
    J('w1', 'Maths Coach', 'With Ads School', 'https://www.withads.in/careers'),
    J('n1', 'Maths Tutor', 'Naukri Firm', 'https://www.naukri.com/job-listings-1')
  ]
);
await app.waitForTimeout(400);
await go('openings');
await app.waitForTimeout(600);
ok(/Site par khud/.test(await app.locator('.jobs').innerText()), 'a Naukri link is marked as "on the site"');
for (const t of ['PGT Mathematics', 'Maths Lead']) await app.getByRole('checkbox', { name: `Chuno: ${t}` }).check();
await app.getByRole('button', { name: '2 par apply karo' }).click();
await app.waitForSelector('.result', { timeout: 60000 });
const [f] = await Promise.all([ctx.waitForEvent('page'), app.getByRole('button', { name: '2 form bhar kar kholo' }).click()]);
await f.waitForURL(/^https/);
await f.waitForLoadState();
await until(() => f.evaluate(() => !!document.getElementById('resume')?.files?.length), 20000);
await f.waitForTimeout(1500);
await f.screenshot({ path: '/tmp/shots/20-form.png' });
const v = s => f.evaluate(s => document.querySelector(s)?.value, s);
ok(
  (await v('#first_name')) === 'Harpreet' &&
    (await v('#last_name')) === 'Example' &&
    (await v('#email')) === 'harpreet@example.com' &&
    (await v('#phone')) === '+919800000002',
  'name, email and phone are filled',
  [await v('#first_name'), await v('#last_name'), await v('#email'), await v('#phone')]
);
ok((await f.evaluate(() => window.tracked.first_name)) === 'Harpreet', 'the page itself notices the typing');
ok(
  (await f.evaluate(() => window.picked)) === 'India',
  'the country list is chosen correctly',
  await f.evaluate(() => window.picked)
);
ok(
  /CV_PGT_Mathematics\.pdf/.test(await f.evaluate(() => document.getElementById('resume').files[0].name)) &&
    /Cover_Letter\.pdf/.test(await f.evaluate(() => document.getElementById('cover_letter').files[0]?.name || '')),
  'CV and letter files are attached'
);
ok(/harpreet-example/.test(await v('#q1')), 'LinkedIn link is filled');
ok(
  !(await v('#q2')) &&
    !(await v('#q3')) &&
    !(await f.evaluate(() => [...document.querySelectorAll('[name=q4]')].some(x => x.checked))) &&
    !(await f.evaluate(() => document.querySelector('[name=agree]').checked)),
  'questions, salary, work permit and consent are left to the person'
);
ok(!(await v('#hp')), 'the hidden trap field stays empty');
ok(W.posts.length === 0, 'the app did not submit anything');
const listed = await f.evaluate(
  () => [...document.documentElement.children].find(c => c.shadowRoot)?.shadowRoot.querySelector('section').innerText || ''
);
ok(
  /Which boards have you taught/.test(listed) && !/Cambridge/.test(listed) && /willing to relocate/.test(listed),
  'tick boxes are listed as one question, and the hidden helper box is not listed',
  listed
);
ok(!(await v('#ghost')), 'the hidden helper box of a list stays empty');
await f.check('#c1');
await f.check('#c3');
await f.locator('#relo').click();
await f.getByRole('option', { name: 'Yes' }).click();
await f.fill('#q2', 'I like the CBSE approach of the school.');
await f.fill('#q3', '60000');
await f.check('[name=q4][value="1"]');
await f.selectOption('#q5', 'Friend');
await f.fill('#q6', 'Classes 9 to 12');
await f.check('[name=agree]');
await f.waitForTimeout(900);
await f.screenshot({ path: '/tmp/shots/21-form-ready.png' });
await f.getByRole('button', { name: 'Submit application' }).click();
await f.waitForSelector('text=Thank you for applying');
await until(async () => (await apps()).find(a => a.jobId === 'g1')?.state === 'confirmed', 12000);
const g = (await apps()).find(a => a.jobId === 'g1');
ok(g.state === 'confirmed' && /Thank you/.test(g.proof?.text || ''), 'the thank-you page is saved as proof', g);
ok(
  W.posts.length === 1 && /%PDF-/.test(W.posts[0]) && /name="first_name"\r\n\r\nHarpreet/.test(W.posts[0]),
  'the site received the details and the PDF'
);
await f.waitForTimeout(600);
const ans = await db(async d => (await d.all('kv')).find(x => x.k === 'answers')?.v || {});
ok(
  Object.values(ans).some(a => a.a === 'Classes 9 to 12') &&
    Object.values(ans).some(a => /boards/.test(a.q) && a.a === 'CBSE | Cambridge') &&
    Object.values(ans).some(a => /relocate/.test(a.q) && a.a === 'Yes') &&
    Object.keys(ans).length === 3,
  'an ordinary answer is remembered; pay, "why us" and "how did you hear" are not',
  ans
);
await f.screenshot({ path: '/tmp/shots/22-form-done.png' });
// next form in the queue, shaped like Lever
const r = await w.swRun(async () => {
  const q = await chrome.storage.session.get('forms');
  return q;
});
const [f2] = await Promise.all([
  ctx.waitForEvent('page'),
  app.evaluate(async () => {
    const a = await new Promise(r => {
      const q = indexedDB.open('apply-saathi', 1);
      q.onsuccess = () => {
        const t = q.result.transaction('apps').objectStore('apps').getAll();
        t.onsuccess = () => {
          q.result.close();
          r(t.result.find(x => x.jobId === 'l1'));
        };
      };
    });
    return chrome.runtime.sendMessage({ t: 'openForm', app: a.id });
  })
]);
await f2.waitForURL(/^https/);
await f2.waitForLoadState();
await until(() => f2.evaluate(() => !!document.querySelector('[name=resume]')?.files?.length), 15000);
await f2.waitForTimeout(900);
const L = await f2.evaluate(() =>
  Object.fromEntries(
    [...document.querySelectorAll('input[name]:not([type=radio]):not([type=file]),textarea')].map(e => [e.name, e.value])
  )
);
ok(
  L.name === 'Harpreet Example' &&
    L.email === 'harpreet@example.com' &&
    L.org === 'Example International School' &&
    /Mohali/.test(L.location) &&
    /linkedin/.test(L['urls[LinkedIn]']),
  'a Lever-style form is filled',
  L
);
ok(
  L['cards[1][field1]'] === '' && !(await f2.evaluate(() => [...document.querySelectorAll('[type=radio]')].some(x => x.checked))),
  'its extra questions wait for the person'
);
ok(/Dear Hiring Team/.test(L.comments), 'the letter goes into the cover letter box', L.comments?.slice(0, 60));
await f2.screenshot({ path: '/tmp/shots/23-lever.png' });
// old-style school form in a table, with a password box
const open = async id => {
  await go('today');
  await go(`openings/job/${id}`);
  await app.waitForTimeout(300);
  await app.getByRole('button', { name: /^(Form bharo|Files ke saath site kholo)$/ }).click();
  await app.waitForSelector('.result', { timeout: 30000 });
  const [p] = await Promise.all([ctx.waitForEvent('page'), app.getByRole('button', { name: '1 form bhar kar kholo' }).click()]);
  await p.waitForURL(/^https/);
  await p.waitForLoadState();
  await p.waitForTimeout(2200);
  return p;
};
const f3 = await open('s1');
const S = await f3.evaluate(() =>
  Object.fromEntries(
    [...document.querySelectorAll('input[name],select')].map(e => [e.name, e.type === 'file' ? e.files.length : e.value])
  )
);
ok(
  S.txtName === 'Harpreet Example' &&
    S.txtEmail === 'harpreet@example.com' &&
    /9800000002/.test(S.txtMobile) &&
    S.txtCity === 'Mohali' &&
    /M\.Sc/.test(S.txtQual) &&
    S.exp === 'More than 10 years' &&
    S.cv === 1,
  'an old school form in a table is filled',
  S
);
ok(!S.pw && !S.txtFather && !S.dob && !S.sal, 'password, father\u2019s name, birth date and salary stay empty', S);
await f3.fill('[name=txtFather]', 'X');
await f3.locator('[type=submit]').click();
await until(async () => (await apps()).find(a => a.jobId === 's1')?.state === 'confirmed', 12000);
ok((await apps()).find(a => a.jobId === 's1').state === 'confirmed', 'its confirmation is read too');
// form inside a frame of another site
const f4 = await open('e1');
const fr = f4.frames().find(x => /greenhouse/.test(x.url()));
await until(() => fr.evaluate(() => !!document.getElementById('resume')?.files?.length), 15000);
ok(
  (await fr.evaluate(() => document.getElementById('email').value)) === 'harpreet@example.com',
  'a form inside another site\u2019s frame is filled'
);
await f4.screenshot({ path: '/tmp/shots/24-frame.png' });
// closed site: files download, page opened, never touched
await go('today');
await go('openings/job/n1');
await app.waitForTimeout(300);
const dls = [];
app.on('download', d => dls.push(d.suggestedFilename()));
await app.getByRole('button', { name: 'Files ke saath site kholo' }).click();
await app.waitForSelector('.result', { timeout: 30000 });
const [f5] = await Promise.all([
  ctx.waitForEvent('page'),
  app.getByRole('button', { name: 'Site kholo, files download hongi' }).click()
]);
await f5.waitForURL(/naukri/);
await f5.waitForTimeout(1800);
ok(
  !(await f5.evaluate(() => [...document.documentElement.children].some(c => c.tagName === 'DIV'))),
  'nothing is added to a Naukri page'
);
ok(
  (await apps()).find(a => a.jobId === 'n1').route === 'manual' && dls.length === 2,
  'the CV and letter are downloaded for the person to upload there',
  dls
);
// a link that jumps to a site the person did not choose
await db(async d => {
  await d.put('files', {
    id: 'd1',
    name: 'BEd degree.pdf',
    type: 'application/pdf',
    blob: new Blob(['%PDF-1.4 degree']),
    size: 15,
    at: '',
    kind: 'doc'
  });
});
const f6 = await open('r1');
const U = () =>
  f6.evaluate(() => [...document.querySelectorAll('input')].map(i => (i.type === 'file' ? i.files.length : i.value)).join('|'));
ok(/unknownsite/.test(f6.url()) && (await U()) === '|||0|0', 'on a site the person did not choose, nothing is filled', await U());
await f6.screenshot({ path: '/tmp/shots/25-ask.png' });
await f6.getByRole('button', { name: 'Haan, yahan bharo' }).click();
await until(async () => /Harpreet/.test(await U()), 8000);
await f6.waitForTimeout(600);
ok(/^Harpreet Example\|harpreet@example\.com\|\+919800000002\|1\|0$/.test(await U()), 'it is filled only after a yes', await U());
await f6.getByLabel('Mere documents').selectOption('d1');
await f6.waitForTimeout(700);
ok(
  (await f6.evaluate(() => document.querySelector('[name=degree_file]').files[0]?.name)) === 'BEd degree.pdf',
  'a certificate can be attached from My documents'
);
const f7 = await open('w1');
const ad = f7.frames().find(x => /tracker/.test(x.url()));
ok(
  /Harpreet/.test(await f7.evaluate(() => document.querySelector('[name=name]').value)) &&
    (await ad.evaluate(() => document.querySelector('[name=name]').value)) === '',
  'an advert frame inside the page gets nothing'
);
ok(!w.errs.length, 'no script errors', w.errs);
await w.stop();
done();
