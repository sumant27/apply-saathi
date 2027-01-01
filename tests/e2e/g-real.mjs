// Forms shaped after real ones looked at on 1 January 2027: Ashby, SmartRecruiters (web components, two steps), Google Forms
import { start, ok, done, until, W } from './world.mjs';
import { SAMPLES } from '../../src/core/profile.js';
const w = await start();
const { app, go, db, ctx } = w;
const P = structuredClone(SAMPLES.seniorTeacher);
P.links = [{ label: 'LinkedIn', url: 'linkedin.com/in/harpreet-example' }];
const apps = () => db(async d => d.all('apps'));
const saved = () => db(async d => (await d.all('kv')).find(x => x.k === 'answers')?.v || {});
const J = (id, title, company, url) => ({
  id,
  title,
  company,
  city: 'Mohali, Punjab',
  country: 'IN',
  url,
  applyUrl: url,
  text: 'CBSE Mathematics teacher, assessment and grading, mentoring, 5 years experience. '.repeat(4),
  source: 'link',
  emails: [],
  signs: [],
  addedAt: new Date().toISOString()
});
await db(
  async (d, P, js) => {
    await d.put('kv', { k: 'profile', v: P });
    await d.put('kv', { k: 'settings', v: { rules: { practice: false } } });
    for (const j of js) await d.put('jobs', j);
  },
  P,
  [
    J('a1', 'Maths Lead', 'KohoLike', 'https://jobs.ashbyhq.com/koholike/5/application'),
    J('a2', 'Maths Lead Two', 'KohoLike Two', 'https://jobs.ashbyhq.com/koholike2/6/application'),
    J('s1', 'Maths Coordinator', 'Smart School Group', 'https://jobs.smartrecruiters.com/smart/744000'),
    J('g1', 'PGT Mathematics', 'Green School', 'https://docs.google.com/forms/d/e/x/viewform')
  ]
);
await app.waitForTimeout(400);
const open = async id => {
  await go('today');
  await go(`openings/job/${id}`);
  await app.waitForTimeout(300);
  await app.getByRole('button', { name: 'Form bharo' }).click();
  await app.waitForSelector('.result', { timeout: 30000 });
  const [p] = await Promise.all([ctx.waitForEvent('page'), app.getByRole('button', { name: '1 form bhar kar kholo' }).click()]);
  await p.waitForURL(/^https/);
  await p.waitForLoadState();
  return p;
};
const box = p =>
  p.evaluate(
    () =>
      [...document.documentElement.children]
        .find(c => c.shadowRoot?.querySelector('section[aria-label="Apply Saathi"]'))
        ?.shadowRoot.querySelector('section').innerText || ''
  );

// --- Ashby ---
const a = await open('a1');
await until(() => a.evaluate(() => !!document.getElementById('_systemfield_resume')?.files?.length), 15000);
await until(() => a.evaluate(() => window.prov), 8000);
await a.waitForTimeout(900);
await a.screenshot({ path: '/tmp/shots/40-ashby.png', fullPage: true });
const A = await a.evaluate(() => ({
  name: document.getElementById('_systemfield_name').value,
  email: document.getElementById('_systemfield_email').value,
  li: document.getElementById('li').value,
  auto: document.getElementById('auto').files.length,
  prov: document.getElementById('prov').value,
  elig: document.getElementById('elig-box').dataset.answer || '',
  lap: document.getElementById('lap-box').dataset.answer || '',
  sal: document.getElementById('sal').value
}));
ok(
  A.name === 'Harpreet Example' && A.email === 'harpreet@example.com' && /harpreet-example/.test(A.li),
  'Ashby: a form that loads late is filled',
  A
);
ok(A.auto === 0, 'Ashby: the "autofill from resume" box is left alone');
ok(A.prov === 'Punjab', 'Ashby: the province list is chosen from the profile', A.prov);
ok(!A.elig && !A.lap && !A.sal, 'Ashby: Yes/No buttons and pay wait for the person', A);
let t = await box(a);
ok(
  /Are you legally eligible to work in Canada/.test(t) &&
    /Do you have a laptop of your own/.test(t) &&
    !/open work permit/.test(t),
  'Ashby: the window lists the Yes/No questions by their real wording',
  t
);
ok((t.match(/laptop of your own/g) || []).length === 1, 'Ashby: each question is listed once', t);
await a.fill('#why', 'I like the work.');
await a.locator('#elig-box').getByRole('button', { name: 'No' }).click();
await a.locator('#lap-box').getByRole('button', { name: 'Yes' }).click();
await a.fill('#sal', '60000');
await until(async () => /Ek baar padh lo/.test(await box(a)), 6000);
t = await box(a);
ok(/Ek baar padh lo/.test(t), 'Ashby: after the answers nothing is left in the list', t);
await a.getByRole('button', { name: 'Submit Application' }).click();
await until(async () => (await apps()).find(x => x.jobId === 'a1')?.state === 'confirmed', 12000);
ok((await apps()).find(x => x.jobId === 'a1').state === 'confirmed', 'Ashby: its confirmation is noted');
const s1 = await saved();
ok(
  Object.values(s1).some(x => /laptop/.test(x.q) && x.a === 'Yes') && !Object.values(s1).some(x => /eligible|salary/.test(x.q)),
  'an ordinary Yes/No answer is remembered, private ones are not',
  s1
);
const a2 = await open('a2');
await until(() => a2.evaluate(() => !!document.getElementById('lap-box')?.dataset.answer), 15000);
ok(
  (await a2.evaluate(() => document.getElementById('lap-box').dataset.answer)) === 'Yes' &&
    !(await a2.evaluate(() => document.getElementById('elig-box').dataset.answer)),
  'on the next form the remembered answer is pressed, the work permit question is not'
);
await a2.close();

// --- SmartRecruiters ---
const s = await open('s1');
const inner = (p, f) => p.evaluate(f);
await until(
  () =>
    inner(s, () => {
      const r = document.querySelector('sr-form').shadowRoot;
      return !!r.getElementById('cv')?.shadowRoot.querySelector('input').files.length;
    }),
  15000
);
await s.waitForTimeout(2500);
await s.screenshot({ path: '/tmp/shots/41-smart.png', fullPage: true });
const S = await inner(s, () => {
  const r = document.querySelector('sr-form').shadowRoot,
    v = id => r.getElementById(id).shadowRoot.querySelector('input,textarea').value;
  const ph = r.getElementById('ph').shadowRoot;
  return {
    fn: v('fn'),
    ln: v('ln'),
    em: v('em'),
    em2: v('em2'),
    li: v('li'),
    fb: v('fb'),
    msg: v('msg'),
    city: r.getElementById('city').shadowRoot.getElementById('c').value,
    code: ph.querySelector('#cc p').textContent,
    num: ph.getElementById('num').value,
    auto: r.getElementById('auto').shadowRoot.querySelector('input').files.length,
    cv: r.getElementById('cv').shadowRoot.querySelector('input').files[0]?.name
  };
});
ok(
  S.fn === 'Harpreet' && S.ln === 'Example' && S.em === 'harpreet@example.com' && S.em2 === S.em && /harpreet-example/.test(S.li),
  'SmartRecruiters: fields inside web components are filled',
  S
);
ok(
  S.auto === 0 && /CV_Maths_Coordinator\.pdf/.test(S.cv),
  'SmartRecruiters: the CV goes to the Resume box, not to the autofill box',
  [S.auto, S.cv]
);
ok(S.code === '+91' && S.num === '9800000002', 'SmartRecruiters: country code and number are set as a pair', [S.code, S.num]);
ok(S.city === 'Mohali, Punjab, India', 'SmartRecruiters: the city is picked from the site\u2019s own list', S.city);
ok(/Dear Hiring Team/.test(S.msg) && !S.fb, 'SmartRecruiters: the letter goes into the message box', S.msg.slice(0, 40));
await s.getByRole('button', { name: 'Next' }).click();
await s.waitForTimeout(1900);
ok(
  (await inner(s, () => window.step)) === 2 && !/Site ne form le liya/.test(await box(s)),
  '"Next" is understood as a step, not as a submission',
  await box(s)
);
ok(/Which classes have you taught/.test(await box(s)), 'the questions of the second step are listed', await box(s));
await s.getByLabel('Which classes have you taught?').fill('Classes 9 to 12');
await s.waitForTimeout(900);
await s.getByRole('button', { name: 'Submit', exact: true }).click();
await until(async () => (await apps()).find(x => x.jobId === 's1')?.state === 'confirmed', 12000);
ok(
  (await apps()).find(x => x.jobId === 's1').state === 'confirmed',
  'SmartRecruiters: the thank-you inside the component is read'
);
await s.close();

// --- Google Forms ---
const g = await open('g1');
await until(() => g.evaluate(() => !!document.querySelector('[aria-labelledby="i1 i2"]')?.value), 15000);
await g.waitForTimeout(1800);
await g.screenshot({ path: '/tmp/shots/42-google.png', fullPage: true });
const G = await g.evaluate(() => ({
  name: document.querySelector('[aria-labelledby="i1 i2"]').value,
  ph: document.querySelector('[aria-labelledby=i3]').value,
  post: document.querySelector('[aria-labelledby=i5]').value,
  exp: document.querySelector('[role=radio][aria-checked=true]')?.dataset.value,
  city: document.getElementById('lb').innerText.trim(),
  boards: document.querySelectorAll('[role=checkbox][aria-checked=true]').length
}));
ok(
  G.name === 'Harpreet Example' && G.ph === '9800000002' && G.post === 'PGT Mathematics',
  'Google Form: name, ten-digit mobile and post are filled',
  G
);
ok(G.exp === '6+ years' && G.city === 'Mohali', 'Google Form: experience and city are chosen from the lists', G);
t = await box(g);
ok(
  G.boards === 0 && /Boards you have worked with/.test(t) && !/ICSE/.test(t),
  'Google Form: tick boxes are one question, left to the person',
  t
);
ok(
  /Upload your resume/.test(t) && /Mera CV Downloads mein save karo/.test(t),
  'Google Form: the file question is listed and the CV can be saved for it',
  t
);
const [dl] = await Promise.all([
  g.waitForEvent('download', { timeout: 10000 }),
  g.getByRole('button', { name: 'Mera CV Downloads mein save karo' }).click()
]);
ok(/CV_PGT_Mathematics\.pdf/.test(dl.suggestedFilename()), 'the CV is saved with its name', dl.suggestedFilename());
await g.getByRole('checkbox', { name: 'CBSE' }).click();
await g.waitForTimeout(700);
await g.getByRole('button', { name: 'Submit', exact: true }).click();
await until(async () => (await apps()).find(x => x.jobId === 'g1')?.state === 'confirmed', 15000);
ok(
  (await apps()).find(x => x.jobId === 'g1').state === 'confirmed',
  'Google Form: "Your response has been recorded" is understood',
  (await apps()).find(x => x.jobId === 'g1').state
);
ok(
  Object.values(await saved()).some(x => /Boards/.test(x.q) && x.a === 'CBSE'),
  'ticked answers are remembered as one answer',
  await saved()
);
ok(!w.errs.length, 'no script errors', w.errs);
await w.stop();
done();
