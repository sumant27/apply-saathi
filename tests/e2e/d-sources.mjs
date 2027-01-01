// Screenshots, company site search, Hunter, group sheet, Gemini, autopilot, backup, popup
import { start, ok, done, until, W } from './world.mjs';
import { SAMPLES } from '../../src/core/profile.js';
const w = await start();
const { app, go, db, ctx, id } = w;
const P = structuredClone(SAMPLES.seniorTeacher);
const jobs = () => db(async d => d.all('jobs')),
  apps = () => db(async d => d.all('apps')),
  kv = k => db(async (d, k) => (await d.all('kv')).find(x => x.k === k)?.v, k);
await db(async (d, P) => {
  await d.put('kv', { k: 'profile', v: P });
  await d.put('kv', { k: 'reviewed', v: 5 });
  await d.put('kv', {
    k: 'settings',
    v: {
      rules: { practice: false, hours: false },
      google: { clientId: '123456789012-abcdefghijkl0123456789.apps.googleusercontent.com', email: 'me.test@gmail.com' },
      keys: { hunter: 'good', gemini: 'gkey' },
      sheet: 'https://docs.google.com/spreadsheets/d/e/2PACX-abc/pub?output=csv'
    }
  });
}, P);
await app.waitForTimeout(300);
await go('openings/add');
await app.setInputFiles('[data-t=pic]', 'tests/fixtures/reel.png');
await app.waitForSelector('.shot', { timeout: 60000 });
await until(async () => (await app.getByLabel('Post', { exact: true }).count()) > 0, 40000);
await w.shot('30-reel');
const em = await app.getByRole('textbox', { name: 'Isme email' }).inputValue();
ok(em === 'careers@brightkids.in', 'the address is read from a reel screenshot, on this computer', em);
ok(
  /Primary Teacher/.test(await app.getByLabel('Post', { exact: true }).inputValue()),
  'and the post',
  await app.getByLabel('Post', { exact: true }).inputValue()
);
ok(
  /Bright Kids School/.test(await app.getByLabel('Company ya school').inputValue()),
  'and the school',
  await app.getByLabel('Company ya school').inputValue()
);
await app.locator('select').last().selectOption('instagram');
await app.getByRole('button', { name: 'Save karo' }).click();
await app.waitForTimeout(500);
let j = (await jobs())[0];
ok(j.emails[0].checked !== true && j.source === 'shot', 'an address the person did not compare stays unconfirmed');
await app.getByRole('button', { name: 'Email se apply karo' }).click();
await app.waitForSelector('.result', { timeout: 40000 });
let a = (await apps())[0];
ok(
  a.ask.includes('checkAddress') && /which I saw on Instagram/.test(a.body),
  'so that email waits, and the letter says where it was seen',
  [a.ask, a.body.slice(0, 200)]
);
await app.keyboard.press('Escape');
await go('today');
await go('openings/add');
await app.setInputFiles('[data-t=pic]', 'tests/fixtures/paper.jpg');
await until(async () => (await app.getByRole('textbox', { name: 'Isme email' }).count()) >= 2, 40000);
const two = [];
for (const x of await app.getByRole('textbox', { name: 'Isme email' }).all()) two.push(await x.inputValue());
ok(
  two.includes('principal@greenvalleyambala.com') && two.includes('hr@vermasteel.in'),
  'a newspaper cutting gives two separate jobs',
  two
);
await app.keyboard.press('Escape');
await go('today');
await go('openings/add');
await app.setInputFiles('[data-t=pic]', 'tests/fixtures/small.jpg');
await until(async () => (await app.getByRole('textbox', { name: 'Isme email' }).count()) > 0, 30000);
console.log(
  '     small blurry screenshot gives:',
  await app
    .getByRole('textbox', { name: 'Isme email' })
    .first()
    .inputValue()
    .catch(() => 'nothing')
);
await app.keyboard.press('Escape');
// one post with several openings, written in the decorative letters of LinkedIn and WhatsApp
await go('today');
await go('openings/add');
await app.fill(
  '[data-t=text]',
  '*\u{1d5e2}\u{1d5e3}\u{1d5d8}\u{1d5e1} \u{1d5e3}\u{1d5e2}\u{1d5e6}\u{1d5dc}\u{1d5e7}\u{1d5dc}\u{1d5e2}\u{1d5e1}\u{1d5e6}*\n\u2705 SEO Executive (1+ yrs)\n\u2705 PGT Maths (5+ yrs)\n\u2705 Driver\n\u{1f4cd} Mohali (Onsite)\n\u{1f4e9} careers@webnauts.in'
);
await app.getByRole('button', { name: 'Yeh text lo' }).click();
await app.waitForSelector('.chips .chip');
ok(
  (await app.locator('.chips .chip').allInnerTexts()).join() === 'SEO Executive,PGT Maths,Driver' &&
    (await app.getByLabel('Post', { exact: true }).inputValue()) === 'PGT Maths',
  'a post with several openings shows them all and marks the one nearest to the CV',
  await app.locator('.chips .chip').allInnerTexts()
);
await app.getByRole('button', { name: 'Driver', exact: true }).click();
await until(async () => (await app.getByLabel('Post', { exact: true }).inputValue()) === 'Driver', 3000);
ok(
  (await app.getByLabel('Post', { exact: true }).inputValue()) === 'Driver' &&
    (await app.getByRole('dialog').getByLabel('Sheher', { exact: true }).inputValue()) === 'Mohali',
  'another one can be picked with one press',
  [
    await app.getByLabel('Post', { exact: true }).inputValue(),
    await app.getByRole('dialog').getByLabel('Sheher', { exact: true }).inputValue()
  ]
);
await app.keyboard.press('Escape');
// company site search
await go('today');
await go('openings/add');
await app.fill(
  '[data-t=text]',
  'Position: TGT Maths\nCompany: ABC School\nLocation: Zirakpur\nCBSE, mentoring, lesson planning, 4 years experience'
);
await app.getByRole('button', { name: 'Yeh text lo' }).click();
await app.getByRole('button', { name: 'Save karo' }).click();
await app.waitForTimeout(500);
await app.getByRole('button', { name: 'Email dhoondho' }).click();
await app.waitForSelector('text=Kya yahi company hai?', { timeout: 15000 });
ok(true, 'the company website is suggested and must be confirmed');
const n0 = W.hits.length;
await app.getByRole('button', { name: 'Email dhoondho' }).click();
await app.waitForSelector('text=careers@abcschool.in', { timeout: 30000 });
await app.waitForTimeout(400);
j = (await jobs()).find(x => x.company === 'ABC School');
ok(
  j.emails[0].email === 'careers@abcschool.in' && j.emails[0].kind === 'site' && /careers$/.test(j.emails[0].url),
  'the hiring address is found on their own Careers page, with its source',
  j.emails
);
ok(!W.hits.slice(n0).some(h => /private/.test(h)), 'pages closed by robots.txt are not opened');
ok(!j.emails.some(e => /admissions/.test(e.email)), 'the admissions desk is not used');
await w.shot('31-emails');
await app.getByText('Address nikaalne ke aur tareeke').click();
await app.getByRole('button', { name: 'Hunter se poochho' }).click();
await until(async () => (await jobs()).find(x => x.company === 'ABC School').emails.some(e => e.kind === 'hunter'), 10000);
j = (await jobs()).find(x => x.company === 'ABC School');
ok(
  j.emails.some(e => e.email === 'hr@abcschool.in') && !j.emails.some(e => /guess/.test(e.email)),
  'Hunter adds only addresses it saw on a public page, not guesses'
);
// group sheet, daily work, autopilot
await go('send/pattern');
await app.getByRole('button', { name: 'Yeh pattern OK hai' }).click();
await app.waitForTimeout(300);
await db(async d => {
  const s = (await d.all('kv')).find(x => x.k === 'settings');
  s.v.rules = { ...s.v.rules, auto: true, autoConsentAt: '2027-01-01', autoScore: 20 };
  await d.put('kv', s);
  await d.put('jobs', {
    id: 'auto1',
    title: 'PGT Mathematics',
    company: 'Hill View School',
    city: 'Mohali',
    country: 'IN',
    text: 'CBSE Mathematics, assessment and grading, mentoring, lesson planning. 5 years experience. '.repeat(3),
    url: 'https://hillview.in/j',
    source: 'link',
    emails: [{ email: 'hr@hillview.in', fit: 120, kind: 'ad', url: 'https://hillview.in/j' }],
    signs: [],
    addedAt: new Date().toISOString()
  });
});
await w.swRun(() => asTest.daily(true));
await app.waitForTimeout(800);
ok(
  (await jobs()).some(x => x.company === 'Tricity Public School' && x.by === 'Aman') &&
    (await kv('friends')).some(f => f.company === 'Example Heights'),
  'the group sheet brings a job and a referral'
);
ok(
  (await apps()).some(x => x.job.company === 'Tricity Public School'),
  'autopilot prepares in the background',
  (await apps()).map(x => x.job.company)
);
const au = (await apps()).find(x => x.job.company === 'Tricity Public School');
ok(au.state === 'needOk' && !au.auto, 'but an address from a sheet still waits for the person', [au.state, au.ask]);
await w.swRun(() => asTest.autopilot(['auto1']));
await app.waitForTimeout(400);
const hv = (await apps()).find(x => x.jobId === 'auto1');
ok(
  hv?.auto && hv.state === 'queued' && hv.notBefore - Date.now() > 14 * 6e4,
  'autopilot queues a clean advert address and leaves 15 minutes to undo',
  [hv?.state, hv?.ask, hv?.stop]
);
await db(async d => {
  const s = (await d.all('kv')).find(x => x.k === 'settings');
  s.v.rules.auto = false;
  await d.put('kv', s);
  const a = (await d.all('apps')).find(x => x.jobId === 'auto1');
  a.notBefore = 0;
  await d.put('apps', a);
});
await w.swRun(() => asTest.runQueue());
ok(
  (await apps()).find(x => x.jobId === 'auto1').state === 'needOk' && !W.mails.length,
  'switching autopilot off holds back what it had queued'
);
// writing help
await go('cv');
await app.waitForTimeout(500);
await app.getByText('Aapke baare mein').click();
await app.getByRole('button', { name: 'Likhne mein madad karo' }).click();
await app.getByRole('button', { name: 'Gemini se likhwao' }).click();
await until(async () => /eleven/.test(await app.locator('dialog textarea').inputValue()), 15000);
ok(
  !/Harpreet|98000|Example International|Example University/i.test(W.aiAsked) && /\[EMPLOYER_1\]/.test(W.aiAsked),
  'no name, phone, employer or college goes to Gemini'
);
await app.fill('dialog textarea', 'Maths teacher with 25 years of experience and a PhD.');
await app.waitForTimeout(200);
ok(
  (await app.getByRole('button', { name: 'Yeh use karo' }).isDisabled()) &&
    /25/.test(await app.locator('dialog .bad').innerText()),
  'invented facts are refused'
);
await w.shot('32-ai');
await app.keyboard.press('Escape');
// backup and restore
await go('settings');
await app.getByRole('button', { name: 'Backup save karo' }).click();
await app.locator('dialog input[type=password]').fill('meri chai 42');
const [b] = await Promise.all([
  app.waitForEvent('download'),
  app.getByRole('button', { name: 'Save karo', exact: true }).click()
]);
await b.saveAs('/tmp/shots/x.asbackup');
const raw = (await import('node:fs')).readFileSync('/tmp/shots/x.asbackup').toString('latin1');
ok(!raw.includes('Harpreet') && !raw.includes('gkey'), 'the backup file is unreadable without the password');
const before = (await jobs()).length;
await app.waitForTimeout(300);
await app.getByRole('button', { name: 'Sab mita do' }).click();
await app.locator('dialog').getByRole('button', { name: 'Sab mita do' }).click();
await until(async () => (await jobs()).length === 0);
ok(!(await kv('profile')), 'delete everything leaves nothing');
await go('settings');
await app.waitForTimeout(400);
await app.setInputFiles('[data-t=backup]', '/tmp/shots/x.asbackup');
await app.locator('dialog input[type=password]').fill('galat password');
await app.getByRole('button', { name: 'Wapas lao', exact: true }).click();
await app.waitForSelector('text=Password galat hai', { timeout: 15000 });
ok(true, 'a wrong password is refused');
await app.locator('dialog input[type=password]').fill('meri chai 42');
await app.getByRole('button', { name: 'Wapas lao', exact: true }).click();
await until(async () => (await jobs()).length === before && (await kv('profile'))?.name, 15000);
ok((await jobs()).length === before && (await kv('profile'))?.name === 'Harpreet Example', 'the backup brings everything back');
const pop = await ctx.newPage();
await pop.setViewportSize({ width: 320, height: 420 });
await pop.goto(`chrome-extension://${id}/popup.html`);
await pop.waitForTimeout(500);
await pop.screenshot({ path: '/tmp/shots/33-popup.png' });
ok((await pop.getByRole('button').count()) >= 3, 'the small window opens');
await go('openings/companies');
await app.waitForTimeout(400);
await w.shot('34-companies');
await app.getByRole('button', { name: /^English$/ }).count();
await go('settings');
await app.getByRole('button', { name: 'English' }).click();
await app.waitForTimeout(400);
ok(
  /Settings/.test(await app.locator('h1').innerText()) && /Stop everything/.test(await app.locator('nav').innerText()),
  'the app switches to English'
);
await w.shot('35-english');
ok(!w.errs.length, 'no script errors', w.errs);
await w.stop();
done();
