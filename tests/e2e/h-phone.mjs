// The phone page on a small simulated phone: CV, screenshots, sharing into the app, Google sign-in by going there and back,
// sending, the form helper, working without internet, joining with the laptop's data, and the friends' link
import { startPhone, PAGE, ok, done, until, W } from './world.mjs';
import { SAMPLES } from '../../src/core/profile.js';
import { readFileSync, statSync } from 'node:fs';
import { b64 } from '../../src/core/util.js';
const CLIENT = '123456789012-abcdefghijkl0123456789.apps.googleusercontent.com';
const P = structuredClone(SAMPLES.seniorTeacher);
P.targetRoles = ['Mathematics Teacher'];
const fx = f => new URL(`../fixtures/${f}`, import.meta.url).pathname;
const code = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const axe = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');

const w = await startPhone({ size: { width: 360, height: 760 } });
const { app, go, db } = w;
const apps = () => db(async d => d.all('apps')),
  jobs = () => db(async d => d.all('jobs'));
const btn = (n, o = {}) => app.getByRole('button', { name: n, ...o });
const words = () => app.evaluate(() => document.body.innerText);
const toast = t =>
  app.waitForSelector(`.toast:has-text("${t}")`, { timeout: 9000 }).then(
    () => true,
    () => false
  );

// 1. First visit
await app.goto(PAGE);
await app.waitForSelector('nav');
ok((await app.locator('.steps li').count()) === 5, 'first visit shows five steps');
ok(/Home screen par lagao/.test(await words()) && !/websites kholne do/.test(await words()), 'the steps are the phone ones');
ok(await until(() => app.evaluate(async () => !!(await navigator.serviceWorker.ready).active)), 'the offline copy is installed');
const man = await app.evaluate(async () => (await fetch('manifest.webmanifest')).json());
ok(man.share_target.action === 'share' && man.icons.length === 3, 'the page can be installed and shared to');

// 2. The friends' link brings the group's settings
await app.goto('about:blank');
await app.goto(
  `${PAGE}#setup/${code({
    c: CLIENT,
    s: 'https://docs.google.com/spreadsheets/d/e/x/pub?output=csv',
    w: [
      ['greenhouse', 'exampleheights', 'Example Heights', 0],
      ['evil', 'x', 'x', 0]
    ]
  })}`
);
await app.waitForSelector('nav');
ok(await toast('Group ki settings lag gayi'), 'the friends link is accepted');
const set = (await db(async d => d.all('kv'))).find(k => k.k === 'settings').v;
ok(
  set.google.clientId === CLIENT && set.watch.length === 1 && /docs\.google/.test(set.sheet),
  'it carries the Gmail setup, sheet and companies, and drops what it does not know',
  set.watch
);
ok(!/setup/.test(app.url()), 'the long link does not stay in the address bar');
ok(
  await until(async () => (await jobs()).length >= 4, 20000),
  'openings from the companies and the group sheet come by themselves',
  (await jobs()).map(j => j.title)
);

// 3. A scanned CV, then the sample teacher for the rest
await go('cv');
await app.setInputFiles('[data-t=cvfile]', fx('scanned.pdf'));
ok(
  await until(async () => (await db(async d => d.all('kv'))).find(k => k.k === 'profile')?.v?.name, 60000),
  'a scanned CV is read on the phone'
);
await db(async (d, P) => {
  await d.put('kv', { k: 'profile', v: P });
}, P);
await app.reload();
await app.waitForSelector('nav');
await go('cv');
ok(!(await app.locator('.prev').isVisible()), 'on a phone the boxes come first, the finished CV is one tab away');
await app.getByRole('tab', { name: 'CV dekho' }).click();
await until(() => app.locator('.sheets canvas').count());
await app.waitForTimeout(600);
ok((await app.locator('.sheets canvas').first().boundingBox()).width <= 360, 'the finished CV fits the screen');
await w.shot('h1-cv');
const dl = async n => {
  const [x] = await Promise.all([app.waitForEvent('download', { timeout: 30000 }), btn(n).click()]);
  return { name: x.suggestedFilename(), size: statSync(await x.path()).size };
};
const pdf = await dl('PDF download'),
  word = await dl('Word download');
ok(
  /_CV\.pdf$/.test(pdf.name) && pdf.size > 20000 && /_CV\.docx$/.test(word.name) && word.size > 6000,
  'PDF and Word are saved on the phone',
  { pdf, word }
);

// 4. Letter pattern
await go('send/pattern');
await btn('Yeh pattern OK hai').click();
await app.waitForTimeout(300);

// 5. Sharing into the app. Android sends a form to the page; the same form is sent here from a plain file of the site.
const shareIn = async (fields, file) => {
  await app.goto(`${PAGE}licences.txt`);
  await app.evaluate(
    async ({ fields, file }) => {
      const f = document.createElement('form');
      f.method = 'post';
      f.action = 'share';
      f.enctype = 'multipart/form-data';
      for (const k in fields) {
        const i = document.createElement('textarea');
        i.name = k;
        i.value = fields[k];
        f.append(i);
      }
      if (file) {
        const i = document.createElement('input');
        i.type = 'file';
        i.name = 'files';
        const t = new DataTransfer();
        t.items.add(new File([Uint8Array.from(atob(file.data), c => c.charCodeAt(0))], file.name, { type: file.type }));
        i.files = t.files;
        f.append(i);
      }
      document.body.append(f);
      f.submit();
    },
    { fields, file }
  );
  await app.waitForSelector('dialog[open]', { timeout: 15000 });
};
await shareIn({}, { name: 'reel.png', type: 'image/png', data: b64(new Uint8Array(readFileSync(fx('reel.png')))) });
ok(
  await until(() => app.locator('dialog .item').count(), 60000),
  'a screenshot shared from Instagram opens in the app and is read'
);
await app.waitForTimeout(300);
await w.shot('h2-shared');
const shotMail = await app.locator('dialog input').evaluateAll(a => a.map(i => i.value).find(v => v.includes('@')) || '');
ok(/@/.test(shotMail), 'its HR email is found', shotMail);
await app.getByRole('checkbox', { name: 'Spelling sahi hai' }).first().check();
await btn('Save karo').click();
ok(await until(async () => (await jobs()).some(j => j.emails?.[0]?.email === shotMail)), 'and saved as an opening');
await shareIn({
  text: 'Urgent requirement: TGT Mathematics\nCompany: Sunrise Public School\nLocation: Zirakpur\n3-6 years experience, CBSE, lesson planning\nSend CV to hr@sunriseschool.in'
});
ok(
  (await app.locator('dialog input').evaluateAll(a => a.some(i => i.value === 'hr@sunriseschool.in'))) === true,
  'text shared from WhatsApp is read too'
);
await app.getByRole('checkbox', { name: 'Spelling sahi hai' }).first().check();
await btn('Save karo').click();
await until(async () => (await jobs()).some(j => j.company.includes('Sunrise')));
await shareIn({ title: 'Job', url: 'https://www.goodfirm.ca/jobs/office' });
ok(
  /phone|Phone/.test(await until(() => app.locator('dialog .note').last().innerText())),
  'a page the phone may not read says so instead of failing'
);
ok(!W.hits.some(h => h.includes('goodfirm.ca')), 'and the phone never tried to open it');
await app.getByLabel('Post', { exact: true }).fill('Office Administrator');
await app.getByLabel('Company ya school').fill('Good Firm Inc.');
await app.waitForTimeout(500);
await btn('Save karo').click();
ok(
  await until(async () => (await jobs()).some(j => j.company.includes('Good Firm') && /goodfirm/.test(j.url))),
  'the link is kept with what was typed'
);

// 6. Job adverts as files, the way schools and agencies send them
for (const [f, t] of [
  ['jd.pdf', 'application/pdf'],
  ['jd.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
]) {
  await shareIn({}, { name: f, type: t, data: b64(new Uint8Array(readFileSync(fx(f)))) });
  await until(() => app.locator('dialog .item').count(), 30000);
  const got = await app.locator('dialog input').evaluateAll(a => a.map(i => i.value));
  ok(got.includes('jobs@exampletraders.in') && got.some(x => /Accountant/.test(x)), `a job advert sent as ${f} is read`, got);
}
await go('today');

// 7. Apply by email: the phone goes to Google and comes back, then sends by itself
await db(async d => {
  const s = (await d.all('kv')).find(k => k.k === 'settings');
  s.v.rules = { ...s.v.rules, practice: false, perDay: 20 };
  await d.put('kv', s);
});
await app.reload();
await app.waitForSelector('nav');
await go('settings/gmail');
await btn('Gmail jodo').click();
ok(await toast('me.test@gmail.com jud gaya'), 'Google sign-in goes to Google and returns to the same place');
ok(/#settings\/gmail$/.test(app.url()) && !/access_token/.test(app.url()), 'the key is not left in the address', app.url());
ok(
  W.lastAuth.redirect_uri === PAGE && /gmail\.send/.test(W.lastAuth.scope) && !/readonly|modify/.test(W.lastAuth.scope),
  'only permission to send is asked',
  W.lastAuth
);
ok(!JSON.stringify(await db(async d => d.all('kv'))).includes('tok1'), 'the key is not written into the saved data');
await go('openings');
await app.waitForTimeout(500);
ok((await app.evaluate(() => document.documentElement.scrollWidth)) <= 360, 'the list does not slide sideways');
await app.locator('.jobs li', { hasText: 'Sunrise' }).locator('button.open').click();
await app.waitForTimeout(300);
ok(
  (await app.locator('.detail').isVisible()) && !(await app.locator('.listcol').isVisible()),
  'an opened job takes the whole screen'
);
await w.shot('h3-job');
await btn('Email se apply karo').click();
await btn(/1 email padh kar bhejo/).click({ timeout: 40000 });
await app.waitForSelector('.env');
await btn('Padh kar bhejo').first().click();
await app.waitForSelector('dialog textarea.letter');
await w.shot('h4-letter');
const box = await app.locator('dialog').boundingBox();
ok(box.width >= 359 && box.height >= 750, 'the letter uses the whole screen', box);
ok((await btn('Abhi bhejo').count()) === 0, 'one clear send button');
await btn('OK, bhejo').click();
ok(await toast('10 second mein jayega'), 'ten seconds to take it back');
await btn('Wapas lo').click();
await app.waitForTimeout(12000);
ok(W.mails.length === 0, 'taken back in time, nothing went');
await go('send');
await btn('Padh kar bhejo').first().click();
await btn('OK, bhejo').click();
ok(await until(() => W.mails.length === 1, 25000), 'the email goes while the page is open', W.mails.length);
const raw = W.mails[0] || '';
ok(
  /^To: hr@sunriseschool\.in/m.test(raw) &&
    /From: .*me\.test@gmail\.com/.test(raw) &&
    (raw.match(/application\/pdf/g) || []).length >= 2,
  'right address, own Gmail, CV and letter attached'
);
ok(await until(async () => (await apps()).some(a => a.state === 'sent')), 'the tracker knows');

// 8. When Google's hour is over, one press renews it and the email still goes
await app.evaluate(() => sessionStorage.clear());
await app.reload();
await app.waitForSelector('nav');
await go('openings');
await app.locator('.jobs li', { hasText: 'Tricity' }).locator('button.open').click();
await btn('Email se apply karo').click();
await btn(/1 email padh kar bhejo/).click({ timeout: 40000 });
await btn('Padh kar bhejo').first().click();
W.lastAuth = null;
await btn('OK, bhejo').click();
ok(await until(() => W.lastAuth, 15000), 'it goes to Google again');
ok(
  W.lastAuth?.login_hint === 'me.test@gmail.com' && !W.lastAuth?.prompt,
  'for the same account, without extra questions',
  W.lastAuth
);
await app.waitForSelector('nav');
await app.waitForTimeout(700);
await w.shot('h5-line');
ok(/line mein/.test(await app.locator('.stop').innerText()), 'the bar at the top says it is in line');
ok(W.mails.length === 1, 'a minute is kept between two emails');
ok(await until(() => W.mails.length === 2, 75000, 500), 'and the second email goes after that', W.mails.length);

// 9. Forms: the phone cannot fill them, it hands over the answers
await go('openings');
await app.locator('.jobs li', { hasText: 'PGT Mathematics' }).locator('button.open').click();
await btn('Form se apply karo').click();
await btn('1 form kholo').click({ timeout: 40000 });
await app.waitForSelector('.copies');
await w.shot('h6-form');
await app.locator('.copy', { hasText: 'Email' }).first().click();
ok((await app.evaluate(() => navigator.clipboard.readText())) === P.email, 'a tap copies the answer');
const [tab] = await Promise.all([w.ctx.waitForEvent('page'), app.getByRole('link', { name: 'Form kholo' }).click()]);
await tab.waitForLoadState();
ok(/job-boards\.greenhouse\.io/.test(tab.url()), 'the form opens in its own tab');
await tab.close();
await until(async () => (await apps()).some(a => a.state === 'formOpen'));
await app.locator('.dlg footer').getByRole('button', { name: 'Maine submit kiya' }).click();
ok(
  await until(async () => (await apps()).some(a => a.state === 'submitted')),
  'the person says it is submitted, and only then it is written down'
);

// 10. Tracker with an interview date
await go('track');
await app.locator('.trow', { hasText: 'Sunrise' }).getByLabel('Unka jawab').selectOption('interview');
await app.waitForTimeout(200);
await app.getByLabel('Interview kab hai').fill('2027-03-05T11:00');
await app.getByLabel('Interview kab hai').blur();
const cal = await app.getByRole('link', { name: 'Google Calendar mein daalo' }).getAttribute('href');
ok(
  /dates=20270305T110000%2F20270305T120000/.test(cal) && /Sunrise/.test(decodeURIComponent(cal)),
  'an interview date goes to Google Calendar',
  cal
);
await w.shot('h7-track');
await go('today');
ok(/5 Mar/.test(await words()), 'and shows on the first page');

// 11. Every screen: no sideways sliding, no accessibility faults, big enough to tap
for (const h of ['today', 'cv', 'openings', 'openings/add', 'openings/companies', 'send', 'send/pattern', 'track', 'settings']) {
  await go('today');
  await go(h);
  await app.waitForTimeout(450);
  // A phone widens its page when something sticks out, so the width is compared with the real screen
  const over = await app.evaluate(() =>
    document.documentElement.scrollWidth <= 360
      ? 0
      : [...document.querySelectorAll('main *')]
          .filter(e => e.getBoundingClientRect().right > 361 && !e.closest('[role=tablist]'))
          .slice(0, 3)
          .map(e => `${e.tagName}.${e.className} ${Math.round(e.getBoundingClientRect().right)}`)
  );
  await app.evaluate(axe);
  const r = await app.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }));
  const bad = r.violations.map(v => `${v.id}: ${v.nodes.length} ${v.nodes[0].html.slice(0, 90)}`);
  const small = await app.evaluate(() =>
    [
      ...document.querySelectorAll(
        'button, a.btn, nav a, select, input:not([type=checkbox],[type=radio],[type=color],[type=range],[type=file])'
      )
    ]
      .filter(e => e.checkVisibility() && !e.closest('.sheets') && !e.classList.contains('link'))
      .map(e => [e, e.getBoundingClientRect()])
      .filter(([e, b]) => b.height && b.height < 38)
      .map(([e, b]) => `${e.className || e.tagName} ${e.innerText?.slice(0, 20)} ${Math.round(b.height)}`)
  );
  ok(!over && !bad.length && !small.length, `screen "${h}" is fine on a 360 px phone`, { over, bad, small });
}

// 12. Without internet
await app.waitForTimeout(500);
W.pagesDown = true;
await app.reload();
ok(
  await app.waitForSelector('nav', { timeout: 15000 }).then(
    () => true,
    () => false
  ),
  'the app opens without internet'
);
await go('cv');
await app.getByRole('tab', { name: 'CV dekho' }).click();
ok(await until(() => app.locator('.sheets canvas').count(), 20000), 'and still makes the CV');
W.pagesDown = false;

// 13. Joining with the laptop: this phone's backup goes into another device that already has data of its own
await go('settings/data');
await btn('Backup save karo').click();
await app.locator('dialog input[type=password]').fill('doston123');
const [bk] = await Promise.all([app.waitForEvent('download', { timeout: 30000 }), btn('Save karo', { exact: true }).click()]);
const file = '/tmp/phone.asbackup'; // kept: the first browser clears its downloads when it closes
await bk.saveAs(file);
const mine = { apps: await apps(), jobs: await jobs() };
ok(w.errs.length === 0, 'no errors on the phone', w.errs);
const outside = [...new Set(W.hits.map(h => h.split(' ')[1].split('/')[0]))].filter(
  h => !/sumant27\.github\.io|google|greenhouse|wikidata/.test(h)
);
ok(!outside.length, 'the phone talked only to the services it is meant to', outside);
await w.stop();

const v = await startPhone({ device: 'Galaxy S9+' });
await v.app.goto(PAGE);
await v.app.waitForSelector('nav');
const old = mine.apps.find(a => a.job.company.includes('Sunrise')),
  tri = mine.apps.find(a => a.job.company.includes('Tricity'));
await v.db(
  async (d, old, tri, jobs) => {
    await d.put('kv', {
      k: 'profile',
      v: {
        name: 'Laptop Name',
        experience: [],
        education: [],
        skills: [],
        unchecked: [],
        links: [],
        projects: [],
        certs: [],
        languages: [],
        awards: [],
        extra: {},
        targetRoles: []
      }
    });
    // The same job waits here, prepared separately, while the phone has already applied
    await d.put('apps', {
      ...old,
      id: 'u-here',
      state: 'needOk',
      sentAt: '',
      hist: [{ at: '2026-12-30T10:00:00.000Z', s: 'ready' }],
      files: []
    });
    // The same application, one step behind
    await d.put('apps', { ...tri, state: 'needOk', sentAt: '', hist: tri.hist.slice(0, 1) });
    // Something only this device has
    await d.put('apps', {
      ...old,
      id: 'u-only',
      jobId: 'only',
      state: 'sent',
      job: { ...old.job, company: 'Only Here Ltd', title: 'Clerk' },
      files: []
    });
    await d.put('jobs', { ...jobs[0], saved: true, isNew: false });
  },
  old,
  tri,
  mine.jobs
);
await v.app.waitForTimeout(300);
await v.go('settings/data');
await v.app.setInputFiles('[data-t=backup]', file);
await v.app.locator('dialog input[type=password]').fill('doston123');
await v.shot('h8-join');
await v.app.getByRole('button', { name: 'Wapas lao', exact: true }).click();
ok(
  await v.app.waitForSelector('.toast:has-text("Jud gaya")', { timeout: 20000 }).then(
    () => true,
    () => false
  ),
  'the backup is joined'
);
const both = {
  apps: await v.db(async d => d.all('apps')),
  jobs: await v.db(async d => d.all('jobs')),
  kv: await v.db(async d => d.all('kv'))
};
ok(
  both.apps.some(a => a.id === 'u-only') && both.apps.some(a => a.id === old.id && a.state === 'sent'),
  'applications of both devices are there'
);
ok(!both.apps.some(a => a.id === 'u-here'), 'the same job cannot be applied to twice: the waiting copy is gone');
ok(both.apps.find(a => a.id === tri.id)?.state === 'sent', 'the copy that got further wins');
ok(
  both.jobs.length === mine.jobs.length && both.jobs.find(j => j.id === mine.jobs[0].id).saved === true,
  'openings are joined, the shortlist stays'
);
ok(both.kv.find(k => k.k === 'profile').v.name === 'Laptop Name', 'the CV here is kept unless the person chooses the other');
ok(v.errs.length === 0, 'no errors on the second device', v.errs);
await v.stop();
done();
