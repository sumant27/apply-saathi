import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emailsInText,
  emailsInHtml,
  emailFit,
  emailUse,
  joinEmails,
  rankEmails,
  cfDecode,
  hiringLinks,
  robotsAllows,
  belongsTo,
  ocrDoubt,
  isFreeMail
} from '../../src/core/emails.js';
const cf = e => {
  const k = 0x42;
  return [k, ...[...e].map(c => c.charCodeAt(0) ^ k)].map(n => n.toString(16).padStart(2, '0')).join('');
};
test('plain, masked and protected addresses', () => {
  assert.deepEqual(emailsInText('Send CV to HR@School-Name.edu.in. Thanks'), ['hr@school-name.edu.in']);
  assert.deepEqual(emailsInText('careers [at] abcschool (dot) com or jobs at xyz dot co dot in'), [
    'careers@abcschool.com',
    'jobs@xyz.co.in'
  ]);
  assert.deepEqual(
    emailsInHtml(`<a href="/cdn-cgi/l/email-protection" data-cfemail="${cf('hr@firm.ca')}">[email&#160;protected]</a>`),
    ['hr@firm.ca']
  );
  assert.equal(cfDecode(cf('a@b.co')), 'a@b.co');
  assert.deepEqual(
    emailsInHtml('<a href="mailto:jobs%40firm.in?subject=CV">x</a><img src="logo@2x.png"><p>noreply@firm.in you@example.com</p>'),
    ['jobs@firm.in']
  );
  assert.deepEqual(emailsInText('meet me at home dot'), []);
});
test('ranking puts hiring addresses first and never the wrong desk', () => {
  const r = rankEmails(['sales@x.in', 'info@x.in', 'careers@x.in', 'raj.kumar@x.in']);
  assert.equal(r[0].email, 'careers@x.in');
  assert.equal(r[3].fit, 0);
  assert.equal(emailFit('hr.north@x.in'), 100);
  assert.equal(emailFit('christina@x.in') < 50, true);
  assert.ok(emailFit('info@x.in', 'Email your resume to info@x.in') > emailFit('info@x.in'));
});
test('hiring pages stay on the same site', () => {
  const l = hiringLinks(
    '<a href="/about">About</a><a href="/careers">Careers</a><a href="https://other.com/careers">x</a><a href="contact-us.html">Contact</a><a href="/careers.pdf">pdf</a>',
    'https://www.abc.in/'
  );
  assert.deepEqual(
    l.map(x => x.url),
    ['https://www.abc.in/careers', 'https://www.abc.in/contact-us.html', 'https://www.abc.in/about']
  );
});
test('robots rules', () => {
  const t = 'User-agent: Bad\nDisallow: /\n\nUser-agent: *\nDisallow: /private\nAllow: /private/jobs\n';
  assert.equal(robotsAllows(t, '/careers'), true);
  assert.equal(robotsAllows(t, '/private/x'), false);
  assert.equal(robotsAllows(t, '/private/jobs'), true);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /', '/a'), false);
  assert.equal(robotsAllows('', '/a'), true);
});
test('ownership and doubts', () => {
  assert.equal(belongsTo('hr@mail.abc.co.in', 'https://www.abc.co.in/x'), true);
  assert.equal(belongsTo('hr@abc.com', 'https://abd.com'), false);
  assert.ok(ocrDoubt('hrn1@x.in').length);
  assert.equal(isFreeMail('a@gmail.com'), true);
});
// Sentences seen on real adverts: an address in an advert is not always the place for a CV
test('an address is used only for what the advert gives it for', () => {
  const use = (t, e) => emailUse(e, t);
  assert.equal(
    use(
      'If you have any questions, concerns, or requests regarding accessibility needs, please contact peopleaccessibility@koho.ca and the team will help.',
      'peopleaccessibility@koho.ca'
    ),
    'other'
  );
  assert.equal(
    use(
      'KOHO uses artificial intelligence (AI) to screen applicants. For any questions or concerns, please contact us at talent@koho.ca.',
      'talent@koho.ca'
    ),
    'side'
  );
  assert.equal(use('Applicants who require accommodation may contact hr@example.ca.', 'hr@example.ca'), 'other');
  assert.equal(
    use('If you need accommodation during the application process, please contact us at hr@example.ca', 'hr@example.ca'),
    'other'
  );
  assert.equal(
    use('To apply, email your resume to jobs@example.ca by Friday. Accommodation is available on request.', 'jobs@example.ca'),
    'invite'
  );
  assert.equal(
    use('Please email your resume to hr@example.ca and tell us if you need accommodation.', 'hr@example.ca'),
    'invite'
  );
  assert.equal(use('Interested candidates may write to principal@school.in', 'principal@school.in'), 'invite');
  assert.equal(use('Send CV: hr@school.in', 'hr@school.in'), 'invite');
  assert.equal(use('Careers at ABC\nhr@abc.in\nPhone 0172 000000', 'hr@abc.in'), '');
  assert.equal(use('Report fake offers to fraud@abc.com', 'fraud@abc.com'), 'other');
  assert.equal(use('Agencies: do not send resumes to hr@abc.com', 'hr@abc.com'), 'other');
  // the same address twice: the invitation wins
  assert.equal(use('Accommodation: contact hr@x.ca. To apply send your CV to hr@x.ca.', 'hr@x.ca'), 'invite');
  const r = rankEmails(
    ['peopleaccessibility@koho.ca', 'talent@koho.ca'],
    'Accessibility: contact peopleaccessibility@koho.ca. For any questions, contact talent@koho.ca.'
  );
  assert.deepEqual(
    r.map(x => [x.email, x.fit > 0, !!x.side]),
    [
      ['talent@koho.ca', true, true],
      ['peopleaccessibility@koho.ca', false, false]
    ]
  );
});
test('words stuck to an address by the page layout never become part of it', () => {
  assert.deepEqual(emailsInHtml('<a href="/apply">Apply now</a><footer>info@goodfirm.ca</footer>'), ['info@goodfirm.ca']);
  assert.deepEqual(emailsInHtml('<span>Email</span><a href="#">hr@school.in</a><span>Phone</span>'), ['hr@school.in']);
  assert.deepEqual(emailsInHtml('<b>E:</b><i>hr</i>@school.in'), ['hr@school.in']);
  assert.deepEqual(emailsInHtml('<p>hr<span>@</span>school.in</p>'), ['hr@school.in']);
  assert.deepEqual(emailsInHtml('<li>careers@abc.com</li><li>Mohali</li>'), ['careers@abc.com']);
  assert.deepEqual(emailsInHtml('<td>careers@abc.com</td><td>Mohali</td>'), ['careers@abc.com']);
  assert.deepEqual(emailsInHtml('<span>careers@abc.com</span><span>Mohali</span>'), ['careers@abc.com']);
  assert.deepEqual(emailsInHtml('<p>Follow us @abc.com for news</p>'), []);
  assert.deepEqual(emailsInHtml('<p>Write to hr @ abc.com</p>'), ['hr@abc.com']);
});
test('the line above an address counts only when it leads into it', () => {
  assert.equal(emailUse('hr@x.in', 'Send your CV to:\nhr@x.in'), 'invite');
  assert.equal(emailUse('hr@x.in', 'Please email your resume at\nhr@x.in'), 'invite');
  assert.equal(emailUse('info@x.in', 'Apply now\ninfo@x.in'), '');
  assert.equal(emailUse('hr@x.in', 'Email - hr@x.in\nApply now'), '');
});
test('the same address found twice keeps its better reason', () => {
  const a = joinEmails(
    [{ email: 'hr@x.in', fit: 100, side: true, kind: 'ad', checked: true }],
    [
      { email: 'hr@x.in', fit: 125, kind: 'site' },
      { email: 'info@x.in', fit: 40, kind: 'site' }
    ]
  );
  assert.deepEqual(
    a.map(e => [e.email, e.kind, !!e.side, !!e.checked]),
    [
      ['hr@x.in', 'site', false, true],
      ['info@x.in', 'site', false, false]
    ]
  );
  assert.equal(
    joinEmails([{ email: 'hr@x.in', fit: 125, kind: 'site' }], [{ email: 'hr@x.in', fit: 100, side: true, kind: 'ad' }])[0].kind,
    'site'
  );
});
