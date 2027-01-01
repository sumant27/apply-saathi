import test from 'node:test';
import assert from 'node:assert/strict';
import { isKnownHost, HOSTS } from '../../src/platform/hosts.js';
import { calendarLink } from '../../src/core/interview.js';
// The storage part opens a channel between pages, which would keep this test running for ever
globalThis.BroadcastChannel = class {
  postMessage() {}
};
globalThis.chrome = { storage: { session: {} }, runtime: { getURL: p => p } };
const { groupLink, readGroupLink } = await import('../../src/platform/group.js');
const CLIENT = '123456789012-abcdefghijkl0123456789.apps.googleusercontent.com',
  PAGE = 'https://example.github.io/apply-saathi/',
  SHEET = 'https://docs.google.com/spreadsheets/d/e/abc/pub?output=csv';
const code = l => l.split('#setup/')[1];

test('the friends link carries the shared settings and nothing else', () => {
  const l = groupLink(PAGE, {
    clientId: CLIENT,
    sheet: SHEET,
    watch: [{ ats: 'greenhouse', token: 'faire', company: 'Faire \u2013 Toronto', addedAt: 'x', lastAt: 'y' }],
    name: 'Private Name'
  });
  assert.ok(l.startsWith(`${PAGE}#setup/`) && /^[\w-]+$/.test(code(l)));
  assert.ok(!Buffer.from(code(l), 'base64url').toString().includes('Private'));
  assert.deepEqual(readGroupLink(code(l)), {
    clientId: CLIENT,
    sheet: SHEET,
    watch: [{ ats: 'greenhouse', token: 'faire', company: 'Faire \u2013 Toronto' }]
  });
});
test('a broken or dishonest friends link brings nothing in', () => {
  const pack = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  assert.equal(readGroupLink('abc'), null);
  assert.equal(readGroupLink(pack('x')), null);
  assert.equal(
    readGroupLink(
      pack({
        c: 'evil.example.com',
        s: 'https://evil.example.com/sheet',
        w: [['constructor', 'x'], ['greenhouse', '../../x'], 5]
      })
    ),
    null
  );
});
test('a phone talks only to the listed services', () => {
  assert.ok(isKnownHost('api.lever.co') && isKnownHost('acme.recruitee.com') && isKnownHost('gmail.googleapis.com'));
  for (const h of ['recruitee.com', 'evil-recruitee.com', 'www.company.in', 'api.lever.co.evil.com', 'mail.google.com'])
    assert.equal(isKnownHost(h), false, h);
  assert.ok(HOSTS.every(h => /^(\*\.)?[a-z0-9.-]+$/.test(h)));
});
test('an interview becomes a one hour calendar event in local time', () => {
  const u = new URL(calendarLink({ title: 'PGT Maths', company: 'ABC & Sons' }, '2027-03-05T23:30', 'Asia/Kolkata'));
  assert.equal(u.searchParams.get('dates'), '20270305T233000/20270306T003000');
  assert.equal(u.searchParams.get('text'), 'Interview: PGT Maths, ABC & Sons');
  assert.equal(u.searchParams.get('ctz'), 'Asia/Kolkata');
  assert.equal(calendarLink({ title: 'x' }, 'not a date'), '');
});
test('a newer version is recognised by its numbers', async () => {
  const { newer } = await import('../../src/bg/update.js');
  assert.ok(newer('1.0.1', '1.0.0') && newer('1.10.0', '1.9.9') && newer('2.0.0', '1.9.9'));
  assert.ok(!newer('1.0.0', '1.0.0') && !newer('1.0.0', '1.0.1') && !newer('', '1.0.0'));
});
