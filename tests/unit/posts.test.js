import test from 'node:test';
import assert from 'node:assert/strict';
import { jobFromText, jobFromHtml, forRole, dress, scamSigns } from '../../src/core/parse-job.js';
import { nearestRole } from '../../src/core/match.js';
import { SAMPLES } from '../../src/core/profile.js';
import { CITY_RX } from '../../src/core/parse-cv.js';
import { countryOf } from '../../src/core/place.js';

// Invented posts, written the way they really arrive on WhatsApp, LinkedIn, Instagram and in newspapers
const POSTS = [
  [
    'WhatsApp bold marks and labels',
    `*URGENT HIRING* 🔥🔥
*Position:* Accountant (Male/Female)
*Company:* Gupta Traders, Zirakpur
*Salary:* 18k-25k + incentives
*Exp:* 1-3 yrs
Interested candidates can WhatsApp CV on 9876543210 or mail guptatraders.hr@gmail.com
Forward to your friends & family 🙏`,
    {
      title: 'Accountant',
      company: 'Gupta Traders',
      city: 'Zirakpur',
      country: 'IN',
      salary: /^18k-25k/,
      min: 1,
      email: 'guptatraders.hr@gmail.com'
    }
  ],
  [
    'emoji in place of labels',
    `Hiring Alert 🚨

We're looking for a Digital Marketing Executive at BrightLeaf Media!

📍 Mohali, Phase 8B
💼 2+ years
💰 Up to 6 LPA
🕒 Immediate joiner

Drop your resume at careers [at] brightleafmedia [dot] com with subject "DME - Mohali"

#hiring #digitalmarketing #mohalijobs`,
    {
      title: 'Digital Marketing Executive',
      company: 'BrightLeaf Media',
      city: /^Mohali/,
      salary: 'Up to 6 LPA',
      min: 2,
      email: 'careers@brightleafmedia.com'
    }
  ],
  [
    'numbered list of posts',
    `Dear Connections,

Greetings from Infinite Softech!

We have openings for below positions for our Chandigarh IT Park office:

1. Java Developer (3-5 yrs)
2. QA Engineer (2-4 yrs)
3. HR Recruiter (0-1 yr)

Please share your updated CV on hr@infinitesoftech.in / 0172-4567890

Regards,
Pooja Verma
HR Manager`,
    {
      title: 'Java Developer',
      roles: ['Java Developer', 'QA Engineer', 'HR Recruiter'],
      company: 'Infinite Softech',
      city: 'Chandigarh',
      email: 'hr@infinitesoftech.in'
    }
  ],
  [
    'school walk-in',
    `WALK IN INTERVIEW
ST. XAVIER'S CONVENT SCHOOL, PANCHKULA
Requires PGT Maths, TGT Science, PRT English (Female preferred)
Qualification: B.Ed mandatory
Date: 5th Jan 2027, 10 am
Email: principal.sxcs@gmail.com
Salary as per govt norms`,
    {
      title: 'PGT Maths',
      roles: ['PGT Maths', 'TGT Science', 'PRT English'],
      company: /^St\. Xavier's Convent School$/i,
      city: 'Panchkula',
      salary: '',
      email: 'principal.sxcs@gmail.com'
    }
  ],
  [
    'Canadian warehouse job',
    `Now Hiring: Warehouse Associate
Location: Brampton, ON
Pay: $21.50/hr
Shift: Nights
Apply by sending resume to jobs@northstarlogistics.ca
Must be legally entitled to work in Canada`,
    {
      title: 'Warehouse Associate',
      city: 'Brampton, ON',
      country: 'CA',
      salary: '$21.50/hr',
      email: 'jobs@northstarlogistics.ca'
    }
  ],
  [
    'LinkedIn share of a job',
    `We're #hiring a new Senior Accountant in Toronto, Ontario. Apply today or share this post with your network.
Maple Ledger Inc. · Full-time
https://www.linkedin.com/jobs/view/1234567890`,
    { title: 'Senior Accountant', company: 'Maple Ledger Inc.', city: /^Toronto/, country: 'CA' }
  ],
  [
    'Hindi',
    `आवश्यकता है
पद: कंप्यूटर ऑपरेटर
स्थान: मोहाली
वेतन: 15000
ईमेल: office@sharmacomputers.in
संपर्क: 98140 12345`,
    { title: 'कंप्यूटर ऑपरेटर', city: 'Mohali', country: 'IN', salary: '15000', email: 'office@sharmacomputers.in' }
  ],
  [
    'Punjabi',
    `ਲੋੜ ਹੈ
ਪੋਸਟ: ਅਕਾਊਂਟੈਂਟ
ਸਕੂਲ: ਗੁਰੂ ਨਾਨਕ ਪਬਲਿਕ ਸਕੂਲ
ਥਾਂ: ਲੁਧਿਆਣਾ
ਤਨਖਾਹ: 20000
ਈਮੇਲ: gnps.ldh@gmail.com`,
    { title: 'ਅਕਾਊਂਟੈਂਟ', company: 'ਗੁਰੂ ਨਾਨਕ ਪਬਲਿਕ ਸਕੂਲ', city: 'Ludhiana', country: 'IN', salary: '20000' }
  ],
  [
    'newspaper in one breath',
    'Required Receptionist Cum Computer Operator for a reputed clinic in Sector 20 Panchkula. Female, 1 yr exp. Salary 12-15k. Mail CV drkapoorclinic@yahoo.co.in or call 99150xxxxx',
    {
      title: 'Receptionist Cum Computer Operator',
      city: 'Panchkula',
      salary: '12-15k',
      min: 1,
      email: 'drkapoorclinic@yahoo.co.in'
    }
  ],
  [
    'Instagram picture with bullets',
    `WE ARE HIRING
Pixel Nest Studio
• Graphic Designer
• Video Editor
• Social Media Executive
Experience: 1 - 2 Years
Work from office: Industrial Area Phase 7, Mohali
Send your CV & portfolio:
hello@pixelneststudio.com`,
    {
      title: 'Graphic Designer',
      roles: ['Graphic Designer', 'Video Editor', 'Social Media Executive'],
      company: 'Pixel Nest Studio',
      city: 'Mohali',
      min: 1,
      email: 'hello@pixelneststudio.com'
    }
  ],
  [
    'comma list behind a label',
    `Job Openings at Sunrise Hospital, Ambala Cantt
Positions: Staff Nurse, Lab Technician, Pharmacist
Salary: Rs. 18,000 - 30,000 per month
Apply: hr@sunrisehospitalambala.com`,
    {
      title: 'Staff Nurse',
      roles: ['Staff Nurse', 'Lab Technician', 'Pharmacist'],
      company: 'Sunrise Hospital',
      city: /^Ambala/,
      salary: /^Rs\. 18,000 - 30,000 per month$/,
      email: 'hr@sunrisehospitalambala.com'
    }
  ],
  [
    'recruiter on LinkedIn',
    `Hi everyone! I'm hiring 🙂

Role – Python Developer
Exp – 4 to 6 Years
Location – Remote / Bangalore
Notice Period – Immediate to 15 days
CTC – 15-20 LPA

Share profiles at ritika.s@talentbridge.co.in`,
    {
      title: 'Python Developer',
      city: /Bangalore/,
      country: 'IN',
      min: 4,
      salary: '15-20 LPA',
      email: 'ritika.s@talentbridge.co.in'
    }
  ],
  [
    'sentence with the company first',
    `Maple Grove Dental Clinic is hiring a full-time Dental Receptionist in Surrey, BC.
$22-$26 per hour. 1 year of experience preferred.
Email resume to office@maplegrovedental.ca`,
    {
      title: /^(Full-time )?Dental Receptionist$/i,
      company: 'Maple Grove Dental Clinic',
      city: /^Surrey/,
      country: 'CA',
      salary: '$22-$26 per hour',
      min: 1,
      email: 'office@maplegrovedental.ca'
    }
  ],
  [
    'no exaggerated title',
    `Hello all,
We are expanding our team! If you are passionate about sales, write to us at join@zenithmotors.in
Zenith Motors Pvt Ltd, Karnal`,
    { title: '', company: /Zenith Motors Pvt Ltd/, city: 'Karnal', email: 'join@zenithmotors.in' }
  ],
  [
    'vacancy lines with counts',
    `Vacancy Vacancy Vacancy
Delhi Public Academy, Karnal
Drivers - 2 posts
Peon - 1 post
Librarian - 1 post
Last date: 15 January 2027
dpa.karnal@gmail.com`,
    {
      title: 'Driver',
      roles: ['Driver', 'Peon', 'Librarian'],
      company: 'Delhi Public Academy',
      city: 'Karnal',
      closes: '15 January 2027'
    }
  ]
];
for (const [name, text, want] of POSTS)
  test(name, () => {
    const j = jobFromText(text);
    for (const k of ['title', 'company', 'city', 'country', 'salary', 'closes'])
      if (k in want) (want[k] instanceof RegExp ? assert.match : assert.equal)(j[k], want[k], k);
    if (want.min != null) assert.equal(j.years?.min, want.min, 'years');
    if (want.email)
      assert.deepEqual(
        j.emails.map(e => e.email),
        [want.email]
      );
    if (want.roles) assert.deepEqual(j.roles, want.roles);
    else assert.equal(j.roles, undefined, 'no list of posts');
  });
test('every town the reader knows has a country', () => {
  const towns = CITY_RX.source
    .replace(/^\\b\(|\)\\b$/g, '')
    .replace('ambala(?: cantt)?', 'ambala|ambala cantt')
    .replace('st\\.? catharines', 'st. catharines')
    .split('|');
  assert.ok(towns.length > 100);
  assert.deepEqual(
    towns.filter(x => x !== 'london' && !['IN', 'CA'].includes(countryOf(x))),
    []
  );
});
// More invented posts, kept short: [text, title or list of openings, company, city]
for (const [text, title, company, city] of [
  [
    'Ritika Sharma\n\u2022 2nd\nTalent Acquisition Specialist at TalentBridge | Hiring for IT\n3d \u2022 Edited \u2022\n\nHi Connections\nWe are #hiring for the role of *React Native Developer* for one of our clients.\nLocation: Gurugram (Hybrid)\nritika.sharma@talentbridge.in',
    'React Native Developer',
    'TalentBridge',
    'Gurugram'
  ],
  [
    'Urgent Requirement\nTele Caller (Female) - 5 Nos\nBack Office Executive - 2 Nos\nOffice Boy - 1\nLocation- Industrial Area Phase 2 Chandigarh\nhrd@royalgroup.co.in',
    ['Tele Caller', 'Back Office Executive', 'Office Boy'],
    '',
    'Industrial Area Phase 2 Chandigarh'
  ],
  [
    'VACANCY: ASSISTANT MANAGER \u2013 OPERATIONS\nHilltop Resorts, Shimla\nExp 5-8 yrs',
    'Assistant Manager \u2013 Operations',
    'Hilltop Resorts',
    'Shimla'
  ],
  [
    'Hi All, My team at Zentrix is hiring for Senior Consultant - SAP FICO. Location is Bengaluru / Hyderabad.',
    'Senior Consultant',
    'Zentrix',
    'Bengaluru'
  ],
  [
    "We're looking for passionate people to join our growing family!\nOpen roles:\n- Sales Executive\n- Store Manager\n- Cashier\nWalk in with your CV at Elante Mall, Chandigarh",
    ['Sales Executive', 'Store Manager', 'Cashier'],
    '',
    'Chandigarh'
  ],
  [
    'Required urgently for a CBSE affiliated school at Derabassi\n1. TGT (Maths)\n2. TGT (SST)\n3. Transport Incharge\n4. Accountant (Tally)\nAttractive salary for deserving candidates',
    ['TGT (Maths)', 'TGT (SST)', 'Transport Incharge', 'Accountant (Tally)'],
    '',
    'Derabassi'
  ],
  [
    'Zentrix BPM Hiring | Process Executive | Any Graduate | 2025, 2026 pass outs | Mohali | Salary 3.5 LPA',
    'Process Executive',
    'Zentrix BPM',
    'Mohali'
  ],
  [
    'Our client, a leading pharma company in Baddi (HP), requires Production Supervisor with 3-5 yrs exp.\nRegards\nPrime Consultants',
    'Production Supervisor',
    'Prime Consultants',
    'Baddi'
  ],
  [
    'Job title\nJunior Accountant\nCompany\nMaple Leaf Bookkeeping\nLocation\nMississauga, ON\nSalary\n$20 - $23 an hour',
    'Junior Accountant',
    'Maple Leaf Bookkeeping',
    'Mississauga, ON'
  ],
  ['Seeking an experienced bookkeeper for our Brampton office. Part time at $25/hour.', 'Bookkeeper', '', 'Brampton'],
  [
    'Urgent opening for Sr. Accountant / Accounts Manager in Derabassi based Manufacturing unit',
    'Sr. Accountant / Accounts Manager',
    '',
    'Derabassi'
  ],
  [
    "We're Hiring! Join Our Team at Caf\u00e9 Mocha, Sector 35 Chandigarh. Position: Barista & Cashier. Salary: 14,000 - 18,000.",
    ['Barista', 'Cashier'],
    'Caf\u00e9 Mocha',
    'Chandigarh'
  ],
  [
    "WE'RE\nHIRING\nJOIN OUR TEAM\ne Interior Designer\ne Site Supervisor\ne 3D Visualizer\nSector 70, Mohali",
    ['Interior Designer', 'Site Supervisor', '3D Visualizer'],
    '',
    'Mohali'
  ],
  ['Truck Driver AZ needed. Long haul USA-Canada. Brampton yard.', 'Truck Driver AZ', '', 'Brampton'],
  ['Humein apne showroom ke liye ek Sales Girl chahiye, Zirakpur VIP Road. Salary 12-14k.', 'Sales Girl', '', 'Zirakpur'],
  [
    'Opening for Radiographer, OT Technician & Staff Nurse at City Heart Hospital, Kurukshetra.',
    ['Radiographer', 'OT Technician', 'Staff Nurse'],
    'City Heart Hospital',
    'Kurukshetra'
  ],
  [
    'Require Teachers\nLittle Angels High School, Yamunanagar\nPGT Chemistry, PGT Economics\nTGT Hindi\nlittleangelsynr@gmail.com',
    ['PGT Chemistry', 'PGT Economics', 'TGT Hindi'],
    'Little Angels High School',
    'Yamunanagar'
  ],
  [
    'Dear friends, our school (Sunshine Public School, Mohali) needs one Computer Teacher (TGT) and one Librarian from April.',
    ['Computer Teacher (TGT)', 'Librarian'],
    'Sunshine Public School',
    'Mohali'
  ],
  [
    'We at Himalayan Herbs are in search of a Production Chemist for our Kala Amb unit.',
    'Production Chemist',
    'Himalayan Herbs',
    'Kala Amb'
  ],
  [
    "Seeking Registered Nurse (RN) \u2013 ICU\nSt. Mary's General Hospital, Kitchener, ON",
    'Registered Nurse (RN)',
    "St. Mary's General Hospital",
    'Kitchener'
  ],
  // A single post with its duties under it is not a list of posts
  [
    'Hiring Accountant\n\u2022 Maintain books in Tally\n\u2022 Work with auditors and managers\n\u2022 File GST returns\nABC Traders, Ambala',
    'Accountant',
    'ABC Traders',
    'Ambala'
  ],
  ['Looking for a developer with Python and SQL. Write to hr@abc.in', 'Developer', '', '']
])
  test(text.slice(0, 44).replace(/\n/g, ' '), () => {
    const j = jobFromText(text);
    assert.deepEqual(
      [j.title, j.roles, j.company, j.city],
      [[].concat(title)[0], Array.isArray(title) ? title : undefined, company, city]
    );
  });

test('of several openings the one nearest to the person is marked', () => {
  const j = jobFromText('Open positions\n1. Java Developer (3-5 yrs)\n2. Accountant (1-2 yrs)\n3. Receptionist\nhr@abc.in');
  assert.deepEqual(j.roles, ['Java Developer', 'Accountant', 'Receptionist']);
  assert.equal(nearestRole(SAMPLES.finance, j.roles), 'Accountant');
  assert.deepEqual(forRole(j, 'Accountant'), { title: 'Accountant', years: { min: 1, max: 2 } });
  assert.equal(forRole(j, 'Receptionist').years, null);
  const { roles, ...kept } = { ...j, ...forRole(j, 'Receptionist') };
  assert.equal(dress(kept).years, null);
  assert.equal(
    nearestRole({ ...SAMPLES.finance, headline: '', targetRoles: [], experience: [], family: '' }, ['Cook', 'Driver']),
    'Cook'
  );
});
test('a careers page that lists its openings', () => {
  const j = jobFromHtml(
    '<title>Careers | Webnauts</title><h1>Join us</h1><h2>Current openings</h2><ul><li>PHP Developer</li><li>SEO Executive</li></ul><p>Send your CV to careers@webnauts.in</p>',
    'https://webnauts.in/careers'
  );
  assert.deepEqual(j.roles, ['PHP Developer', 'SEO Executive']);
  const one = jobFromHtml(
    '<title>Senior Accountant</title><h1>Senior Accountant</h1><p>Duties and requirements. Apply now.</p><h3>Other jobs</h3><ul><li>PHP Developer</li><li>SEO Executive</li></ul>',
    'https://webnauts.in/job/1'
  );
  assert.equal(one.title, 'Senior Accountant');
  assert.equal(one.roles, undefined);
});
test('a fee is noticed even beside "no experience", and "no fee" is not one', () => {
  const s = text => scamSigns({ title: '', text, emails: [] });
  assert.ok(s('Data Entry. Work from home\nNo experience\nRegistration fee 500').includes('fee'));
  assert.ok(s('No experience needed, registration fee 500 only').includes('fee'));
  assert.ok(s('Visa + ticket free. Pay service charge 40,000 after selection').includes('fee'));
  for (const t of [
    'No registration fee',
    'We never charge any fees for training',
    "We don't ask for money or any security deposit",
    'without any joining or training charges'
  ])
    assert.ok(!s(t).includes('fee'), t);
});
