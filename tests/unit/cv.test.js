import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCv, parseLinkedIn } from '../../src/core/parse-cv.js';
const CV1 = `HARPREET KAUR
PGT Mathematics
Mohali, Punjab | +91 98765 43210 | harpreet.k@example.com | linkedin.com/in/harpreetk

CAREER OBJECTIVE
To work in a school where I can use my eleven years of teaching.

WORK EXPERIENCE
PGT Mathematics, Example International School, Mohali    Apr 2019 - Present
• Class 12 average rose from 71 to 83
• Lead a department of six teachers
TGT Mathematics, Example Model School, Panchkula    04/2015 – 03/2019
• Taught Classes 6 to 10
  with four sections of 40 pupils

EDUCATION
M.Sc. Mathematics, Example University, Chandigarh, 2011 - 2013, 72%
B.Ed, Example College of Education, Patiala, 2014, 76%

SKILLS
Classroom management, Lesson planning, CBSE, MS Office

LANGUAGES KNOWN
English, Hindi, Punjabi

REFERENCES
Available on request`;
test('typical Indian teacher CV', () => {
  const p = parseCv(CV1);
  assert.equal(p.name, 'Harpreet Kaur');
  assert.equal(p.headline, 'PGT Mathematics');
  assert.equal(p.email, 'harpreet.k@example.com');
  assert.match(p.phone, /98765/);
  assert.equal(p.city, 'Mohali');
  assert.equal(p.experience.length, 2);
  const [a, b] = p.experience;
  assert.equal(a.title, 'PGT Mathematics');
  assert.equal(a.company, 'Example International School');
  assert.equal(a.start, '2019-04');
  assert.equal(a.end, 'present');
  assert.equal(a.bullets.length, 2);
  assert.equal(b.title, 'TGT Mathematics');
  assert.equal(b.company, 'Example Model School');
  assert.equal(b.end, '2019-03');
  assert.deepEqual(b.bullets, ['Taught Classes 6 to 10 with four sections of 40 pupils']);
  assert.equal(p.education.length, 2);
  assert.match(p.education[0].degree, /M\.Sc/);
  assert.match(p.education[0].school, /Example University/);
  assert.match(p.education[0].grade, /72%/);
  assert.equal(p.education[1].end, '2014');
  assert.ok(p.skills.includes('Lesson planning'));
  assert.equal(p.languages.length, 3);
  assert.ok(p.unchecked.includes('experience'));
});
const CV2 = `Arjun Mehta
Toronto, ON | (416) 555-0199 | arjun@outlook.com
github.com/arjunm

Professional Summary
Data engineer with five years of SQL and Python.

Professional Experience
Example Payments Inc.
Data Engineer
May 2023 - Present
- Built 40 Airflow pipelines
- Cut report run from 3 hours to 20 minutes
Example Retail Tech Pvt. Ltd.
Associate Data Engineer
June 2021 to March 2023
- Moved 120 stored procedures

Technical Skills
Languages: Python, SQL, Scala
Cloud: AWS, Docker

Education
Bachelor of Technology in Computer Science
Example Institute of Technology, Patiala
2017 - 2021
CGPA: 8.1/10

Certifications
AWS Solutions Architect - Amazon, 2024`;
test('company-first CV with Canadian contact', () => {
  const p = parseCv(CV2);
  assert.equal(p.name, 'Arjun Mehta');
  assert.equal(p.country, 'CA');
  assert.equal(p.experience.length, 2);
  assert.equal(p.experience[0].title, 'Data Engineer');
  assert.equal(p.experience[0].company, 'Example Payments Inc.');
  assert.equal(p.experience[0].bullets.length, 2);
  assert.equal(p.experience[1].title, 'Associate Data Engineer');
  assert.match(p.experience[1].company, /Example Retail Tech/);
  assert.equal(p.experience[1].start, '2021-06');
  assert.ok(p.skills.includes('Python') && p.skills.includes('Docker'));
  assert.equal(p.education.length, 1);
  assert.match(p.education[0].degree, /Bachelor of Technology/);
  assert.match(p.education[0].school, /Example Institute/);
  assert.match(p.education[0].grade, /8\.1/);
  assert.equal(p.certs[0].date, '2024');
  assert.equal(p.family, 'it');
});
test('nothing is silently dropped when a CV has no headings', () => {
  const p = parseCv('Ravi Kumar\nravi@example.org\nI did plumbing in Ambala for six years and repaired pumps');
  assert.equal(p.name, 'Ravi Kumar');
  assert.ok(p.leftover.some(x => /plumbing/.test(x)));
});
test('LinkedIn export', () => {
  const p = parseLinkedIn(
    [
      'Contact',
      '+919876543210 (Mobile)',
      'riya@example.com',
      'www.linkedin.com/in/riya-s',
      '(LinkedIn)',
      'Top Skills',
      'Recruitment',
      'Excel',
      'Languages',
      'English (Full Professional)',
      'Hindi'
    ],
    [
      'Riya Sharma',
      'HR Executive at Example Tech',
      'Chandigarh, India',
      'Summary',
      'HR professional with four years in IT hiring.',
      'Experience',
      'Example Tech',
      '3 years 2 months',
      'Senior HR Executive',
      'April 2024 - Present (2 years)',
      'Mohali district, Punjab, India',
      'Hired 45 engineers in a year.',
      'HR Executive',
      'March 2023 - April 2024 (1 year 2 months)',
      'Page 1 of 2',
      'Example Staffing',
      'Recruiter',
      'January 2022 - February 2023 (1 year 2 months)',
      'Chandigarh, India',
      'Education',
      'Panjab University',
      'MBA, Human Resources \u00b7 (2019 - 2021)'
    ]
  );
  assert.equal(p.name, 'Riya Sharma');
  assert.equal(p.city, 'Chandigarh');
  assert.equal(p.experience.length, 3);
  assert.equal(p.experience[0].company, 'Example Tech');
  assert.equal(p.experience[1].company, 'Example Tech');
  assert.equal(p.experience[1].title, 'HR Executive');
  assert.equal(p.experience[2].company, 'Example Staffing');
  assert.equal(p.experience[2].title, 'Recruiter');
  assert.deepEqual(p.experience[0].bullets, ['Hired 45 engineers in a year.']);
  assert.equal(p.education[0].school, 'Panjab University');
  assert.match(p.education[0].degree, /MBA/);
  assert.equal(p.skills.length, 2);
});
