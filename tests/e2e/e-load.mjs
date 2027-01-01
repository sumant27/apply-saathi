// Three thousand openings, keyboard and screen-reader checks, narrow windows
import { start, ok, done, until } from './world.mjs';
import { SAMPLES } from '../../src/core/profile.js';
import { readFileSync } from 'node:fs';
const w = await start();
const { app, go, db } = w;
const P = SAMPLES.seniorTeacher;
await db(async (d, P) => {
  await d.put('kv', { k: 'profile', v: P });
  const T = [
    'PGT Mathematics',
    'Data Engineer',
    'Accountant',
    'Office Assistant',
    'Staff Nurse',
    'Sales Executive',
    'TGT Science',
    'Java Developer'
  ];
  const X =
    'We need someone for our team with CBSE, Python, SQL, Tally, GST, MS Office, lesson planning, patient care and customer service. Minimum 3 years of experience. '.repeat(
      24
    );
  for (let i = 0; i < 3000; i++)
    await d.put('jobs', {
      id: `b${i}`,
      title: `${T[i % 8]} ${i}`,
      company: `Company ${i % 400}`,
      city: i % 2 ? 'Mohali, Punjab' : 'Toronto, ON',
      country: i % 2 ? 'IN' : 'CA',
      text: X + i,
      url: `https://c${i}.in/j`,
      source: 'greenhouse',
      emails: i % 3 ? [] : [{ email: `hr@c${i}.in`, fit: 100, kind: 'ad', url: '' }],
      signs: [],
      addedAt: new Date(Date.now() - i * 1e6).toISOString(),
      isNew: true
    });
}, P);
await app.reload();
let t = Date.now();
await app.waitForSelector('nav');
await app.waitForSelector('h1');
const open = Date.now() - t;
await go('openings');
t = Date.now();
await app.waitForSelector('.jobs li');
const list = Date.now() - t;
await until(async () => !/\u2026/.test(await app.locator('.jobs').innerText()), 60000);
const all = Date.now() - t;
t = Date.now();
await app.getByLabel('Job ya company').fill('nurse');
await until(async () => /^Staff Nurse/.test(await app.locator('.jobs li .grow b').first().innerText()), 10000, 30);
const filt = Date.now() - t;
t = Date.now();
await app.locator('.star').first().click();
await until(async () => (await app.locator('.star.on').count()) === 1, 10000, 20);
const star = Date.now() - t;
console.log(
  `     3000 openings: app opens ${open} ms, list ${list} ms, all scored ${all} ms, filter ${filt} ms, star ${star} ms`
);
ok(open < 4000 && filt < 1500 && star < 1500, '3,000 openings stay quick');
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const pages = [
  'today',
  'cv',
  'openings',
  'openings/add',
  'openings/companies',
  'openings/job/b0',
  'send',
  'send/pattern',
  'track',
  'settings'
];
const found = {};
await app.evaluate(axe);
for (const h of pages) {
  await go('today');
  await go(h);
  await app.waitForTimeout(h === 'cv' ? 2500 : 700);
  const r = await app.evaluate(async () =>
    (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map(
      v =>
        `${v.impact} ${v.id} (${v.nodes.length}): ${v.nodes[0].html.slice(0, 130)} | ${v.nodes[0].failureSummary?.split('\n')[1]?.trim().slice(0, 130)}`
    )
  );
  if (r.length) found[h] = r;
}
ok(!Object.keys(found).length, 'no accessibility faults found by axe on ten pages', JSON.stringify(found, null, 1));
for (const [W, H] of [
  [1024, 700],
  [390, 800]
]) {
  await app.setViewportSize({ width: W, height: H });
  for (const h of ['today', 'cv', 'openings', 'send', 'settings']) {
    await go(h);
    await app.waitForTimeout(h === 'cv' ? 1800 : 350);
    const over = await app.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(over <= 1, `${h} fits a ${W} px window`, `${over}px too wide`);
  }
  await w.shot(`40-${W}`);
}
ok(!w.errs.length, 'no script errors', w.errs);
await w.stop();
done();
