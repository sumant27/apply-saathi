// Everything around the main path: the toolbar window, right-click, old and scanned files, photo, second CV, sending without Gmail, undo from a notification, filling a page by hand, print
import { start, ok, done, until, W } from './world.mjs';
import { SAMPLES } from '../../src/core/profile.js';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
const w = await start();
const { app, go, db, ctx, id } = w;
const kv = k => db(async (d, k) => (await d.all('kv')).find(x => x.k === k)?.v, k);
const jobs = () => db(async d => d.all('jobs'));
const apps = () => db(async d => d.all('apps'));
const files = () => db(async d => (await d.all('files')).map(({ blob, ...f }) => f));
const appTabs = () => ctx.pages().filter(p => p.url().includes('/app.html')).length;

// --- files that cannot be read, and a scanned CV ---
await go('cv');
await app.setInputFiles('[data-t=cvfile]', 'tests/fixtures/old.doc');
await app.waitForSelector('[role=alert]');
ok(
  /\.docx ya PDF save karo/.test(await app.locator('[role=alert]').innerText()),
  'an old .doc file gets a clear way forward',
  await app.locator('[role=alert]').innerText()
);
await app.setInputFiles('[data-t=cvfile]', 'tests/fixtures/scanned.pdf');
await until(async () => (await kv('profile'))?.experience?.length > 0, 90000);
await app.waitForTimeout(600);
let p = await kv('profile');
ok(
  /Harpreet/i.test(p?.name || '') && p.experience.length >= 1 && /harpreet@example\.com/i.test(p.email),
  'a scanned CV is read on this computer',
  p && { name: p.name, email: p.email, jobs: p.experience.map(e => [e.title, e.company]) }
);
ok(p.unchecked.length > 3, 'and every part of it waits for a check');

// --- photo, second CV ---
const P = structuredClone(SAMPLES.seniorTeacher);
await go('today');
await app.waitForTimeout(500);
await db(async (d, P) => {
  await d.put('kv', { k: 'profile', v: P });
}, P);
await app.waitForTimeout(500);
await go('cv');
await app.waitForSelector('.sheets canvas', { timeout: 30000 });
await app.getByRole('tab', { name: 'Look' }).click();
const [fc] = await Promise.all([app.waitForEvent('filechooser'), app.getByRole('button', { name: 'Photo daalo' }).click()]);
await fc.setFiles('tests/fixtures/photo.jpg');
await until(async () => (await kv('cvs'))?.[0]?.photo, 8000);
await app.waitForTimeout(2200);
const dl = async name => {
  const [x] = await Promise.all([app.waitForEvent('download', { timeout: 30000 }), app.getByRole('button', { name }).click()]);
  const f = `/tmp/shots/f-${x.suggestedFilename()}`;
  await x.saveAs(f);
  await app.waitForTimeout(700);
  return f;
};
const pdf = await dl('PDF download'),
  word = await dl('Word download');
ok(/jpeg|image/.test(execFileSync('pdfimages', ['-list', pdf]).toString()), 'the photo is in the PDF');
const z = await JSZip.loadAsync(readFileSync(word));
ok(
  Object.keys(z.files).some(f => /^word\/media\/.+/.test(f)),
  'and in the Word file'
);
await app.screenshot({ path: '/tmp/shots/50-photo.png' });
await app.getByRole('button', { name: 'Ek aur CV banao' }).click();
await app.getByLabel('Is CV ka naam').fill('Canada CV');
await app.getByLabel('Is CV ki job line').fill('Mathematics Teacher');
await app.getByLabel('Paper').selectOption('LETTER');
await app.waitForTimeout(1800);
let cvs = await kv('cvs');
ok(
  cvs.length === 2 && cvs[1].name === 'Canada CV' && cvs[1].paper === 'LETTER' && cvs[0].paper === 'A4',
  'a second CV keeps its own name, line and paper',
  cvs.map(c => [c.name, c.paper, c.headline])
);
await app.getByRole('button', { name: 'Yeh CV hatao' }).click();
await app.waitForTimeout(600);
ok((await kv('cvs')).length === 1, 'it can be removed again');

// --- right click and the toolbar window ---
const click = (info, tab = {}) =>
  w.swRun(`chrome.contextMenus.onClicked.dispatch(${JSON.stringify(info)}, ${JSON.stringify(tab)})`);
await go('today');
await click({
  menuItemId: 'sel',
  selectionText: 'Hiring: Accountant at Verma Traders, Mohali. 2 years Tally. Send CV to hr@vermatraders.in',
  pageUrl: 'https://news.example.in/jobs'
});
await app.waitForSelector('dialog', { timeout: 8000 });
await until(async () => (await app.getByRole('textbox', { name: 'Isme email' }).count()) > 0, 8000);
ok(
  (await app.getByRole('textbox', { name: 'Isme email' }).first().inputValue()) === 'hr@vermatraders.in' && appTabs() === 1,
  'right click on selected text opens it as a job in the same app tab',
  [appTabs()]
);
await app.getByRole('button', { name: 'Save karo' }).click();
await app.waitForTimeout(500);
await go('today');
await click({ menuItemId: 'link', linkUrl: 'https://www.goodfirm.ca/jobs/1', pageUrl: 'https://www.google.com/search' });
await until(async () => (await app.getByLabel('Company ya school').count()) > 0, 15000);
ok(/Good Firm/.test(await app.getByLabel('Company ya school').first().inputValue()), 'right click on a link reads that job');
await app.keyboard.press('Escape');
await go('today');
await click({ menuItemId: 'page', pageUrl: 'https://www.linkedin.com/jobs/view/1' });
await until(async () => /LinkedIn/.test(await app.locator('dialog').innerText()), 8000);
ok(
  !W.hits.some(h => /linkedin/.test(h)),
  'on LinkedIn it only explains copy and paste, and opens nothing',
  await app.locator('dialog').innerText()
);
await app.keyboard.press('Escape');
// the toolbar window, over a job page. The real one cannot be driven by the test browser, so it is opened once for real
// and then the same page is used in a tab that is told which page it stands over.
const site = await ctx.newPage();
await site.goto('https://www.goodfirm.ca/jobs/1');
await site.bringToFront();
const real = await w.swRun(async () => {
  await chrome.action.openPopup().catch(() => {});
  await new Promise(r => setTimeout(r, 900));
  return (await chrome.runtime.getContexts({ contextTypes: ['POPUP'] })).length;
});
ok(real === 1, 'the toolbar window opens over a page', real);
await site.mouse.click(5, 5);
const over = async url => {
  const t = await w.swRun(`chrome.tabs.query({}).then(l => l.find(t => t.url?.startsWith(${JSON.stringify(url)})))`);
  const pop = await ctx.newPage();
  await pop.addInitScript(t => {
    const q = chrome.tabs.query.bind(chrome.tabs);
    chrome.tabs.query = async o => (o.active ? [t] : q(o));
    window.close = () => {};
  }, t);
  await pop.setViewportSize({ width: 340, height: 460 });
  await pop.goto(`chrome-extension://${id}/popup.html`);
  await pop.waitForSelector('.pop');
  return pop;
};
let pop = await over('https://www.goodfirm.ca');
await pop.getByRole('button', { name: 'Yeh page job mein daalo' }).click();
await until(async () => (await app.getByLabel('Company ya school').count()) > 0, 10000);
ok(
  /Good Firm/.test(await app.getByLabel('Company ya school').first().inputValue()) && appTabs() === 1,
  'the page under it is brought into the app'
);
await app.getByRole('button', { name: 'Save karo' }).click();
await app.waitForTimeout(500);
ok(
  (await jobs()).some(j => /Good Firm/.test(j.company) && j.emails[0]?.email === 'jobs@goodfirm.ca' && !j.emails[0].side),
  'with the address the advert asks CVs for',
  (await jobs()).map(j => [j.company, j.emails])
);
await pop.close();
await go('today');
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
pop = await over('https://www.goodfirm.ca');
await pop.bringToFront();
await pop.evaluate(() =>
  navigator.clipboard.writeText('Receptionist needed, Sky Dental Clinic, Panchkula. MS Office. CV: hr@skydental.in')
);
await pop.getByRole('button', { name: 'Jo copy kiya hai woh daalo' }).click();
await until(async () => (await app.getByRole('textbox', { name: 'Isme email' }).count()) > 0, 10000);
ok(
  (await app.getByRole('textbox', { name: 'Isme email' }).first().inputValue()) === 'hr@skydental.in',
  'what was copied is added with one press'
);
await pop.close();
await app.bringToFront();
await app.keyboard.press('Escape');
// --- filling a page by hand, twice in the same tab ---
const school = await ctx.newPage();
await school.goto('https://www.sunriseschool.in/apply');
const tabId = await w.swRun(async () => (await chrome.tabs.query({ url: 'https://www.sunriseschool.in/*' }))[0].id);
const fill = () =>
  app.evaluate(t => chrome.runtime.sendMessage({ t: 'fillTab', tab: t, url: 'https://www.sunriseschool.in/apply' }), tabId);
await app.waitForTimeout(300);
await fill();
await until(() => school.evaluate(() => document.querySelector('[name=txtName]').value), 10000);
ok(
  (await school.evaluate(() => document.querySelector('[name=txtName]').value)) === 'Harpreet Example' &&
    (await school.evaluate(() => document.querySelector('[name=cv]').files.length)) === 1,
  'a page opened by the person is filled on request, with the main CV'
);
await school.fill('[name=txtFather]', 'X');
await school.locator('[type=submit]').click();
await school.waitForLoadState();
await school.waitForTimeout(1500);
await school.goto('https://www.sunriseschool.in/apply');
await school.waitForTimeout(800);
ok((await school.evaluate(() => document.querySelector('[name=txtName]').value)) === '', 'after that the page is left alone');
await fill();
await until(() => school.evaluate(() => document.querySelector('[name=txtName]').value), 10000);
ok(
  (await school.evaluate(() => document.querySelector('[name=txtName]').value)) === 'Harpreet Example',
  'until the person asks again'
);

// --- sending without a connected Gmail ---
await app.bringToFront();
await go('send/pattern');
await app.getByRole('button', { name: 'Yeh pattern OK hai' }).click();
await app.waitForTimeout(400);
const acc = (await jobs()).find(j => /Verma/.test(j.company));
await go(`openings/job/${acc.id}`);
await app.getByRole('button', { name: 'Email se apply karo' }).click();
await app.waitForSelector('.result', { timeout: 40000 });
await app.keyboard.press('Escape');
let a = (await apps())[0];
await go(`send/${a.id}`);
await app.waitForSelector('dialog');
const got = [];
app.on('download', x => got.push(x.suggestedFilename()));
const [gm] = await Promise.all([
  ctx.waitForEvent('page'),
  app.getByRole('button', { name: 'Gmail mein files ke saath kholo' }).click()
]);
await gm.waitForURL(/mail\.google\.com/, { timeout: 10000 });
await app.waitForTimeout(900);
const q = new URL(gm.url()).searchParams;
ok(
  q.get('to') === 'hr@vermatraders.in' && /Accountant/.test(q.get('su')) && /Dear Hiring Team/.test(q.get('body')),
  'without a connected Gmail the written email opens in Gmail',
  [q.get('to'), q.get('su')]
);
ok(got.length === 2 && got.every(x => /\.pdf$/.test(x)), 'and the CV and letter are saved to attach', got);
await app.bringToFront();
await app.keyboard.press('Escape');
await go('send');
await app.waitForTimeout(400);
await app.getByRole('button', { name: 'Maine bhej diya' }).click();
await app.waitForTimeout(400);
ok(
  (await apps())[0].state === 'submitted',
  'the person marks it as sent themselves, it is never called sent by the app',
  (await apps())[0].state
);
// letter in Word
await go(`send/${a.id}`);
await app.waitForSelector('dialog .files li');
const [lw] = await Promise.all([app.waitForEvent('download'), app.getByRole('button', { name: 'Word mein' }).click()]);
await lw.saveAs('/tmp/shots/f-letter.docx');
const lx = await (await JSZip.loadAsync(readFileSync('/tmp/shots/f-letter.docx'))).file('word/document.xml').async('string');
ok(
  /\.docx$/.test(lw.suggestedFilename()) && /Dear Hiring Team/.test(lx) && !/<w:drawing/.test(lx),
  'the letter is also available as a real Word file',
  lw.suggestedFilename()
);
await app.keyboard.press('Escape');

// --- undo from a notification ---
await db(async d => {
  const s = (await d.all('kv')).find(x => x.k === 'settings');
  s.v.rules = { ...s.v.rules, practice: false, hours: false, auto: true, autoConsentAt: 'x', autoScore: 10 };
  s.v.google = { clientId: '123456789012-abcdefghijkl0123456789.apps.googleusercontent.com', email: 'me.test@gmail.com' };
  await d.put('kv', s);
  await d.put('kv', { k: 'reviewed', v: 5 });
  await d.put('jobs', {
    id: 'n1',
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
await w.swRun(() => asTest.autopilot(['n1']));
await app.waitForTimeout(500);
a = (await apps()).find(x => x.jobId === 'n1');
ok(a?.state === 'queued', 'autopilot has queued one', [a?.state, a?.ask, a?.stop]);
await w.swRun(`chrome.notifications.onButtonClicked.dispatch('auto-${a.id}', 0)`);
await until(async () => (await apps()).find(x => x.jobId === 'n1').state === 'needOk', 6000);
ok((await apps()).find(x => x.jobId === 'n1').state === 'needOk' && !W.mails.length, 'Undo on the notification takes it back');
await until(() => app.evaluate(() => location.hash === '#send'), 5000);
ok((await app.evaluate(() => location.hash)) === '#send' && appTabs() === 1, 'and shows it in the open app tab', [
  await app.evaluate(() => location.hash),
  appTabs()
]);

// --- interview sheet on paper ---
await go(`track/${(await apps())[0].id}`);
await app.waitForSelector('dialog .print');
await app.emulateMedia({ media: 'print' });
await app.waitForTimeout(300);
await app.screenshot({ path: '/tmp/shots/51-print.png', fullPage: true });
const seen = await app.evaluate(() => ({
  nav: getComputedStyle(document.querySelector('nav')).display,
  btn: getComputedStyle(document.querySelector('dialog footer')).display,
  sheet: document.querySelector('.print').scrollHeight,
  top: document.querySelector('.print').getBoundingClientRect().top
}));
ok(
  seen.nav === 'none' && seen.btn === 'none' && seen.sheet > 300 && seen.top < 40,
  'printing shows only the interview sheet',
  seen
);
await app.emulateMedia({ media: null });
await app.keyboard.press('Escape');

// --- no internet: nothing is marked as looked at ---
await db(async d => {
  const s = (await d.all('kv')).find(x => x.k === 'settings');
  s.v.watch = [
    { ats: 'greenhouse', token: 'exampleheights', company: 'Example Heights' },
    { ats: 'greenhouse', token: 'nosuchboard', company: 'Gone Ltd' }
  ];
  s.v.rules.auto = false;
  await d.put('kv', s);
});
await w.swRun(() => {
  Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true });
  globalThis.realFetch = fetch;
  globalThis.fetch = u => (/^https:/.test(String(u?.url || u)) ? Promise.reject(new TypeError('Failed to fetch')) : realFetch(u));
});
let r = await w.swRun(() => asTest.daily());
ok(r.offline && !(await kv('settings')).watch[0].lookedAt, 'without internet the daily look is only postponed', r);
await w.swRun(() => {
  Object.defineProperty(navigator, 'onLine', { get: () => true, configurable: true });
  globalThis.fetch = realFetch;
});
r = await w.swRun(() => asTest.daily());
let s = await kv('settings');
ok(
  r.added === 3 && s.watch[0].count === 3 && !s.watch[0].error && s.watch[1].error === 'gone',
  'when it is back every company is looked at, and a missing one does not stop the others',
  [r, s.watch]
);
ok(
  (await w.swRun(() => asTest.daily())).added === 0 && (await kv('settings')).watch[0].lookedAt === s.watch[0].lookedAt,
  'and not again on the same day'
);
ok(!w.errs.length, 'no script errors', w.errs);
await w.stop();
done();
