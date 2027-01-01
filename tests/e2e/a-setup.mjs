// First run: import a CV, confirm, preview, download, Gmail, letter
import { start, ok, done, until, W } from './world.mjs';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const w = await start();
const { app, go, db } = w;
ok(w.openedItself, 'the app opens by itself after install');
ok(w.id === JSON.parse(await readFile('extension-key.json')).id, 'the extension ID is the fixed one');
await w.shot('01-today-empty');
ok((await app.locator('.steps li').count()) === 5, 'five setup steps are shown');
await go('cv');
await app.setInputFiles('[data-t=cvfile]', '/tmp/docs/clean-seniorTeacher.pdf');
await app.waitForSelector('.sheets canvas', { timeout: 30000 });
await app.waitForTimeout(700);
await w.shot('02-cv-imported');
const p = await db(async d => (await d.all('kv')).find(x => x.k === 'profile')?.v);
ok(p?.name === 'Harpreet Example' && p.experience.length === 2, 'CV is read from PDF', p);
ok(p.unchecked.length > 4, 'imported parts wait for confirmation');
ok((await db(async d => (await d.all('files')).filter(f => f.kind === 'original').length)) === 1, 'the original file is kept');
for (let i = 0; i < 12; i++) {
  const b = app.getByRole('button', { name: 'Yeh sahi hai' });
  if (!(await b.count())) break;
  await b.first().click();
  await app.waitForTimeout(220);
}
await app.waitForTimeout(600);
ok(
  (await db(async d => (await d.all('kv')).find(x => x.k === 'profile').v.unchecked.length)) === 0,
  'each part can be confirmed'
);
for (const [n, b] of [
  ['pdf', 'PDF download'],
  ['docx', 'Word download']
]) {
  const [dl] = await Promise.all([
    app.waitForEvent('download', { timeout: 30000 }),
    app.getByRole('button', { name: b }).click()
  ]);
  await dl.saveAs(`/tmp/shots/cv.${n}`);
  ok(dl.suggestedFilename() === `Harpreet_Example_CV.${n}`, `download ${n}`, dl.suggestedFilename());
  await app.waitForTimeout(900);
}
ok(/Mathematics/.test(execFileSync('pdftotext', ['/tmp/shots/cv.pdf', '-']).toString()), 'downloaded PDF has real text');
await app.getByRole('tab', { name: 'Look' }).click();
await app.locator('.style.s-executive').click();
await app.waitForTimeout(1500);
await w.shot('03-cv-style');
await app.getByRole('button', { name: 'Wapas lo', exact: true }).click();
await app.waitForTimeout(700);
ok(
  (await db(async d => (await d.all('kv')).find(x => x.k === 'cvs').v[0].template)) === 'classic',
  'undo brings the old style back'
);
await app.getByRole('tab', { name: 'Purane versions' }).click();
await app.waitForTimeout(400);
ok((await app.locator('.edit .line').count()) === 2, 'downloads are kept as versions', await app.locator('.edit').innerText());
await go('settings');
await app.waitForTimeout(200);
await app.getByRole('button', { name: 'Kholo', exact: true }).click();
await app.getByLabel('Client ID paste karo').fill('123456789012-abcdefghijkl0123456789.apps.googleusercontent.com');
await app.waitForTimeout(600);
await w.shot('04-settings');
await app.getByRole('button', { name: 'Gmail jodo' }).click();
await app.waitForSelector('text=Juda hai: me.test@gmail.com', { timeout: 20000 });
ok(true, 'Gmail connects through Google\u2019s page');
ok(
  W.lastAuth.scope === 'https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/userinfo.email',
  'only the send permission and the address are asked',
  W.lastAuth
);
const [z] = await Promise.all([
  app.waitForEvent('download', { timeout: 60000 }),
  app.getByRole('button', { name: 'Doston ke liye ZIP banao' }).click()
]);
await z.saveAs('/tmp/shots/friends.zip');
const ls = execFileSync('unzip', ['-l', '/tmp/shots/friends.zip']).toString();
const conf = JSON.parse(execFileSync('unzip', ['-p', '/tmp/shots/friends.zip', 'Apply Saathi/config.json']).toString());
ok(
  /manifest\.json/.test(ls) && conf.clientId.startsWith('123456789012') && !JSON.stringify(conf).includes('Harpreet'),
  'friends ZIP carries the setup and nothing personal',
  conf
);
await go('send/pattern');
await app.waitForTimeout(300);
await w.shot('05-pattern');
await app.getByRole('button', { name: 'Yeh pattern OK hai' }).click();
await app.waitForTimeout(500);
await go('today');
await app.waitForTimeout(500);
await w.shot('06-today');
ok(
  (await app.locator('.steps').count()) === 0,
  'setup is finished',
  await app
    .locator('.steps')
    .innerText()
    .catch(() => '')
);
ok(!w.errs.length, 'no script errors', w.errs);
await w.stop();
done();
