import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.chrome = { permissions: { contains: async () => true }, storage: { session: {} }, runtime: { getURL: p => p } };
const { boardList, homeJobs } = await import('../../src/platform/sources.js');

test('a large company on SmartRecruiters is asked only for India and Canada, page by page', async () => {
  const asked = [];
  globalThis.fetch = async u => {
    const q = new URL(u).searchParams,
      n = { in: 130, ca: 6 }[q.get('country')] ?? 3900,
      from = +q.get('offset') || 0;
    asked.push(`${q.get('country')}:${from}`);
    const content = Array.from({ length: Math.max(0, Math.min(100, n - from)) }, (_, i) => ({
      id: `${q.get('country')}${from + i}`,
      name: `Engineer ${from + i}`,
      company: { name: 'Bosch Group' },
      location: { city: 'Pune', country: q.get('country'), fullLocation: 'Pune, , India' }
    }));
    return new Response(JSON.stringify({ content }), { headers: { 'content-type': 'application/json' } });
  };
  const jobs = await boardList({ ats: 'smartrecruiters', token: 'BoschGroup' });
  assert.deepEqual(asked, ['in:0', 'in:100', 'ca:0']);
  assert.equal(jobs.length, 136);
  assert.equal(homeJobs(jobs).length, 136);
  assert.equal(jobs[0].company, 'Bosch Group');
  assert.equal(jobs[0].city, 'Pune, India');
});
