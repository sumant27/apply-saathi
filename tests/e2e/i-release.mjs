// The very files people install: no test parts inside. Chrome's own permission question, one application by form and one by
// email, and the ZIP for friends unpacked and loaded in a second Chrome.
// Needs a 1400x950 screen: xvfb-run -a -s "-screen 0 1400x950x24" node tests/e2e/i-release.mjs
import { start, ok, done, until, W } from './world.mjs';
import { SAMPLES } from '../../src/core/profile.js';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, mkdirSync } from 'node:fs';
const CLIENT = '123456789012-abcdefghijkl0123456789.apps.googleusercontent.com';
const P = structuredClone(SAMPLES.seniorTeacher);
P.targetRoles = ['Mathematics Teacher'];
const click = (x, y) => execFileSync('python3', [new URL('../tools/xclick.py', import.meta.url).pathname, x, y].map(String));
const w = await start({ dir: 'dist' });
const { app, go, db, ctx } = w;
const apps = () => db(async d => d.all('apps')),
  web = () => app.evaluate(() => chrome.permissions.contains({ origins: ['https://*/*'] }));
const btn = (n, o = {}) => app.getByRole('button', { name: n, ...o });
const code = readFileSync('dist/app.js', 'utf8') + readFileSync('dist/sw.js', 'utf8') + readFileSync('dist/filler.js', 'utf8');
ok(!code.includes('asTest'), 'no test parts are in the release');
const man = JSON.parse(readFileSync('dist/manifest.json', 'utf8'));
ok(!man.host_permissions.some(h => /\/\/\*\/|<all/.test(h)), 'it does not ask for all websites at install', man.host_permissions);
ok(w.openedItself, 'the app opens by itself after install');
ok(!(await web()), 'company websites are closed until the person allows them');
await btn('Haan, allow karo').click();
await app.waitForTimeout(1200);
click(776, 270); // Deny
await app.waitForTimeout(700);
ok(!(await web()) && (await btn('Haan, allow karo').isVisible()), 'pressing Deny changes nothing and the step stays');
await btn('Haan, allow karo').click();
await app.waitForTimeout(1200);
click(863, 270); // Allow
ok(await until(web, 6000), 'pressing Allow in Chrome\u2019s own question opens company websites');
ok(await until(async () => !(await btn('Haan, allow karo').count()), 6000), 'and the step is ticked at once');

await db(
  async (d, P, c) => {
    await d.put('kv', { k: 'profile', v: P });
    await d.put('kv', { k: 'settings', v: { google: { clientId: c, email: '' }, rules: { hours: false } } });
  },
  P,
  CLIENT
);
await go('settings/gmail');
await btn('Gmail jodo').click();
ok(
  await app.waitForSelector('text=Juda hai: me.test@gmail.com', { timeout: 20000 }).then(
    () => true,
    () => false
  ),
  'Gmail connects'
);
await go('send/pattern');
await btn('Yeh pattern OK hai').click();
await app.waitForTimeout(400);

// A company's open list, then its form, filled
await go('openings/companies');
await app.getByLabel('Company ya school ka careers page ya website').fill('https://job-boards.greenhouse.io/exampleheights');
await btn('Jodo', { exact: true }).click();
ok(await until(async () => (await db(async d => d.all('jobs'))).length === 3, 15000), 'a company list comes in');
await go('openings');
await app.waitForTimeout(500);
await app.locator('.jobs li', { hasText: 'PGT Mathematics' }).locator('button.open').click();
await btn('Form bharo').click();
const [form] = await Promise.all([
  ctx.waitForEvent('page', { timeout: 60000 }),
  btn('1 form bhar kar kholo').click({ timeout: 50000 })
]);
ok(
  await until(async () => (await form.locator('#first_name').inputValue()) === 'Harpreet', 20000),
  'the release version fills the form'
);
ok(/harpreet@example\.com/.test(await form.locator('#email').inputValue()), 'with the right email');
await form.close();

// An email: practice first, then for real
await go('openings/add');
await app.fill(
  '[data-t=text]',
  'TGT Mathematics\nCompany: Sunrise Public School\nLocation: Zirakpur\nCBSE, lesson planning, 3-6 years\nSend CV to hr@sunriseschool.in'
);
await btn('Yeh text lo').click();
await app.getByRole('checkbox', { name: 'Spelling sahi hai' }).check();
await btn('Save karo').click();
await btn('Email se apply karo').click();
await btn(/1 email padh kar bhejo/).click({ timeout: 40000 });
await btn('Padh kar bhejo').first().click();
await btn('Abhi bhejo').click();
ok(await until(() => W.mails.length === 1, 90000), 'the practice email goes by the background worker itself');
ok(
  /^To: me\.test@gmail\.com/m.test(W.mails[0] || '') && /\[Practice\]/.test(W.mails[0] || ''),
  'to the person, not to the school'
);
await go('settings/rules');
await app.getByRole('checkbox', { name: /Practice mode/ }).uncheck();
await app.waitForTimeout(300);
await go('send');
await btn('Padh kar bhejo').first().click();
await btn('Abhi bhejo').click();
ok(await until(() => W.mails.length === 2, 90000), 'then the real one');
ok(/^To: hr@sunriseschool\.in/m.test(W.mails[1] || ''), 'to the school');
ok(await until(async () => (await apps()).some(a => a.state === 'sent'), 5000), 'and the tracker says sent');

// The copy for friends
await go('settings/admin');
await app.waitForTimeout(400);
await app.screenshot({ path: '/tmp/shots/i-admin.png', fullPage: true });
ok(
  (await app.locator('.addr code').allInnerTexts()).join(' ') ===
    `https://${w.id}.chromiumapp.org/ https://sumant27.github.io/apply-saathi/`,
  'both redirect addresses are shown',
  await app.locator('.addr code').allInnerTexts()
);
const [z] = await Promise.all([app.waitForEvent('download', { timeout: 60000 }), btn('Doston ke liye ZIP banao').click()]);
await z.saveAs('/tmp/shots/friends.zip');
ok(!w.errs.length, 'no errors', w.errs);
await w.stop();
rmSync('dist-friend', { recursive: true, force: true });
mkdirSync('dist-friend');
execFileSync('unzip', ['-q', '/tmp/shots/friends.zip', '-d', 'dist-friend']);
const conf = JSON.parse(readFileSync('dist-friend/Apply Saathi/config.json', 'utf8'));
ok(
  conf.clientId === CLIENT && conf.phone && conf.watch.length === 1 && !JSON.stringify(conf).includes('@'),
  'the friends ZIP carries the setup, nothing personal',
  conf
);
const f = await start({ dir: 'dist-friend/Apply Saathi' });
ok(f.id === w.id, 'it is the same app for Google, with the same ID');
ok(
  await until(async () => (await f.db(async d => d.all('kv'))).find(k => k.k === 'settings')?.v?.watch?.length === 1, 10000),
  'the company list arrives by itself'
);
await f.go('settings/gmail');
ok(await f.app.getByRole('button', { name: 'Gmail jodo' }).isVisible(), 'a friend only has to press "Gmail jodo"');
ok(
  !(await f.db(async d => d.all('apps'))).length && !(await f.db(async d => d.all('kv'))).find(k => k.k === 'profile'),
  'and starts with an empty app'
);
ok(!f.errs.length, 'no errors in the friend\u2019s copy', f.errs);
await f.stop();
rmSync('dist-friend', { recursive: true, force: true });
done();
