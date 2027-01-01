import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import {
  defaultRules,
  holds,
  slot,
  duplicateOf,
  nextOpen,
  zoneFor,
  openNow,
  autoOk,
  canMove,
  sentToday,
  blockedHit,
  followDue
} from '../../src/core/rules.js';
import { buildMime, word } from '../../src/core/mime.js';
import { SAMPLES } from '../../src/core/profile.js';
const P = SAMPLES.dataEngineer,
  r = { ...defaultRules(), practice: false };
let n = 0;
const A = (o = {}) => ({
  id: `a${++n}`,
  jobId: `j${n}`,
  route: 'email',
  job: { title: 'Data Engineer', company: `Firm${n}x Ltd`, city: 'Toronto, ON', country: 'CA', signs: [], ...o.job },
  to: `hr@firm${n}x.ca`,
  toFrom: { kind: 'ad', url: 'https://x' },
  files: ['f'],
  state: 'needOk',
  score: 80,
  ...o,
  job: { title: 'Data Engineer', company: `Firm${n}x Ltd`, city: 'Toronto, ON', country: 'CA', signs: [], ...o.job }
});
const ctx = (o = {}) => ({ rules: r, apps: [], profile: P, letterOk: true, reviewed: 5, ...o });
test('a clean advert address needs nothing more', () =>
  assert.deepEqual([holds(A(), ctx()).stop, holds(A(), ctx()).ask], [[], []]));
test('stops that nobody can wave through', () => {
  assert.ok(holds(A({ to: '' }), ctx()).stop.includes('noAddress'));
  assert.ok(holds(A(), ctx({ rules: { ...r, blocked: ['Example Payments'] } })).stop.length === 0);
  assert.ok(
    holds(
      A({ job: { company: 'Example Payments Inc.' } }),
      ctx({ rules: { ...r, blocked: ['Example Payments'] } })
    ).stop.includes('blocked')
  );
  assert.ok(holds(A({ facts: [{}] }), ctx()).stop.includes('facts'));
  assert.ok(holds(A(), ctx({ profile: { ...P, unchecked: ['skills'] } })).stop.includes('unchecked'));
  assert.ok(holds(A({ toFrom: { kind: 'hunter', url: 'https://other.com/p' } }), ctx()).stop.includes('canadaHunter'));
});
test('addresses from Hunter, typing and screenshots always ask', () => {
  assert.ok(holds(A({ job: { country: 'IN' }, toFrom: { kind: 'hunter', url: 'https://x' } }), ctx()).ask.includes('fromHunter'));
  assert.ok(holds(A({ toFrom: { kind: 'typed' } }), ctx()).ask.includes('typedAddress'));
  assert.ok(holds(A({ toFrom: { kind: 'post' } }), ctx()).ask.includes('checkAddress'));
  assert.ok(!holds(A({ toFrom: { kind: 'post', checked: true } }), ctx()).ask.length);
  assert.ok(holds(A({ job: { signs: ['fee'] } }), ctx()).ask.includes('scam'));
  assert.ok(holds(A(), ctx({ letterOk: false })).ask.includes('letterNew'));
  assert.ok(holds(A(), ctx({ reviewed: 2 })).ask.includes('firstThree'));
});
test('duplicates', () => {
  const a = A({ state: 'sent' });
  assert.ok(duplicateOf({ ...A(), to: a.to }, [a]));
  assert.ok(duplicateOf(A({ job: { company: a.job.company.replace(' Ltd', ' Limited') } }), [a]));
  assert.ok(!duplicateOf(A({ job: { title: 'Analyst', company: a.job.company } }), [a]));
  assert.ok(!duplicateOf({ ...A(), to: a.to }, [{ ...a, state: 'cancelled' }]));
});
test('Toronto office hours in winter and summer', () => {
  assert.equal(zoneFor({ country: 'CA', city: 'Toronto, ON' }), 'America/Toronto');
  assert.equal(zoneFor({ country: 'CA', city: 'Surrey, BC' }), 'America/Vancouver');
  const t = Date.parse('2027-01-04T05:00:00Z');
  assert.equal(new Date(nextOpen(t, 'America/Toronto', r, 'CA')).toISOString(), '2027-01-04T14:00:00.000Z');
  assert.equal(
    new Date(nextOpen(Date.parse('2027-07-05T05:00:00Z'), 'America/Toronto', r, 'CA')).toISOString(),
    '2027-07-05T13:00:00.000Z'
  );
  assert.equal(openNow(Date.parse('2027-01-02T05:30:00Z'), 'Asia/Kolkata', r, 'IN'), true);
  assert.equal(openNow(Date.parse('2027-01-02T16:30:00Z'), 'America/Toronto', r, 'CA'), false);
  assert.equal(
    new Date(nextOpen(Date.parse('2027-01-03T05:00:00Z'), 'Asia/Kolkata', r, 'IN')).toISOString(),
    '2027-01-04T03:30:00.000Z'
  );
});
test('daily limit cannot be raised past twenty', () => {
  const now = Date.parse('2027-01-04T15:00:00Z');
  const sent = Array.from({ length: 20 }, () => A({ state: 'sent', sentAt: new Date(now - 36e5).toISOString() }));
  assert.deepEqual(slot(A(), { rules: { ...r, perDay: 500 }, apps: sent, now }), { wait: 'dayFull' });
  assert.ok(slot(A(), { rules: { ...r, perDay: 500 }, apps: sent.slice(1), now }).at >= now);
  assert.equal(sentToday(sent, now), 20);
  assert.deepEqual(slot(A(), { rules: { ...r, paused: true }, apps: [], now }), { wait: 'paused' });
});
test('a pause is kept between two emails', () => {
  const now = Date.parse('2027-01-04T15:00:00Z');
  assert.equal(
    slot(A(), { rules: r, apps: [A({ state: 'sent', sentAt: new Date(now - 6e4).toISOString() })], now }).at,
    now + 3 * 6e4
  );
});
test('autopilot needs consent, score and no open question', () => {
  const on = { ...r, auto: true, autoConsentAt: '2027-01-01' };
  assert.equal(autoOk(A(), ctx({ rules: on })), true);
  assert.equal(autoOk(A(), ctx({ rules: { ...on, autoConsentAt: '' } })), false);
  assert.equal(autoOk(A({ score: 40 }), ctx({ rules: on })), false);
  assert.equal(autoOk(A({ toFrom: { kind: 'post' } }), ctx({ rules: on })), false);
  assert.equal(autoOk(A(), ctx({ rules: { ...on, paused: true } })), false);
});
test('state changes', () => {
  assert.ok(canMove('sending', 'unknown'));
  assert.ok(!canMove('unknown', 'queued'));
  assert.ok(!canMove('sent', 'queued'));
  assert.ok(!canMove('confirmed', 'sent'));
  assert.equal(blockedHit({ blocked: ['firm.ca'] }, 'X', 'hr@jobs.firm.ca'), 'firm.ca');
});
test('follow-up after seven days only', () => {
  const a = A({ state: 'sent', sentAt: '2027-01-01T10:00:00Z' });
  assert.equal(followDue(a, r, Date.parse('2027-01-05T10:00:00Z')), false);
  assert.equal(followDue(a, r, Date.parse('2027-01-08T11:00:00Z')), true);
  assert.equal(followDue({ ...a, outcome: 'interview' }, r, Date.parse('2027-01-08T11:00:00Z')), false);
});
test('the email opens correctly in an independent mail library', () => {
  const bytes = Uint8Array.from({ length: 5000 }, (_, i) => i % 256);
  const raw = buildMime({
    from: 'a.b@gmail.com',
    fromName: 'हरप्रीत कौर',
    to: 'hr@firm.ca',
    subject: 'Application for Teacher: हरप्रीत कौर, ₹ and a fairly long subject line that must fold properly',
    text: 'Dear Hiring Team,\n\nनमस्ते ₹25,000\n.\nRegards',
    files: [
      { name: 'Harpreet Kaur CV.pdf', type: 'application/pdf', bytes },
      { name: 'सीवी.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes }
    ]
  });
  writeFileSync('/tmp/m.eml', raw);
  const out = JSON.parse(
    execFileSync('python3', [
      '-I',
      '-c',
      `import email,json;from email import policy;m=email.message_from_bytes(open('/tmp/m.eml','rb').read(),policy=policy.default);print(json.dumps({'from':str(m['from']),'to':str(m['to']),'subject':str(m['subject']),'text':m.get_body().get_content(),'files':[[a.get_filename(),a.get_content_type(),len(a.get_content()),a.get_content()==bytes(i%256 for i in range(5000))] for a in m.iter_attachments()],'defects':len(m.defects),'max':max(len(l) for l in open('/tmp/m.eml','rb').read().split(b'\\r\\n'))}))`
    ]).toString()
  );
  assert.match(out.from, /हरप्रीत कौर/);
  assert.match(out.subject, /^Application for Teacher: हरप्रीत कौर, ₹ and a fairly long/);
  assert.match(out.text, /₹25,000/);
  assert.deepEqual(
    out.files.map(f => [f[0], f[2], f[3]]),
    [
      ['Harpreet Kaur CV.pdf', 5000, true],
      ['सीवी.docx', 5000, true]
    ]
  );
  assert.equal(out.defects, 0);
  assert.ok(out.max < 998);
  assert.throws(() => buildMime({ from: 'a@b.co', to: 'x@y.co\r\nBcc: z@z.co', subject: '', text: '' }));
  assert.ok(!/\n(?! )/.test(word('hi\r\nBcc: a@b.co')));
});
test('an address given only for questions waits for the person, and never goes on autopilot', () => {
  const base = {
    id: 'a',
    route: 'email',
    to: 'talent@koho.ca',
    files: ['f'],
    facts: [],
    score: 90,
    job: { title: 'Clerk', company: 'Koho', country: 'CA', signs: [] },
    toFrom: { kind: 'ad', url: 'https://koho.ca/job' }
  };
  const ctx = {
    rules: { ...defaultRules(), auto: true, autoConsentAt: 'x', practice: false },
    apps: [],
    profile: { unchecked: [] },
    letterOk: true,
    reviewed: 9
  };
  assert.deepEqual(holds(base, ctx).ask, []);
  assert.deepEqual(holds({ ...base, toFrom: { ...base.toFrom, side: true } }, ctx).ask, ['sideAddress']);
  assert.equal(autoOk(base, ctx), true);
  assert.equal(autoOk({ ...base, toFrom: { ...base.toFrom, side: true } }, ctx), false);
});
test('an email that may have gone counts towards the daily limit', () => {
  const now = Date.now(),
    t = new Date(now).toISOString();
  assert.equal(
    sentToday(
      [
        { state: 'sent', route: 'email', sentAt: t },
        { state: 'unknown', route: 'email', tryAt: t },
        { state: 'unknown', route: 'form', tryAt: t },
        { state: 'needOk', route: 'email' }
      ],
      now
    ),
    2
  );
});
