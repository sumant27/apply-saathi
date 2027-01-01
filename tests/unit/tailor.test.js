import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLES, buildDoc, defaultCv, docWords } from '../../src/core/profile.js';
import { matchJob, nearby } from '../../src/core/match.js';
import { jobFromText } from '../../src/core/parse-job.js';
import {
  tailorCv,
  makeLetter,
  letterText,
  letterFromText,
  factCheck,
  masker,
  aiPrompt,
  bestPoints,
  DEFAULT_PATTERN
} from '../../src/core/tailor.js';
const DE = jobFromText(
  'Job title: Data Engineer\nCompany: Example Analytics\nLocation: Toronto, ON\n3+ years of experience. You will build pipelines in Python, SQL, Airflow and Spark on AWS. Kafka is a plus. Docker knowledge needed.'
);
const TE = jobFromText(
  'Position: PGT Mathematics\nCompany: ABC School\nLocation: Chandigarh\nCBSE school needs a Mathematics teacher for Class 11 and 12 with 5 years experience. Assessment and grading, mentoring.'
);
const now = new Date('2027-01-01');
test('the right people score high and the wrong ones low', () => {
  const s = (p, j) => matchJob(SAMPLES[p], j, now).score;
  assert.ok(s('dataEngineer', DE) >= 80, `de ${s('dataEngineer', DE)}`);
  assert.ok(s('seniorTeacher', TE) >= 80, `te ${s('seniorTeacher', TE)}`);
  assert.ok(s('nurse', DE) < 35, `nurse ${s('nurse', DE)}`);
  assert.ok(s('dataEngineer', TE) < 35, `de-te ${s('dataEngineer', TE)}`);
  assert.ok(matchJob(SAMPLES.dataEngineer, DE, now).miss.includes('Kafka'));
});
test('nearby towns count as one area', () => {
  assert.ok(nearby('Mohali, Punjab', 'Zirakpur'));
  assert.ok(nearby('Brampton, ON', 'Toronto'));
  assert.ok(!nearby('Chennai', 'Zirakpur'));
});
test('a tailored CV has exactly the same facts, only in another order', () => {
  for (const [k, p] of Object.entries(SAMPLES))
    for (const j of [DE, TE]) {
      const cv = defaultCv(p);
      const a = docWords(buildDoc(p, cv)).split(/\s+/).sort().join(' '),
        b = docWords(buildDoc(p, cv, { ...tailorCv(p, j), headline: '' }))
          .split(/\s+/)
          .sort()
          .join(' ');
      assert.equal(a, b, k);
    }
  const t = tailorCv(SAMPLES.dataEngineer, DE);
  assert.ok(t.skills.indexOf('Power BI') > t.skills.indexOf('Airflow'));
});
test('letters name the job and pass their own fact check', () => {
  for (const [k, p] of Object.entries(SAMPLES))
    for (const j of [DE, TE]) {
      const t = letterText(makeLetter(p, j));
      assert.ok(t.includes(j.company) && t.includes(j.title), k);
      assert.ok(!/\[\w+\]/.test(t), `${k}: empty slot in\n${t}`);
      assert.deepEqual(factCheck(p, t, j), [], `${k}\n${t}`);
    }
});
test('a letter survives a round trip through the edit box', () => {
  const l = makeLetter(SAMPLES.dataEngineer, DE);
  const b = letterFromText(letterText(l));
  assert.deepEqual(b.paras, l.paras);
  assert.deepEqual(b.sign, l.sign);
});
test('fact check catches inventions', () => {
  const k = factCheck(
    SAMPLES.dataEngineer,
    'With 9 years of Kubernetes and an MBA, I am an award-winning expert who saved $700 at Google Cloud Solutions Inc. I am a permanent resident.',
    DE
  ).map(x => `${x.kind}:${x.what}`);
  for (const w of ['number:9', 'number:700', 'skill:Kubernetes', 'degree:mba', 'claim:permanent resident', 'claim:expert'])
    assert.ok(k.includes(w), `${w} missing in ${k}`);
});
test('word numbers and known facts are accepted', () => {
  assert.deepEqual(factCheck(SAMPLES.seniorTeacher, 'I have taught mathematics for 11 years and lead 6 teachers.', TE), []);
});
test('nothing personal is left in an AI request', () => {
  for (const p of Object.values(SAMPLES)) {
    const q = aiPrompt('letter', p, DE);
    for (const x of [p.name, p.email, p.phone, ...p.experience.map(e => e.company), ...p.education.map(e => e.school)])
      assert.ok(!q.toLowerCase().includes(x.toLowerCase()), x);
    const m = masker(p);
    assert.ok(m.show(m.hide(`I am ${p.name}`)).includes(p.name));
  }
});
test('points come from the profile word for word', () => {
  const own = SAMPLES.manager.experience.flatMap(e => e.bullets);
  for (const b of bestPoints(SAMPLES.manager, DE)) assert.ok(own.includes(b.t));
  assert.ok(DEFAULT_PATTERN.opening.includes('[role]'));
});
