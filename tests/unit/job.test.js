import test from 'node:test';
import assert from 'node:assert/strict';
import {
  jobFromText,
  jobFromHtml,
  splitAds,
  yearsNeeded,
  scamSigns,
  rowsFromSheet,
  countryOf,
  closingDate,
  jobKey
} from '../../src/core/parse-job.js';
import { routeOf, bestEmail } from '../../src/core/rules.js';
import { boardFromUrl, boardFromHtml, boardJobs, closedSite } from '../../src/core/ats.js';
import { dress } from '../../src/core/parse-job.js';
test('a WhatsApp forward', () => {
  const j = jobFromText(
    'URGENT HIRING!!\nExample Public School is hiring\nPosition: TGT Science\nLocation: Zirakpur\nExperience: 2-4 years\nSalary: Rs 25,000 - 32,000 per month\nSend CV to hr@exampleschool.in\nLast date: 15 January 2027'
  );
  assert.equal(j.title, 'TGT Science');
  assert.equal(j.company, 'Example Public School');
  assert.equal(j.city, 'Zirakpur');
  assert.equal(j.country, 'IN');
  assert.deepEqual(j.years, { min: 2, max: 4 });
  assert.equal(j.emails[0].email, 'hr@exampleschool.in');
  assert.match(j.salary, /25,000/);
  assert.equal(j.closes, '15 January 2027');
  assert.deepEqual(j.signs, []);
});
test('a LinkedIn style post pasted as one line', () => {
  const j = jobFromText(
    "We're hiring a Senior Data Engineer at Example Analytics in Toronto, ON! 5+ years of Python and SQL. Email jobs@exampleanalytics.ca #hiring"
  );
  assert.equal(j.title, 'Senior Data Engineer');
  assert.equal(j.company, 'Example Analytics');
  assert.equal(j.country, 'CA');
  assert.equal(j.years.min, 5);
});
test('newspaper cutting with several openings', () => {
  const a = splitAds(
    'REQUIRED PGT Physics. ABC School, Ambala. Email: abc@abcschool.com\n\nWANTED Accountant, XYZ Traders, Mohali. xyz@xyztraders.in\n\nFor sale: car'
  );
  assert.equal(a.length, 2);
  assert.match(jobFromText(a[0]).title, /PGT Physics/);
  assert.match(jobFromText(a[1]).title, /Accountant/);
  const b = splitAds(
    'REQUIRED\n\nPGT Physics for Green Valley School, Ambala.\nM.Sc., B.Ed.\n\nEmail: principal@greenvalley.com\nWANTED\n\nAccountant for Verma Traders, Mohali.\nEmail: hr@verma.in'
  ).map(x => jobFromText(x));
  assert.equal(b.length, 2);
  assert.match(b[0].title, /PGT Physics/);
  assert.equal(b[0].emails[0].email, 'principal@greenvalley.com');
  assert.match(b[1].title, /Accountant/);
  assert.equal(splitAds('Hiring\nhr@abc.in or info@abc.in').length, 1);
  assert.equal(jobFromText('Accountant (2+ years)\nOffice Assistant (Fresher)\nhr@x.in').title, 'Accountant');
});
test('JSON-LD page', () => {
  const j = jobFromHtml(
    `<html><head><title>x</title><script type="application/ld+json">{"@context":"https://schema.org","@type":"JobPosting","title":"Office Administrator","hiringOrganization":{"@type":"Organization","name":"Example Inc.","sameAs":"https://example-inc.ca"},"jobLocation":{"@type":"Place","address":{"addressLocality":"Brampton","addressRegion":"ON","addressCountry":"CA"}},"baseSalary":{"currency":"CAD","value":{"minValue":22,"maxValue":26,"unitText":"HOUR"}},"description":"&lt;p&gt;Front desk work. Minimum 2 years experience with filing, scheduling and answering phones in a busy office. You will greet visitors, keep records, order supplies and help the accounts team with invoices each week.&lt;/p&gt;","validThrough":"2099-01-01"}</script></head><body>Email <a href="mailto:careers@example-inc.ca">careers</a></body></html>`,
    'https://example-inc.ca/jobs/1'
  );
  assert.equal(j.title, 'Office Administrator');
  assert.equal(j.city, 'Brampton, ON, CA');
  assert.equal(j.country, 'CA');
  assert.match(j.salary, /22/);
  assert.equal(j.years.min, 2);
  assert.equal(j.emails[0].email, 'careers@example-inc.ca');
  assert.equal(j.emails[0].kind, 'ad');
  assert.equal(j.closed, false);
});
test('plain page without data', () => {
  const j = jobFromHtml(
    '<title>PRT English | Example Academy</title><h1>PRT English Teacher</h1><p>Responsibilities: teach Classes 1-5 in Panchkula.</p>',
    'https://exampleacademy.in/jobs'
  );
  assert.equal(j.title, 'PRT English Teacher');
  assert.equal(j.country, 'IN');
});
test('years', () => {
  assert.deepEqual(yearsNeeded('Freshers welcome'), { min: 0, max: 1 });
  assert.equal(yearsNeeded('at least 3 years of relevant work experience').min, 3);
  assert.equal(yearsNeeded('Our company is 25 years old'), null);
});
test('warning signs', () => {
  const s = (title, text, company = 'X Ltd', emails = []) => scamSigns({ title, text, company, emails });
  assert.ok(s('Data entry', 'Pay Rs 500 registration fee to confirm').includes('fee'));
  assert.deepEqual(s('Clerk', 'There is no registration fee at any stage.'), []);
  assert.ok(s('Typing job', 'Earn 5000 per day, work from home').includes('easyMoney'));
  assert.ok(s('Accountant', 'Send CV', 'Big Bank Ltd', [{ email: 'example.bigbank.hr@gmail.com' }]).includes('freeMail'));
});
test('boards', () => {
  assert.deepEqual(boardFromUrl('https://boards.greenhouse.io/acme/jobs/123'), { ats: 'greenhouse', token: 'acme', job: '123' });
  assert.equal(boardFromUrl('https://job-boards.greenhouse.io/acme').token, 'acme');
  assert.equal(boardFromUrl('https://jobs.lever.co/acme/1b2c3d4e-0000-1111-2222-333344445555').job.length, 36);
  assert.equal(boardFromUrl('https://jobs.ashbyhq.com/acme').ats, 'ashby');
  assert.equal(boardFromUrl('https://jobs.smartrecruiters.com/Acme1/744000012345-data-engineer').job, '744000012345');
  assert.equal(boardFromUrl('https://acme.recruitee.com/o/teacher').token, 'acme');
  assert.equal(boardFromUrl('https://example.com'), null);
  assert.equal(
    boardFromHtml('<script src="https://boards.greenhouse.io/embed/job_board/js?for=acmeco"></script>').token,
    'acmeco'
  );
  assert.equal(boardFromHtml('<a href="https://jobs.lever.co/acme-inc">Jobs</a>').token, 'acme-inc');
  const js = boardJobs(
    { ats: 'greenhouse', token: 'acme' },
    {
      jobs: [
        {
          id: 1,
          title: 'Analyst',
          location: { name: 'Toronto (Hybrid)' },
          absolute_url: 'https://x',
          content: '&lt;p&gt;Hi&lt;/p&gt;'
        }
      ]
    }
  );
  assert.equal(js[0].mode, 'hybrid');
  assert.equal(js[0].text, 'Hi');
  assert.equal(js[0].company, 'Acme');
});
test('country codes from real answers', () => {
  const lv = boardJobs({ ats: 'lever', token: 'meesho' }, [
    {
      id: 'x',
      text: 'AM/ Manager - Risk',
      categories: { location: 'Bangalore, Karnataka' },
      country: 'IN',
      workplaceType: 'onsite',
      hostedUrl: 'https://jobs.lever.co/meesho/x',
      createdAt: 1757916149833,
      descriptionPlain: 'a',
      lists: []
    }
  ]);
  assert.equal(lv[0].country, 'IN');
  assert.equal(lv[0].company, 'Meesho');
  const sr = boardJobs(
    { ats: 'smartrecruiters', token: 'smartrecruiters' },
    {
      content: [
        {
          id: '744',
          name: 'Lead',
          company: { name: 'SmartRecruiters Inc' },
          location: { city: 'Poland', country: 'pl', remote: true, fullLocation: 'Poland, Remote, Poland' }
        }
      ]
    }
  );
  assert.equal(sr[0].country, 'OTHER');
  assert.equal(sr[0].mode, 'remote');
  assert.equal(sr[0].url, 'https://jobs.smartrecruiters.com/smartrecruiters/744');
});
test('closed sites', () => {
  assert.equal(closedSite('https://in.linkedin.com/jobs/view/1'), 'LinkedIn');
  assert.equal(closedSite('https://www.naukri.com/x'), 'Naukri');
  assert.equal(closedSite('https://ca.indeed.com/x'), 'Indeed');
  assert.equal(closedSite('https://notlinkedin.com'), '');
  assert.equal(closedSite('https://phoenix.com'), '');
});
test('group sheet', () => {
  const r = rowsFromSheet(
    'Timestamp,Type,Job title,Company,City,Email,Link,Notes,Your name\n1/1/2027,Job,Accountant,"ABC, Ltd",Mohali,hr@abc.in,,"Tally, GST",Aman\n1/1/2027,Referral,Developer,Infosys,Chandigarh,,,can refer,Neha\n'
  );
  assert.equal(r.jobs.length, 1);
  assert.equal(r.jobs[0].company, 'ABC, Ltd');
  assert.equal(r.jobs[0].by, 'Aman');
  assert.equal(r.friends[0].company, 'Infosys');
  assert.equal(r.friends[0].name, 'Neha');
});
test('country and keys', () => {
  assert.equal(countryOf('London, ON'), 'CA');
  assert.equal(countryOf('Bengaluru'), 'IN');
  assert.equal(countryOf('Berlin, Germany'), 'OTHER');
  assert.equal(closingDate('Apply by March 5, 2027'), 'March 5, 2027');
  assert.equal(
    jobKey({ company: 'ABC Pvt. Ltd.', title: 'PGT (Maths)', city: 'Mohali, Punjab' }),
    jobKey({ company: 'abc', title: 'pgt maths', city: 'Mohali' })
  );
});
test('a page with a form is applied to by form unless it asks for CVs by email', () => {
  const page = (foot, form) =>
    jobFromHtml(
      `<title>Office Assistant | Good Firm</title><h1>Office Assistant</h1><p>Responsibilities: filing, scheduling and answering phones. 2 years experience.</p>${form ? '<a class="btn" href="/apply?id=4"><span>Apply now</span></a>' : ''}<footer>${foot}</footer>`,
      'https://goodfirm.ca/jobs/4'
    );
  assert.equal(routeOf(page('info@goodfirm.ca', true)), 'form');
  assert.equal(routeOf(page('For accommodation <a href="mailto:hr@goodfirm.ca">contact us</a>', true)), 'form');
  assert.equal(bestEmail(page('For accommodation <a href="mailto:hr@goodfirm.ca">contact us</a>', true)), undefined);
  assert.equal(routeOf(page('Email your resume to info@goodfirm.ca', true)), 'email');
  assert.equal(bestEmail(page('Email your resume to info@goodfirm.ca', true)).side, undefined);
  const quiet = page('info@goodfirm.ca', false);
  assert.equal(routeOf(quiet), 'email');
  assert.equal(bestEmail(quiet).side, true);
});
// Place names copied from real boards on 1 January 2027
test('country from real place names', () => {
  for (const [t, c] of [
    ['San Francisco, CA', 'OTHER'],
    ['Brampton, ON, CA', 'CA'],
    ['Toronto, CA', 'CA'],
    ['Bucharest, Romania', 'OTHER'],
    ['Mexico City ', 'OTHER'],
    ['Hasselt, Belgium', 'OTHER'],
    ['Mexico City, Mumbai, India', 'IN'],
    ['British Columbia, Ontario, Alberta, Nova Scotia, New Brunswick', 'CA'],
    ['Ontario, Canada, Toronto, Ontario, Canada', 'CA'],
    ['KOHO (CAN)', 'CA'],
    ['London', 'OTHER'],
    ['London, Ontario', 'CA'],
    ['Surrey, United Kingdom', 'OTHER'],
    ['Surrey, BC', 'CA'],
    ['New York, NY', 'OTHER'],
    ['Remote - US', 'OTHER'],
    ['Remote', ''],
    ['Anywhere', ''],
    ['Toronto; New York', 'CA'],
    ['SAS Nagar, Punjab', 'IN'],
    ['Lahore, Punjab, Pakistan', 'OTHER'],
    ['Tokyo, Japan', 'OTHER'],
    ['Poland, Remote, Poland', 'OTHER'],
    // seen on live boards on 1 January 2027
    ['NYC-Privy', 'OTHER'],
    ['Michigan Remote', 'OTHER'],
    ['Remote - Georgia', 'OTHER'],
    ['DC, SF, NYC', 'OTHER'],
    ['SF, NYC, remote', 'OTHER'],
    ['United States - Remote', 'OTHER'],
    ['N/A', ''],
    ['US-Remote; US-Chicago; US-Illinois; CA-Remote; CA-Toronto', 'CA'],
    ['US-Remote; CA-Remote', 'CA'],
    ['NYC, SSF, SEA, Chicago, Toronto, US-Remote', 'CA'],
    ['San Francisco, New York, Seattle, Chicago, Remote, Toronto', 'CA'],
    ['Kitchener-Waterloo, ON; Toronto, ON', 'CA'],
    ['Canada - Remote (ON, AB, BC, or NS Only)', 'CA'],
    ['Bangalore, Karnataka', 'IN'],
    ['Bengaluru; United States', 'IN'],
    ['Bannikuppe (Bidadi), KA, India', 'IN'],
    ['Hyderabad, Pakistan', 'OTHER'],
    ['Hamilton, New Zealand', 'OTHER'],
    ['', '']
  ])
    assert.equal(countryOf(t), c, t);
  assert.equal(jobFromText('We are hiring a Clerk in Mohali. Our offices: Mohali, London, New York. hr@abc.in').country, 'IN');
});
test('real board answers keep country, place and pay', () => {
  const a = dress(
    boardJobs(
      { ats: 'ashby', token: 'koho' },
      {
        jobs: [
          {
            id: 'x',
            title: 'Senior Legal Counsel',
            location: 'KOHO',
            secondaryLocations: [],
            isRemote: true,
            workplaceType: 'Remote',
            isListed: true,
            address: { postalAddress: { addressCountry: 'Canada' } },
            publishedAt: '2026-11-09T22:38:05.828+00:00',
            jobUrl: 'https://jobs.ashbyhq.com/koho/x',
            applyUrl: 'https://jobs.ashbyhq.com/koho/x/application',
            descriptionPlain: 'For any questions contact talent@koho.ca.'
          }
        ]
      }
    )[0]
  );
  assert.deepEqual([a.country, a.mode, a.emails.length, routeOf(a)], ['CA', 'remote', 0, 'form']);
  const g = boardJobs(
    { ats: 'greenhouse', token: 'hootsuite' },
    {
      jobs: [
        {
          id: 8463303,
          title: 'Senior Recruiter',
          company_name: 'Hootsuite',
          location: { name: 'Ontario, Canada, Toronto, Ontario, Canada' },
          absolute_url: 'https://job-boards.greenhouse.io/hootsuite/jobs/8463303',
          content: '',
          first_published: '2026-12-08T10:35:16-05:00',
          metadata: [
            {
              name: 'Pay Range - Applicant - Canada',
              value: { unit: 'CAD', max_value: '109800.0', min_value: '78400.0' },
              value_type: 'currency_range'
            },
            { name: 'Pay Range - Applicant - US', value: null, value_type: 'currency_range' }
          ]
        }
      ]
    }
  )[0];
  assert.equal(g.salary, 'CAD 78,400 to 109,800');
  const l = boardJobs({ ats: 'lever', token: 'x' }, [
    {
      id: '1',
      text: 'Clerk',
      country: 'US',
      categories: { location: 'New York', allLocations: ['New York', 'Toronto'] },
      hostedUrl: 'https://jobs.lever.co/x/1'
    }
  ])[0];
  assert.deepEqual([l.country, l.city], ['CA', 'New York; Toronto']);
});
test('a country in the title does not move a job that has a place', () => {
  const g = (title, place) =>
    boardJobs(
      { ats: 'greenhouse', token: 'x' },
      { jobs: [{ id: 1, title, location: { name: place }, absolute_url: 'https://x.com/1' }] }
    )[0].country;
  assert.equal(g('Manager, Communications (West, Canada & Social Impact)', 'United States - Remote'), 'OTHER');
  assert.equal(g('Account Manager, Canada', 'Remote'), 'CA');
});
