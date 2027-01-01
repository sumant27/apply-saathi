// Openings, one-press apply, Gmail queue, limits, doubtful sends, tracker, follow-up, autopilot
import { start, ok, done, until, W } from './world.mjs';
import { SAMPLES } from '../../src/core/profile.js';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const w = await start();
const { app, go, db } = w;
const P = structuredClone(SAMPLES.seniorTeacher);
P.targetRoles = ['Mathematics Teacher'];
const apps = () => db(async d => d.all('apps')),
  jobs = () => db(async d => d.all('jobs'));
const appOf = async co => (await apps()).find(a => a.job.company.includes(co) && a.kind !== 'follow');
const seed = (o = {}) =>
  db(
    async (d, P, o) => {
      await d.put('kv', { k: 'profile', v: P });
      await d.put('kv', {
        k: 'settings',
        v: {
          rules: { practice: false, hours: false, perDay: 20, ...o.rules },
          google: { clientId: '123456789012-abcdefghijkl0123456789.apps.googleusercontent.com', email: 'me.test@gmail.com' },
          keys: o.keys || {},
          ...o.s
        }
      });
    },
    P,
    o
  );
await seed();
await app.waitForTimeout(300);
await go('send/pattern');
await app.getByRole('button', { name: 'Yeh pattern OK hai' }).click();
await app.waitForTimeout(400);
const paste = async t => {
  await go('today');
  await go('openings/add');
  await app.fill('[data-t=text]', t);
  await app.getByRole('button', { name: 'Yeh text lo' }).click();
  await app.waitForTimeout(250);
};
// 1. careers page link of a company with an open job list
await go('openings/add');
await app.fill('[data-t=link]', 'https://job-boards.greenhouse.io/exampleheights');
await app.getByRole('button', { name: 'Padho', exact: true }).click();
await app.getByRole('button', { name: 'Ise roz dekho' }).click();
await until(async () => (await jobs()).length === 3);
ok((await jobs()).length === 3, 'a company job board brings all its openings');
await app.waitForTimeout(500);
// 2. page with an address in the advert, 3. pasted WhatsApp post
await go('openings/add');
await app.fill('[data-t=link]', 'https://www.goodfirm.ca/jobs/office');
await app.getByRole('button', { name: 'Padho', exact: true }).click();
await app.waitForSelector('text=Email in it, text=Isme email', { timeout: 100 }).catch(() => {});
await app.getByRole('button', { name: 'Save karo' }).click();
await until(async () => (await jobs()).length === 4);
ok(
  (await jobs()).some(j => j.emails?.[0]?.email === 'jobs@goodfirm.ca' && j.emails[0].kind === 'ad'),
  'a job page link is read with its email'
);
await paste(
  'Urgent requirement: TGT Mathematics\nCompany: Sunrise Public School\nLocation: Zirakpur\n3-6 years experience, CBSE, lesson planning\nSend CV to hr@sunriseschool.in'
);
await w.shot('10-add-text');
await app.getByRole('checkbox', { name: 'Spelling sahi hai' }).check();
await app.getByRole('button', { name: 'Save karo' }).click();
await until(async () => (await jobs()).length === 5);
await go('openings');
await app.waitForTimeout(700);
await w.shot('11-openings');
ok((await app.locator('.jobs li').count()) === 5, 'five openings are listed');
const first = await app.locator('.jobs li').first().innerText();
ok(/Mathematics/.test(first), 'the best match is on top', first);
await app.getByLabel('Apply kaise').selectOption('email');
await app.waitForTimeout(250);
ok((await app.locator('.jobs li').count()) === 2, 'filter by way of applying works');
await app.getByLabel('Apply kaise').selectOption('');
await app.waitForTimeout(200);
// 4. select everything and press once. First three emails wait to be read
await app.locator('.count input').check();
await app.getByRole('button', { name: '5 par apply karo' }).click();
await app.waitForSelector('text=Taiyaar', { timeout: 60000 });
await app.waitForSelector('.result', { timeout: 60000 });
await w.shot('12-apply-result');
let a = await apps();
ok(a.length === 5, 'one press prepares five applications', a.length);
ok(
  a.filter(x => x.route === 'email' && x.state === 'needOk' && x.ask.includes('firstThree')).length === 2,
  'the first emails wait to be read'
);
ok(
  a.every(x => x.exportOk && x.files.length === 3),
  'each has a checked PDF, Word file and letter'
);
ok(W.mails.length === 0, 'nothing was sent yet');
await app.keyboard.press('Escape');
await go('send');
await app.waitForTimeout(300);
await w.shot('13-send');
await app.getByRole('button', { name: 'Saare 2 padh kar bhejo' }).click();
for (let i = 0; i < 2; i++) {
  if (!i) await w.shot('14-read');
  await app.getByRole('button', { name: 'Yeh theek hai' }).click();
}
await app.getByRole('button', { name: 'Yeh 2 bhejo' }).click();
await until(async () => (await apps()).filter(x => x.state === 'queued').length === 2);
a = await apps();
ok(a.filter(x => x.state === 'queued').length === 2 && W.mails.length === 0, 'both wait 15 minutes before leaving');
await app.waitForTimeout(300);
await w.shot('15-line');
// undo, then send now
await app.locator('.env.air').first().getByRole('button', { name: 'Wapas lo' }).click();
await until(async () => (await apps()).filter(x => x.state === 'queued').length === 1);
ok(true, 'a queued email can be taken back');
await until(async () => (await app.locator('.env.air').count()) === 1);
await app.locator('.env.air').first().getByRole('button', { name: 'Abhi bhejo' }).click();
await until(() => W.mails.length === 1, 20000);
await app.waitForTimeout(500);
a = await apps();
const sent = a.find(x => x.state === 'sent');
if (
  !ok(
    !!sent && W.mails.length === 1,
    'the email goes out through Gmail',
    a.map(x => [x.job.company, x.route, x.state, x.waiting, x.rush, x.notBefore && x.notBefore - Date.now(), x.stop])
  )
) {
  console.log(W.hits.slice(-8), await w.swRun(() => asTest.runQueue()));
  await w.stop();
  process.exit(1);
}
writeFileSync('/tmp/shots/mail.eml', W.mails[0]);
const m = JSON.parse(
  execFileSync('python3', [
    '-I',
    '-c',
    `import email,json;from email import policy;m=email.message_from_bytes(open('/tmp/shots/mail.eml','rb').read(),policy=policy.default);print(json.dumps({'from':str(m['from']),'to':str(m['to']),'subject':str(m['subject']),'text':m.get_body().get_content(),'files':[[x.get_filename(),x.get_content_type(),x.get_content()[:5].decode('latin1')] for x in m.iter_attachments()]}))`
  ]).toString()
);
ok(
  m.from === 'Harpreet Example <me.test@gmail.com>' &&
    m.to === sent.to &&
    m.files.length === 2 &&
    m.files.every(f => f[2] === '%PDF-' && f[0].endsWith('.pdf')),
  'it carries the CV and the letter as PDF',
  m
);
ok(m.text.includes(sent.job.company) && m.subject.includes('Application for'), 'the text names the company');
// 5. pause between emails, duplicate protection, doubtful send
const other = a.find(x => x.route === 'email' && x.state !== 'sent');
await go(`send/${other.id}`);
await app.waitForTimeout(300);
await w.shot('16-letter');
W.gmail = 'drop';
await app.getByRole('button', { name: 'Abhi bhejo' }).click();
await app.waitForTimeout(1500);
ok((await apps()).find(x => x.id === other.id).state === 'queued', 'a second email waits for the pause between two emails');
await db(async (d, id) => {
  const a = (await d.all('apps')).find(x => x.id === id);
  a.sentAt = new Date(Date.now() - 36e5).toISOString();
  await d.put('apps', a);
}, sent.id);
await w.swRun(() => asTest.runQueue());
await app.waitForTimeout(600);
ok(
  (await apps()).find(x => x.id === other.id).state === 'unknown',
  'no answer from Google becomes "not sure", not "sent"',
  (await apps()).find(x => x.id === other.id)
);
const before = W.mails.length;
W.gmail = 'ok';
for (let i = 0; i < 3; i++) await w.swRun(() => asTest.runQueue());
ok(W.mails.length === before, 'a doubtful email is never repeated by itself');
await go('send');
await app.waitForTimeout(400);
await w.shot('17-unknown');
await app.getByRole('button', { name: 'Gaya tha' }).click();
await app.waitForTimeout(300);
ok((await apps()).find(x => x.id === other.id).state === 'sent', 'the person settles it');
await paste(
  'Position: TGT Mathematics\nCompany: Sunrise Public School Ltd\nLocation: Zirakpur\nEmail: principal@sunriseschool.in'
);
await app.getByRole('checkbox', { name: 'Spelling sahi hai' }).check();
await app.getByRole('button', { name: 'Save karo' }).click();
await app.waitForTimeout(500);
await app.getByRole('button', { name: 'Email se apply karo' }).click();
await app.waitForSelector('.result', { timeout: 30000 });
ok(
  (await apps()).some(x => x.stop?.includes('duplicate')),
  'the same job at the same company is caught'
);
await app.keyboard.press('Escape');
// 6. errors from Gmail
const fresh = async (co, mail) => {
  await paste(`Position: Mathematics Teacher\nCompany: ${co}\nLocation: Mohali\nCBSE mentoring\nEmail: ${mail}`);
  await app.getByRole('checkbox', { name: 'Spelling sahi hai' }).check();
  await app.getByRole('button', { name: 'Save karo' }).click();
  await app.waitForTimeout(400);
  await app.getByRole('button', { name: 'Email se apply karo' }).click();
  await app.waitForSelector('.result', { timeout: 30000 });
  await app.keyboard.press('Escape');
  return appOf(co);
};
const age = () =>
  db(async d => {
    for (const a of await d.all('apps'))
      if (a.sentAt) {
        a.sentAt = new Date(Date.now() - 36e5).toISOString();
        await d.put('apps', a);
      }
  });
let x = await fresh('Fourth School', 'hr@fourthschool.in');
ok(x.state === 'queued', 'after three read emails a clean one is queued by the press itself', x);
const sendNow = async id => {
  await age();
  await db(async (d, id) => {
    const a = (await d.all('apps')).find(x => x.id === id);
    a.notBefore = 0;
    a.rush = true;
    await d.put('apps', a);
  }, id);
  await w.swRun(() => asTest.runQueue());
  await app.waitForTimeout(400);
  return (await apps()).find(a => a.id === id);
};
W.gmail = '401once';
ok((await sendNow(x.id)).state === 'sent', 'an expired sign-in is renewed silently');
x = await fresh('Fifth School', 'hr@fifthschool.in');
W.gmail = '400';
x = await sendNow(x.id);
ok(x.state === 'failed', 'a refusal is shown as "did not go"', x.state);
W.gmail = '429';
x = await fresh('Sixth School', 'hr@sixthschool.in');
x = await sendNow(x.id);
ok(x.state === 'queued' && x.waiting === 'limit', 'a Gmail limit waits and tries later', x);
W.gmail = 'ok';
W.auth = 'expired';
await w.swRun(() => chrome.storage.session.clear());
x = await sendNow(x.id);
ok(x.state === 'queued' && x.waiting === 'signin', 'when Google wants a new sign-in, nothing is lost', x);
W.auth = 'ok';
const n0 = W.mails.length;
await app.getByRole('button', { name: 'Sab roko' }).click();
await app.waitForTimeout(300);
await sendNow(x.id);
ok(W.mails.length === n0, 'Stop everything really stops sending');
await app.getByRole('button', { name: 'Phir se shuru' }).click();
await app.waitForTimeout(300);
ok((await sendNow(x.id)).state === 'sent', 'and it starts again');
// 7. practice, daily limit
await seed({ rules: { practice: true } });
await go('send/pattern');
await app.getByRole('button', { name: 'Yeh pattern OK hai' }).click();
await app.waitForTimeout(300);
x = await fresh('Seventh School', 'hr@seventhschool.in');
x = await sendNow(x.id);
const last = W.mails.at(-1);
ok(
  /^To: me\.test@gmail\.com/m.test(last) && /\[Practice\]/.test(last) && x.state === 'needOk' && !x.sentAt,
  'practice mail goes only to the person',
  last.slice(0, 200)
);
await seed({ rules: { perDay: 2 } });
await go('send/pattern');
await app.getByRole('button', { name: 'Yeh pattern OK hai' }).click();
await app.waitForTimeout(300);
x = await fresh('Eighth School', 'hr@eighthschool.in');
const n1 = W.mails.length;
x = await sendNow(x.id);
ok(x.state === 'queued' && W.mails.length === n1, 'the daily limit holds');
// 8. tracker, outcome, interview sheet, follow-up
await go('track');
await app.waitForTimeout(400);
await app.locator('.trow select').first().selectOption('interview');
await app.waitForTimeout(300);
await w.shot('18-track');
await app.getByRole('button', { name: 'Interview taiyaari' }).first().click();
await app.waitForTimeout(300);
await w.shot('19-interview');
ok((await app.locator('.print li').count()) > 10, 'an interview sheet is made');
await app.keyboard.press('Escape');
await db(async d => {
  for (const a of await d.all('apps'))
    if (a.state === 'sent') {
      a.sentAt = new Date(Date.now() - 8 * 864e5).toISOString();
      await d.put('apps', a);
    }
});
await w.swRun(() => asTest.daily(true));
await app.waitForTimeout(600);
const fu = (await apps()).filter(a => a.kind === 'follow');
ok(
  fu.length >= 2 && fu.every(a => a.state === 'needOk'),
  'follow-ups are drafted after seven days and wait for an OK',
  fu.length
);
ok(!w.errs.length, 'no script errors', w.errs);
await w.stop();
done();
