import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, savedAnswer, pickOption, formFacts, THANKS, askKey } from '../../src/core/form.js';
import { SAMPLES } from '../../src/core/profile.js';
const k = (label, o = {}) => {
  const c = classify({ label, type: 'text', ...o });
  return c.key && c.kind === 'fact' ? c.key : c.kind === 'file' ? `file:${c.key}` : c.why === 'sensitive' ? 'sensitive' : c.kind;
};
test('ordinary fields', () => {
  for (const [l, w, o] of [
    ['First Name *', 'firstName'],
    ['Last name', 'lastName'],
    ['Full name✱', 'fullName'],
    ['Name', 'fullName'],
    ['Email', 'email'],
    ['Phone number', 'phone'],
    ['Location (City)', 'place'],
    ['Current location', 'place'],
    ['City', 'city'],
    ['Country', 'country'],
    ['State/Province', 'region'],
    ['LinkedIn Profile', 'linkedin'],
    ['LinkedIn URL', 'linkedin'],
    ['GitHub URL', 'github'],
    ['Portfolio', 'website'],
    ['Current company', 'company'],
    ['Current job title', 'title'],
    ['Total years of experience', 'years'],
    ['Notice Period', 'notice'],
    ['Highest Qualification', 'degree'],
    ['Cover Letter', 'letter', { type: 'textarea', long: true }],
    ['', 'firstName', { name: 'job_application[first_name]' }],
    ['', 'email', { type: 'email' }],
    ['Resume/CV', 'file:cv', { type: 'file' }],
    ['Cover letter', 'file:letter', { type: 'file' }],
    ['x', 'file:cv', { type: 'file', name: 'resume' }]
  ])
    assert.equal(k(l, o), w, l);
});
test('questions the app must not answer on its own', () => {
  for (const l of [
    'Expected CTC',
    'What are your salary expectations?',
    'Are you legally authorized to work in Canada?',
    'Will you now or in the future require visa sponsorship?',
    'Gender',
    'Do you have a disability?',
    'Date of Birth',
    'Aadhaar number',
    "Father's Name",
    'Have you been convicted of a criminal offence?',
    'Nationality'
  ])
    assert.equal(k(l), 'sensitive', l);
});
test('open questions go to the person', () => {
  for (const l of [
    'Why do you want to work here?',
    'How many years of experience do you have with Python?',
    'Reference name',
    'Emergency contact phone',
    'How did you hear about us?',
    'Preferred name',
    'Describe a project where you led a team of people and what you would change'
  ])
    assert.ok(['ask', 'you'].includes(k(l)), `${l} -> ${k(l)}`);
  assert.equal(k('Years of experience with SQL'), 'ask');
});
test('traps, passwords and newsletters are left alone', () => {
  assert.equal(k('Leave this field blank'), 'skip');
  assert.equal(k('Password', { type: 'password' }), 'login');
  assert.equal(k('Subscribe to our newsletter', { type: 'checkbox' }), 'skip');
  assert.equal(classify({ label: 'I agree to the privacy policy', type: 'checkbox' }).why, 'terms');
});
test('saved answers', () => {
  const bank = {
    [askKey('Which classes have you taught?')]: { q: '', a: '9 to 12' },
    [askKey('Why us?')]: { q: '', a: 'x' },
    [askKey('How did you hear about us?')]: { q: '', a: 'A friend' },
    [askKey('Expected salary')]: { q: '', a: '60000', sensitive: true }
  };
  assert.equal(savedAnswer('Which classes have you taught? *', bank).a, '9 to 12');
  assert.equal(savedAnswer('How did you hear about us?', bank), null);
  assert.equal(savedAnswer('Expected salary', bank, true).a, '60000');
  assert.equal(savedAnswer('Expected salary per hour', bank, true), null);
  assert.equal(savedAnswer('Why us?', bank), null);
});
test('lists', () => {
  assert.equal(pickOption(['Select', 'India (+91)', 'Canada (+1)'], 'India'), 1);
  assert.equal(pickOption(['0-2 years', '3-5 years', '6+ years'], '11'), 2);
  assert.equal(pickOption(['0-2 years', '3-5 years'], '4'), 1);
  assert.equal(pickOption(['Yes', 'No'], 'no'), 1);
  assert.equal(pickOption(['British Indian Ocean Territory', 'India'], 'India'), 1);
  assert.equal(pickOption(['Ontario', 'Punjab'], 'Kerala'), -1);
});
test('facts', () => {
  const f = formFacts(SAMPLES.dataEngineer, null);
  assert.equal(f.firstName, 'Arjun');
  assert.equal(f.phone, '+14165550103');
  assert.equal(f.github, 'https://github.com/example');
  assert.equal(f.company, 'Example Payments Inc.');
  assert.equal(formFacts({ ...SAMPLES.nurse, name: 'Jasleen' }, null).lastName, '');
});
test('thank-you wording', () => {
  for (const s of [
    'Thank you for applying!',
    'Your application has been submitted',
    'We have received your application',
    'Application submitted'
  ])
    assert.ok(THANKS.test(s), s);
  for (const s of ['Submit application', 'Thank you for your interest in Example', 'Applications received after Friday'])
    assert.ok(!THANKS.test(s), s);
});
// Wording copied from real forms looked at on 1 January 2027 (Ashby, Greenhouse, SmartRecruiters) and usual Indian Google Forms
test('plain questions about the person are answered from the profile', () => {
  for (const [l, w] of [
    ['What province or territory are you located in?*', 'region'],
    ['What is your current location?', 'place'],
    ['Which city are you currently based in?', 'city'],
    ['What is your full name?', 'fullName'],
    ['What is your phone number?', 'phone'],
    ['What is your notice period?', 'notice'],
    ['Confirm your email*', 'email'],
    ['Post applied for *', 'applyingFor'],
    ['Position you are applying for', 'applyingFor'],
    ['Which position are you applying for?', 'applyingFor'],
    ['Country code', 'phoneCode']
  ])
    assert.equal(k(l), w, l);
  assert.equal(k('Let the company know about your interest working there', { type: 'textarea', long: true }), 'letter');
});
test('real questions that stay with the person', () => {
  for (const l of [
    'Are you legally eligible to work in the location you are applying for?*',
    'Are you legally eligible to work in Canada?*',
    'Will you require employer sponsorship at any point (now or in the future)?*',
    'Have you been convicted, pleaded guilty or no contest to a crime, or are criminal charges pending against you?*',
    'What are your minimum base salary expectations?*',
    'What are your salary expectations (total on target earnings)?*'
  ])
    assert.equal(k(l), 'sensitive', l);
  for (const l of [
    'If you do not live in the location you are applying to, are you willing to relocate?*',
    'Preferred location',
    'Preferred job location *',
    'Which city would you like to work in?',
    'Do you currently live in Canada?',
    'Alternate mobile number',
    'Name of school where you last worked and reason for leaving',
    'Have you formally or informally mentored people on your team?*',
    'Preferred First Name',
    'Facebook',
    'X (fka Twitter)'
  ])
    assert.ok(['ask', 'you'].includes(k(l)), `${l} -> ${k(l)}`);
});
test('the "autofill from resume" box is not the CV box', () => {
  for (const l of [
    'Autofill from resume Upload your resume here to autofill key application fields. Upload file',
    'Easy Apply Choose an option to autocomplete your application. You can still fill your profile manually. Choose a file or drop it here'
  ])
    assert.equal(k(l, { type: 'file' }), 'skip', l);
  assert.equal(k('Resume*', { type: 'file' }), 'file:cv');
  assert.equal(k('Resume Choose a file or drop it here 10MB size limit', { type: 'file' }), 'file:cv');
  assert.equal(classify({ label: 'Upload profile image', type: 'file' }).why, 'file');
});
test('phone code, province names and lists', () => {
  const f = formFacts({ ...SAMPLES.seniorTeacher, phone: '+91 98000 00002' }, { job: { title: 'PGT Mathematics' } });
  assert.deepEqual([f.phoneCode, f.phoneLocal, f.phoneCountry, f.applyingFor], ['+91', '9800000002', 'India', 'PGT Mathematics']);
  assert.equal(formFacts({ ...SAMPLES.dataEngineer, region: 'ON' }, null).region, 'Ontario');
  assert.equal(pickOption(['Alberta', 'Ontario', 'Quebec'], 'ON'), 1);
  assert.equal(pickOption(['AB', 'ON', 'QC'], 'Ontario'), 1);
  assert.equal(pickOption(['Poland +48', 'India +91', 'Canada +1'], '+91'), 1);
  assert.equal(pickOption(['(+1) United States', '(+91) India'], '+91'), 1);
  assert.equal(pickOption(['+911', '+1'], '+91'), -1);
});
test('more thank-you wording', () => {
  for (const s of ['Your response has been recorded.', 'Application received', 'We\u2019ve received your application'])
    assert.ok(THANKS.test(s), s);
  for (const s of ['Applications received after Friday', 'Once your response is ready']) assert.ok(!THANKS.test(s), s);
});
