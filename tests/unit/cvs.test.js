import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCv } from '../../src/core/parse-cv.js';

// Invented people; the layouts are the common ones: a Word table of marks, sentences instead of entries, a bio-data sheet
const exp = p => p.experience.map(e => [e.title, e.company, e.city, e.start, e.end]);
const edu = p => p.education.map(e => [e.degree, e.school, e.city, e.end, e.grade]);

test('an Indian CV with a table of marks and jobs told in sentences', () => {
  const p = parseCv(`CURRICULUM VITAE

MANPREET KAUR
Address: H.No. 245, Ward No. 7, Kharar, Distt. Mohali, Punjab - 140301
Contact No.: +91-98765-43210
E-mail: manpreet.kaur96@example.com

CAREER OBJECTIVE
To work in a progressive organisation where I can utilise my skills.

EDUCATIONAL QUALIFICATION
Examination | Board/University | Year | Percentage
B.Com | Panjab University, Chandigarh | 2018 | 68%
12th | Commerce | P.S.E.B. | 2015 | 74%
10th\tP.S.E.B.\t2013\t81%

PROFESSIONAL QUALIFICATION
Diploma in Computer Applications (DCA) from C-DAC Mohali, 2019

WORK EXPERIENCE
1. Worked as Accounts Assistant with Bansal Steel Traders, Rajpura from June 2019 to March 2021.
2. Presently working as Accountant in Green City Developers, Kharar since April 2021.

JOB RESPONSIBILITIES
• Preparing GST returns and e-way bills
• Maintaining books in Tally Prime

COMPUTER SKILLS
MS Office, Tally Prime, Internet

PERSONAL DETAILS
Father's Name: S. Balwinder Singh
Date of Birth: 12/08/1996
Languages Known: English, Hindi, Punjabi

DECLARATION
I hereby declare that the above information is true to the best of my knowledge.
Place: Kharar                                   (Manpreet Kaur)`);
  assert.equal(p.name, 'Manpreet Kaur');
  assert.equal(p.city, 'Kharar');
  assert.deepEqual(exp(p), [
    ['Accountant', 'Green City Developers', 'Kharar', '2021-04', 'present'],
    ['Accounts Assistant', 'Bansal Steel Traders', 'Rajpura', '2019-06', '2021-03']
  ]);
  assert.deepEqual(p.experience[0].bullets, ['Preparing GST returns and e-way bills', 'Maintaining books in Tally Prime']);
  assert.deepEqual(edu(p), [
    ['B.Com', 'Panjab University', 'Chandigarh', '2018', '68%'],
    ['12th, Commerce', 'P.S.E.B.', '', '2015', '74%'],
    ['10th', 'P.S.E.B.', '', '2013', '81%'],
    ['Diploma in Computer Applications (DCA)', 'C-DAC Mohali', 'Mohali', '2019', '']
  ]);
  assert.deepEqual(p.skills, ['MS Office', 'Tally Prime', 'Internet']);
  assert.deepEqual(
    p.languages.map(l => l.name),
    ['English', 'Hindi', 'Punjabi']
  );
  assert.equal(p.family, 'finance');
  assert.deepEqual(p.leftover, []);
});

test('an engineer: brackets in skills, a score out of ten, the level of a certificate', () => {
  const p = parseCv(`Rohit Sharma
Senior Software Engineer
Bengaluru, India | +91 98123 45678 | rohit.sharma@example.com | linkedin.com/in/rohitsharma-dev

TECHNICAL SKILLS
Languages: Java, Python, SQL
Cloud: AWS (EC2, S3, Lambda), Docker

PROFESSIONAL EXPERIENCE

Flipkart, Bengaluru                                                       Jul 2021 – Present
Senior Software Engineer
• Designed order tracking service handling 12k requests per second
Infosys Ltd, Mysuru                                                     Aug 2017 – Jun 2021
Software Engineer
• Built REST APIs for a US insurance client using Java 8

EDUCATION
B.Tech, Computer Science and Engineering                                     2013 – 2017
Thapar Institute of Engineering and Technology, Patiala        CGPA: 8.2/10

CERTIFICATIONS
AWS Certified Solutions Architect – Associate (2022)
Java SE 11 Developer - Oracle, 2020`);
  assert.deepEqual(exp(p), [
    ['Senior Software Engineer', 'Flipkart', 'Bengaluru', '2021-07', 'present'],
    ['Software Engineer', 'Infosys Ltd', 'Mysuru', '2017-08', '2021-06']
  ]);
  assert.deepEqual(edu(p), [
    [
      'B.Tech, Computer Science and Engineering',
      'Thapar Institute of Engineering and Technology',
      'Patiala',
      '2017',
      'CGPA: 8.2/10'
    ]
  ]);
  assert.ok(p.skills.includes('AWS (EC2, S3, Lambda)') && p.skills.includes('Docker') && p.skills.includes('Java'));
  assert.deepEqual(
    p.certs.map(c => [c.name, c.by, c.date]),
    [
      ['AWS Certified Solutions Architect \u2013 Associate', '', '2022'],
      ['Java SE 11 Developer', 'Oracle', '2020']
    ]
  );
});

test('a Canadian resume keeps the area code and the whole name of the diploma', () => {
  const p = parseCv(`JASLEEN GILL
Brampton, ON L6Y 2N4 | (647) 555-0188 | jasleen.gill@example.ca

EXPERIENCE
Customer Service Representative
Walmart Canada, Brampton, ON
May 2023 to Present
- Serve 80+ customers per shift

Cashier, FreshCo, Mississauga, ON
09/2021 - 04/2023
- Trained 5 new cashiers

EDUCATION
Diploma, Business Administration - Marketing
Sheridan College, Mississauga, ON
2019 - 2021

VOLUNTEER EXPERIENCE
Food bank helper, Knights Table, Brampton, 2022

REFERENCES
Available upon request`);
  assert.equal(p.phone, '(647) 555-0188');
  assert.equal(p.country, 'CA');
  assert.deepEqual(exp(p), [
    ['Customer Service Representative', 'Walmart Canada', 'Brampton', '2023-05', 'present'],
    ['Cashier', 'FreshCo', 'Mississauga', '2021-09', '2023-04']
  ]);
  assert.deepEqual(edu(p), [['Diploma, Business Administration - Marketing', 'Sheridan College', 'Mississauga', '2021', '']]);
  assert.deepEqual(p.leftover, ['Volunteer experience: Food bank helper, Knights Table, Brampton, 2022']); // never lost
});

test('a teacher with labels for each job and degrees told in sentences', () => {
  const p = parseCv(`RAVINDER PAL SINGH
M.Sc. (Mathematics), B.Ed.
TGT Mathematics
Mobile: 9814012345   Email: ravinder.maths@example.com
#1123, Sector 20-B, Chandigarh

Employment History
Organization: DAV Public School, Sector 8, Chandigarh
Designation: TGT Mathematics
Duration: April 2018 to till date
Responsibilities: Teaching Maths to classes VI-X, exam duty

Organization: St. Soldier International School, Mohali
Designation: Mathematics Teacher
Duration: April 2015 – March 2018

Academic Record
M.Sc. Mathematics from Kurukshetra University in 2013 with 71.4%
B.Ed. from Panjab University in 2014 with first division
B.Sc. (Non-Medical) from Kurukshetra University in 2011 with 69%

Achievements
100% result in class X board exam for 4 years
Best Teacher Award 2022

Hobbies
Reading, Cricket`);
  assert.deepEqual(exp(p), [
    ['TGT Mathematics', 'DAV Public School', 'Chandigarh', '2018-04', 'present'],
    ['Mathematics Teacher', 'St. Soldier International School', 'Mohali', '2015-04', '2018-03']
  ]);
  assert.deepEqual(
    edu(p).map(([a, b, , d, e]) => [a, b, d, e]),
    [
      ['M.Sc. Mathematics', 'Kurukshetra University', '2013', '71.4%'],
      ['B.Ed.', 'Panjab University', '2014', 'first division'],
      ['B.Sc. (Non-Medical)', 'Kurukshetra University', '2011', '69%']
    ]
  );
  assert.deepEqual(p.awards, ['100% result in class X board exam for 4 years', 'Best Teacher Award 2022']);
});

test('a bio-data sheet of labels', () => {
  const p = parseCv(`BIO-DATA
Name : Harjit Singh
Father's Name : Gurdev Singh
D.O.B. : 05-03-1985
Address : Village Bhabat, Zirakpur, Punjab
Mobile No. : 7888812345
Post Applied For : Heavy Vehicle Driver
Qualification : 10th Pass
Experience : 12 years heavy vehicle driving
Licence : HMV valid till 2031
Languages : Punjabi, Hindi
Last Company : Sahara Transport, Ludhiana (2016 to 2025)`);
  assert.equal(p.name, 'Harjit Singh');
  assert.equal(p.headline, 'Heavy Vehicle Driver');
  assert.equal(p.city, 'Zirakpur');
  assert.equal(p.phone, '7888812345');
  assert.deepEqual(exp(p), [['', 'Sahara Transport', 'Ludhiana', '2016', '2025']]);
  assert.deepEqual(edu(p), [['10th Pass', '', '', '', '']]);
  assert.equal(p.summary, '12 years heavy vehicle driving');
  assert.equal(p.extra.licence, 'HMV valid till 2031');
  assert.deepEqual(
    p.languages.map(l => l.name),
    ['Punjabi', 'Hindi']
  );
  assert.equal(p.family, 'service');
  assert.deepEqual(p.skills, []);
});

test('headings in the words Indian CVs use', () => {
  const p = parseCv(`Pooja Rani
pooja@example.com
Career Summary
Office worker with five years in schools.
Organisational Experience
Office Assistant, ABC Public School, Ambala (2019 - 2024)
Academic & Professional Qualifications
BA, Kurukshetra University, 2018
IT Skills
MS Word, MS Excel
Linguistic Proficiency
Hindi, English
Personal Dossier
Date of Birth: 1 Jan 1997
Hobbies
Singing`);
  assert.deepEqual(exp(p), [['Office Assistant', 'ABC Public School', 'Ambala', '2019', '2024']]);
  assert.deepEqual(
    edu(p).map(e => e.slice(0, 2)),
    [['BA', 'Kurukshetra University']]
  );
  assert.deepEqual(p.skills, ['MS Word', 'MS Excel']);
  assert.equal(p.languages.length, 2);
  assert.match(p.summary, /five years/);
});
const rows = p => p.education.map(e => [e.degree, e.school, e.end, e.grade]);
test('layout: jobs and marks in tables', () => {
  const p = parseCv(`Neha Verma
neha.v@example.com  |  +91 99887 76655  |  Ambala City

Career Objective: Seeking a challenging position in an organisation.

Work Experience:
S.No | Organisation | Designation | Duration
1 | Kingfisher Public School, Ambala | Receptionist cum Clerk | Jan 2019 - Mar 2022
2 | Apex Diagnostic Centre, Ambala Cantt | Front Desk Executive | Apr 2022 - Present

Education:
Class | Board / University | Year of Passing | %age
B.A. | Kurukshetra University | 2018 | 58
10+2 | HBSE | 2015 | 72
Matric | HBSE | 2013 | 69

Computer Knowledge:
Basic knowledge of computer, MS Word, Excel, Internet, Typing speed 35 wpm
Languages:
Hindi (Read, Write, Speak)
English (Read, Write)`);
  assert.deepEqual(exp(p), [
    ['Front Desk Executive', 'Apex Diagnostic Centre', 'Ambala Cantt', '2022-04', 'present'],
    ['Receptionist cum Clerk', 'Kingfisher Public School', 'Ambala', '2019-01', '2022-03']
  ]);
  assert.deepEqual(
    p.experience.map(e => e.bullets.length),
    [0, 0]
  );
  assert.deepEqual(rows(p), [
    ['B.A.', 'Kurukshetra University', '2018', '58%'],
    ['10+2', 'HBSE', '2015', '72%'],
    ['Matric', 'HBSE', '2013', '69%']
  ]);
  assert.equal(p.family, 'office');
});
test('layout: the dates stand first', () => {
  const p = parseCv(`AMIT KUMAR
Sales Professional
Patiala | 98140-00000 | amit.sales@example.com

WORK HISTORY
Sep 2019 – Aug 2021: Sales Executive, Airtel, Patiala
Achieved 110% of monthly target for 8 months
Handled 45 retailers
Sep 2021 – Present: Area Sales Manager, Patanjali Foods Ltd., Patiala
Lead a team of 6 executives
Opened 3 new distributors

EDUCATION
2016 – 2019: BBA, Punjabi University, Patiala (62%)
2016: 12th (Commerce), PSEB, 70%`);
  assert.deepEqual(exp(p), [
    ['Area Sales Manager', 'Patanjali Foods Ltd.', 'Patiala', '2021-09', 'present'],
    ['Sales Executive', 'Airtel', 'Patiala', '2019-09', '2021-08']
  ]);
  assert.deepEqual(
    p.experience.map(e => e.bullets.length),
    [2, 2]
  );
  assert.deepEqual(rows(p), [
    ['BBA', 'Punjabi University', '2019', '62%'],
    ['12th (Commerce)', 'PSEB', '2016', '70%']
  ]);
  assert.equal(p.family, 'sales');
});
test('layout: sentences with full dates', () => {
  const p = parseCv(`SUNITA DEVI
E-mail: sunita.d@example.com
Mob: 9416000000

Objective: To grow with a reputed bank.

Experience:
Worked with HDFC Bank, Karnal as Relationship Officer from 12-06-2017 to 31-03-2020.
Working with Axis Bank, Karnal as Assistant Manager since 01-04-2020.
Key Responsibilities:
Opening of accounts and cross selling
Resolving customer queries

Academic Qualifications:
MBA (Finance) from MDU Rohtak in 2017 – 65%
B.Com from KUK in 2015 – 61%

Strengths: Team player, Quick learner`);
  assert.deepEqual(exp(p), [
    ['Assistant Manager', 'Axis Bank', 'Karnal', '2020-04', 'present'],
    ['Relationship Officer', 'HDFC Bank', 'Karnal', '2017-06', '2020-03']
  ]);
  assert.deepEqual(
    p.experience.map(e => e.bullets.length),
    [2, 0]
  );
  assert.deepEqual(rows(p), [
    ['MBA (Finance)', 'MDU Rohtak', '2017', '65%'],
    ['B.Com', 'KUK', '2015', '61%']
  ]);
  assert.equal(p.family, 'office');
});
test('layout: internship, projects and certificates', () => {
  const p = parseCv(`Karan Singh
Mohali, Punjab
karan.s@example.com | 70090 11223 | github.com/karans

OBJECTIVE
BCA graduate looking for a start as a web developer.

INTERNSHIP
Web Development Intern – Webkul Academy, Mohali
June 2024 – August 2024
• Built a hostel booking page in React
• Fixed 30 bugs in PHP code

PROJECTS
Hostel Booking System (React, Node.js, MongoDB)
• Online booking with payment gateway
Library Management | PHP, MySQL | 2023
• Issue and return of books with fine calculation

EDUCATION
Bachelor of Computer Applications (BCA)
Chandigarh University, Gharuan
2021 – 2024 | CGPA 7.9
Senior Secondary (Non-Medical), Govt. Sr. Sec. School, Kharar, 2021, 82.4%

SKILLS
HTML, CSS, JavaScript, React, Node.js, PHP, MySQL, Git
CERTIFICATES
Responsive Web Design – freeCodeCamp (2023)
Python for Everybody, Coursera, 2022
EXTRA CURRICULAR ACTIVITIES
NSS volunteer for 2 years
Won inter-college quiz 2023`);
  assert.deepEqual(exp(p), [['Web Development Intern', 'Webkul Academy', 'Mohali', '2024-06', '2024-08']]);
  assert.deepEqual(
    p.experience.map(e => e.bullets.length),
    [2]
  );
  assert.deepEqual(rows(p), [
    ['Bachelor of Computer Applications (BCA)', 'Chandigarh University', '2024', 'CGPA 7.9'],
    ['Senior Secondary (Non-Medical)', 'Govt. Sr. Sec. School', '2021', '82.4%']
  ]);
  assert.equal(p.family, 'it');
});
test('layout: labels for every job, and a registration', () => {
  const p = parseCv(`GURLEEN KAUR
Staff Nurse
H. No 12, Phase 3B2, Mohali
+91 62830 55555
gurleen.nurse@example.com

PROFILE SUMMARY
Registered nurse with 5 years in ICU and emergency.

PROFESSIONAL EXPERIENCE
Name of Hospital: Fortis Hospital, Mohali
Position: Staff Nurse (ICU)
Period: July 2021 to Present
Duties:
- Care of 2 ventilated patients per shift
- Medication and charting

Name of Hospital: Max Hospital, Mohali
Position: Staff Nurse
Period: Jan 2020 to June 2021

PROFESSIONAL QUALIFICATION
GNM from Punjab Nurses Registration Council, 2016-2019

REGISTRATION
Punjab Nurses Registration Council, Reg. No. 123456

TRAINING & CERTIFICATIONS
BLS, American Heart Association, 2025
ACLS, 2025`);
  assert.deepEqual(exp(p), [
    ['Staff Nurse (ICU)', 'Fortis Hospital', 'Mohali', '2021-07', 'present'],
    ['Staff Nurse', 'Max Hospital', 'Mohali', '2020-01', '2021-06']
  ]);
  assert.deepEqual(
    p.experience.map(e => e.bullets.length),
    [2, 0]
  );
  assert.deepEqual(rows(p), [['GNM', 'Punjab Nurses Registration Council', '2019', '']]);
  assert.equal(p.family, 'health');
});
test('more about those layouts', () => {
  const p = parseCv(
    'Karan Singh\nkaran@example.com\nPROJECTS\nHostel Booking (React, Node.js)\n\u2022 Online booking\nLibrary Management | PHP, MySQL | 2023\n\u2022 Issue and return\nLANGUAGES\nHindi (Read, Write, Speak)\nEnglish (Read, Write)\nREGISTRATION\nState Nurses Council, Reg. No. 1234'
  );
  assert.deepEqual(
    p.projects.map(x => [x.name, x.date, x.bullets.length]),
    [
      ['Hostel Booking (React, Node.js)', '', 1],
      ['Library Management (PHP, MySQL)', '2023', 1]
    ]
  );
  assert.deepEqual(
    p.languages.map(l => [l.name, l.level]),
    [
      ['Hindi', 'Read, Write, Speak'],
      ['English', 'Read, Write']
    ]
  );
  assert.equal(p.extra.reg, 'State Nurses Council, Reg. No. 1234');
});
