// The fact ledger. Everything a CV, letter or form can say comes from here and nowhere else.
import { clean, norm, rangeText, ymNum, uniq } from './util.js';
import { familyOf, findSkills, canonSkill } from './skills.js';

export const emptyProfile = () => ({
  v: 1,
  name: '',
  headline: '',
  email: '',
  phone: '',
  city: '',
  region: '',
  country: 'IN',
  links: [],
  summary: '',
  experience: [],
  education: [],
  projects: [],
  skills: [],
  certs: [],
  languages: [],
  awards: [],
  extra: {},
  family: '',
  targetRoles: [],
  photo: '',
  notice: '',
  unchecked: [],
  leftover: []
});
export const EXTRA_LABEL = {
  subjects: 'Subjects',
  classes: 'Classes',
  board: 'Boards',
  tet: 'Teaching qualification',
  result: 'Result',
  stack: 'Main tools',
  scale: 'Scale',
  outcome: 'Result',
  tools: 'Tools',
  volume: 'Daily workload',
  typing: 'Typing speed',
  scope: 'Scope',
  cert: 'Certification',
  target: 'Target achieved',
  market: 'Products and area',
  reg: 'Registration',
  ward: 'Departments',
  hires: 'Hiring',
  team: 'Team',
  budget: 'Budget',
  licence: 'Licence',
  shifts: 'Shifts'
};
export const SECTION_TITLE = {
  summary: 'Summary',
  experience: 'Work experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  certs: 'Certifications',
  languages: 'Languages',
  awards: 'Achievements',
  extra: 'Key details'
};
export const SECTIONS = Object.keys(SECTION_TITLE);

// Months worked, counting overlapping jobs once
export function monthsWorked(p, now = new Date()) {
  const r = p.experience
    .map(e => [ymNum(e.start, now), e.end ? ymNum(e.end, now, true) : null])
    .filter(([a, b]) => a != null && b != null && b >= a)
    .sort((a, b) => a[0] - b[0]);
  let total = 0,
    end = -1;
  for (const [a, b] of r) {
    const s = Math.max(a, end + 1);
    if (b >= s) total += b - s + 1;
    end = Math.max(end, b);
  }
  return total;
}
export const yearsText = m =>
  (m < 12 ? (m <= 0 ? '' : `${m} months`) : `${Math.floor(m / 12)}${m % 12 >= 6 ? '.5' : ''} years`).replace(
    /^1 years/,
    '1 year'
  );
export const isFresher = p => monthsWorked(p) < 12;
export const currentJob = p => p.experience.find(e => e.end === 'present') || null;
export const profileFamily = p =>
  p.family || familyOf([p.headline, ...p.targetRoles, ...p.experience.map(e => e.title)].join(' '));

export function defaultOrder(p) {
  const f = profileFamily(p),
    fresh = isFresher(p);
  if (fresh) return ['summary', 'education', 'extra', 'skills', 'projects', 'experience', 'certs', 'awards', 'languages'];
  if (f === 'teacher' || f === 'health')
    return ['summary', 'extra', 'experience', 'education', 'certs', 'skills', 'awards', 'projects', 'languages'];
  if (f === 'it') return ['summary', 'skills', 'experience', 'projects', 'education', 'certs', 'awards', 'extra', 'languages'];
  return ['summary', 'extra', 'experience', 'skills', 'education', 'certs', 'projects', 'awards', 'languages'];
}

// Everything the person has stated, as one text. Used by the fact check.
export function factText(p) {
  const out = [
    p.name,
    p.headline,
    p.email,
    p.phone,
    p.city,
    p.region,
    p.summary,
    p.notice,
    ...p.targetRoles,
    ...p.links.map(l => `${l.label} ${l.url}`),
    ...p.skills,
    ...p.languages.map(l => `${l.name} ${l.level || ''}`),
    ...p.awards,
    ...Object.values(p.extra)
  ];
  p.experience.forEach(e => out.push(e.title, e.company, e.city, rangeText(e.start, e.end), ...e.bullets));
  p.education.forEach(e => out.push(e.degree, e.school, e.city, rangeText(e.start, e.end), e.grade));
  p.projects.forEach(e => out.push(e.name, e.link, ...e.bullets));
  p.certs.forEach(c => out.push(c.name, c.by, c.date));
  return out.filter(Boolean).join('\n');
}
// Skills a person can honestly claim: typed in the skills list, or written inside their own job descriptions
export function provenSkills(p) {
  const own = p.skills.map(s => canonSkill(s) || clean(s)).filter(Boolean);
  return uniq([...own, ...findSkills(factText({ ...p, skills: [] })).map(s => s.name)], s => norm(s));
}

// Things worth fixing before a CV goes out. level 'must' stops sending, 'should' is advice.
export function reviewProfile(p, { country = p.country, now = new Date() } = {}) {
  const out = [];
  const add = (level, where, code, data = {}) => out.push({ level, where, code, ...data });
  if (!clean(p.name)) add('must', 'contact', 'noName');
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(p.email || '')) add('must', 'contact', 'noEmail');
  if ((p.phone || '').replace(/\D/g, '').length < 8) add('must', 'contact', 'noPhone');
  if (!clean(p.city)) add('should', 'contact', 'noCity');
  if (!p.experience.length && !p.education.length) add('must', 'experience', 'noHistory');
  if (p.unchecked.length) add('must', p.unchecked[0], 'unchecked', { n: p.unchecked.length });
  if (!clean(p.summary)) add('should', 'summary', 'noSummary');
  else if (p.summary.split(/\s+/).length > 75) add('should', 'summary', 'longSummary');
  if (p.skills.length < 4) add('should', 'skills', 'fewSkills');
  p.experience.forEach(e => {
    const a = ymNum(e.start, now),
      b = ymNum(e.end, now, true),
      at = `${e.title || '?'}, ${e.company || '?'}`;
    if (!e.title || !e.company) add('must', 'experience', 'noTitle', { at });
    if (a == null) add('should', 'experience', 'noDates', { at });
    else if (b != null && b < a) add('must', 'experience', 'badDates', { at });
    if (a != null && a > now.getFullYear() * 12 + now.getMonth()) add('must', 'experience', 'futureDate', { at });
    if (!e.bullets.filter(Boolean).length) add('should', 'experience', 'noBullets', { at });
    else if (!e.bullets.some(x => /\d/.test(x))) add('should', 'experience', 'noNumbers', { at });
    e.bullets.forEach(x => {
      if (x.split(/\s+/).length > 38) add('should', 'experience', 'longBullet', { at });
    });
  });
  const iv = p.experience
    .map(e => [ymNum(e.start, now), ymNum(e.end || e.start, now, true)])
    .filter(x => x[0] != null && x[1] != null)
    .sort((a, b) => a[0] - b[0]);
  let end = null;
  for (const [a, b] of iv) {
    if (end != null && a - end > 12) add('should', 'experience', 'gap', { n: a - end - 1 });
    end = Math.max(end ?? b, b);
  }
  if (country === 'CA') {
    if (/\b(date of birth|dob|marital status|father'?s name|religion|nationality)\b/i.test(factText(p)))
      add('should', 'contact', 'personalCanada');
  }
  return out;
}

// What the CV prints. One neutral structure feeds the PDF, the Word file and the checks, so they cannot drift apart.
export const defaultCv = (p = emptyProfile()) => ({
  id: 'main',
  name: 'Main CV',
  template: p.country === 'CA' ? 'clean' : 'classic',
  accent: '#1f4e79',
  font: '',
  size: 10.5,
  spacing: 1,
  paper: p.country === 'CA' ? 'LETTER' : 'A4',
  photo: false,
  order: null,
  hidden: [],
  breaks: [],
  headline: '',
  summary: '',
  titles: {}
});
export function buildDoc(p, cv, t = {}) {
  const hide = new Set(cv.hidden || []),
    vis = (k, id) => !hide.has(k) && !(id && hide.has(`${k}:${id}`));
  const bl = (e, k) =>
    (t.bullets?.[e.id] || e.bullets)
      .map(clean)
      .filter((x, i) => x && vis(`${k}b`, `${e.id}:${e.bullets.indexOf(x) >= 0 ? e.bullets.indexOf(x) : i}`));
  const contacts = [];
  if (p.email) contacts.push({ t: clean(p.email), link: `mailto:${clean(p.email)}` });
  if (p.phone) contacts.push({ t: clean(p.phone), link: `tel:${p.phone.replace(/[^\d+]/g, '')}` });
  const place = uniq([p.city, p.region].map(clean).filter(Boolean)).join(', ');
  if (place) contacts.push({ t: place });
  p.links.forEach(l => {
    const u = clean(l.url);
    if (u)
      contacts.push({
        t: u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''),
        link: /^https?:/i.test(u) ? u : `https://${u}`
      });
  });
  const S = {
    summary: () => {
      const x = clean(t.summary || cv.summary || p.summary);
      return x && { kind: 'text', text: x };
    },
    experience: () => ({
      kind: 'entries',
      items: p.experience
        .filter(e => vis('experience', e.id) && (e.title || e.company))
        .map(e => ({
          id: e.id,
          title: clean(e.title),
          sub: clean(e.company),
          place: clean(e.city),
          right: rangeText(e.start, e.end),
          bullets: bl(e, 'experience')
        }))
    }),
    education: () => ({
      kind: 'entries',
      items: p.education
        .filter(e => vis('education', e.id) && (e.degree || e.school))
        .map(e => ({
          id: e.id,
          title: clean(e.degree),
          sub: clean(e.school),
          place: clean(e.city),
          right: rangeText(e.start, e.end),
          note: clean(e.grade),
          bullets: []
        }))
    }),
    projects: () => ({
      kind: 'entries',
      items: p.projects
        .filter(e => vis('projects', e.id) && e.name)
        .map(e => ({
          id: e.id,
          title: clean(e.name),
          sub: clean(e.link).replace(/^https?:\/\/(www\.)?/, ''),
          place: '',
          right: clean(e.date),
          bullets: bl(e, 'projects')
        }))
    }),
    skills: () => ({ kind: 'tags', items: (t.skills || p.skills).map(clean).filter(Boolean) }),
    certs: () => ({
      kind: 'list',
      items: p.certs
        .filter(c => vis('certs', c.id) && c.name)
        .map(c => [clean(c.name), clean(c.by), clean(c.date)].filter(Boolean).join(', '))
    }),
    languages: () => ({
      kind: 'tags',
      items: p.languages.filter(l => l.name).map(l => clean(l.level ? `${l.name} (${l.level})` : l.name))
    }),
    awards: () => ({ kind: 'list', items: p.awards.map(clean).filter(Boolean) }),
    extra: () => ({
      kind: 'rows',
      items: Object.entries(p.extra)
        .filter(([k, v]) => clean(v) && k !== 'links' && EXTRA_LABEL[k])
        .map(([k, v]) => [EXTRA_LABEL[k], clean(v)])
    })
  };
  const order = uniq([...(cv.order || defaultOrder(p)), ...SECTIONS]).filter(k => S[k] && vis(k));
  const sections = order
    .map(k => {
      const s = S[k]();
      return s && (s.text || s.items?.length)
        ? { key: k, title: clean(cv.titles?.[k]) || SECTION_TITLE[k], breakBefore: !!cv.breaks?.includes(k), ...s }
        : null;
    })
    .filter(Boolean);
  return {
    name: clean(p.name),
    headline: clean(t.headline || cv.headline || p.headline),
    contacts,
    photo: cv.photo ? p.photo : '',
    sections
  };
}
export const docWords = d =>
  [
    d.name,
    d.headline,
    ...d.contacts.map(c => c.t),
    ...d.sections.flatMap(s => [
      s.title,
      s.text,
      ...(s.items || []).flatMap(i =>
        typeof i === 'string' ? [i] : Array.isArray(i) ? i : [i.title, i.sub, i.place, i.right, i.note, ...i.bullets]
      )
    ])
  ]
    .filter(Boolean)
    .join(' ');

// Eight invented people for checking layouts. None is real.
const E = (title, company, city, start, end, ...bullets) => ({
  id: norm(company).replace(/\W/g, '').slice(0, 8) + start,
  title,
  company,
  city,
  start,
  end,
  bullets
});
const Q = (degree, school, city, start, end, grade) => ({
  id: norm(school).replace(/\W/g, '').slice(0, 8) + end,
  degree,
  school,
  city,
  start,
  end,
  grade
});
export const SAMPLES = {
  freshTeacher: {
    ...emptyProfile(),
    name: 'Simran Example',
    headline: 'Primary school teacher',
    email: 'simran@example.com',
    phone: '+91 98000 00001',
    city: 'Zirakpur',
    region: 'Punjab',
    family: 'teacher',
    summary:
      'B.Ed graduate with a four-month school internship in Classes 1 to 5. Prepared daily lesson plans and weekly activity sheets in English and Punjabi.',
    experience: [
      E(
        'Teaching intern',
        'Example Public School',
        'Mohali',
        '2026-01',
        '2026-04',
        'Taught English and EVS to two sections of 32 pupils',
        'Made 40 activity sheets used by three other teachers'
      )
    ],
    education: [
      Q('B.Ed', 'Example College of Education', 'Chandigarh', '2024', '2026', '74%'),
      Q('B.A. English', 'Example University', 'Chandigarh', '2021', '2024', '68%')
    ],
    skills: ['Lesson planning', 'Classroom management', 'English teaching', 'Smart class', 'MS Office'],
    certs: [{ id: 'c1', name: 'CTET Paper 1', by: 'CBSE', date: '2025' }],
    languages: [{ name: 'English' }, { name: 'Hindi' }, { name: 'Punjabi' }],
    extra: { subjects: 'English, EVS', classes: 'Class 1 to 5', board: 'CBSE' }
  },
  seniorTeacher: {
    ...emptyProfile(),
    name: 'Harpreet Example',
    headline: 'PGT Mathematics',
    email: 'harpreet@example.com',
    phone: '+91 98000 00002',
    city: 'Mohali',
    region: 'Punjab',
    family: 'teacher',
    summary:
      'Mathematics teacher with eleven years in CBSE schools, teaching Classes 9 to 12 and leading the department of six teachers.',
    experience: [
      E(
        'PGT Mathematics',
        'Example International School',
        'Mohali',
        '2019-04',
        'present',
        'Class 12 average rose from 71 to 83 in three years',
        'Lead a department of six teachers and review their lesson plans',
        'Set up an online test bank of 900 questions'
      ),
      E(
        'TGT Mathematics',
        'Example Model School',
        'Panchkula',
        '2015-04',
        '2019-03',
        'Taught Classes 6 to 10, four sections of 40 pupils',
        'Ran the school Olympiad team; 14 pupils reached the state round'
      )
    ],
    education: [
      Q('M.Sc. Mathematics', 'Example University', 'Chandigarh', '2011', '2013', '72%'),
      Q('B.Ed', 'Example College', 'Patiala', '2013', '2014', '76%')
    ],
    skills: ['Mathematics teaching', 'CBSE', 'Assessment and grading', 'Mentoring', 'Team leadership', 'Google Classroom'],
    awards: ['Best Teacher award, Example International School, 2023'],
    extra: { subjects: 'Mathematics', classes: 'Class 9 to 12', board: 'CBSE', tet: 'B.Ed, CTET Paper 2' }
  },
  dataEngineer: {
    ...emptyProfile(),
    name: 'Arjun Example',
    headline: 'Data engineer',
    email: 'arjun@example.com',
    phone: '+1 416 555 0103',
    city: 'Toronto',
    region: 'ON',
    country: 'CA',
    family: 'it',
    summary: 'Data engineer with five years building SQL and Python pipelines on AWS for retail and payments teams.',
    experience: [
      E(
        'Data Engineer',
        'Example Payments Inc.',
        'Toronto',
        '2023-05',
        'present',
        'Built 40 Airflow pipelines moving 2 TB a day into Snowflake',
        'Cut the nightly report run from 3 hours to 20 minutes',
        'Wrote data quality tests that stopped 95% of late-night failures'
      ),
      E(
        'Associate Data Engineer',
        'Example Retail Tech',
        'Gurugram',
        '2021-06',
        '2023-03',
        'Moved 120 stored procedures from SQL Server to Python and Spark',
        'Supported Power BI dashboards used by 60 store managers'
      )
    ],
    education: [Q('B.Tech Computer Science', 'Example Institute of Technology', 'Patiala', '2017', '2021', '8.1 CGPA')],
    skills: ['Python', 'SQL', 'AWS', 'Airflow', 'Snowflake', 'Apache Spark', 'Power BI', 'Docker', 'Git'],
    projects: [
      {
        id: 'p1',
        name: 'Bus delay tracker',
        link: 'github.com/example/bus-delay',
        date: '2024',
        bullets: ['Collects public transit data every 5 minutes and shows delays on a map']
      }
    ],
    links: [{ label: 'GitHub', url: 'https://github.com/example' }]
  },
  freshCs: {
    ...emptyProfile(),
    name: 'Riya Example',
    headline: 'Computer science graduate',
    email: 'riya@example.com',
    phone: '+91 98000 00004',
    city: 'Chandigarh',
    family: 'it',
    summary: 'Computer science graduate who has built and hosted two web apps with React and Node.js.',
    education: [Q('B.Tech Computer Science', 'Example Engineering College', 'Landran', '2022', '2026', '8.4 CGPA')],
    projects: [
      {
        id: 'p1',
        name: 'Hostel mess menu app',
        link: 'github.com/example/mess',
        date: '2025',
        bullets: ['React and Node.js app used by 180 hostel students', 'Added a feedback form that collected 600 ratings']
      },
      {
        id: 'p2',
        name: 'Library seat finder',
        link: '',
        date: '2026',
        bullets: ['Python script and web page showing free seats']
      }
    ],
    skills: ['JavaScript', 'React', 'Node.js', 'Python', 'SQL', 'Git', 'HTML', 'CSS'],
    certs: [{ id: 'c', name: 'AWS Cloud Practitioner', by: 'AWS', date: '2026' }]
  },
  finance: {
    ...emptyProfile(),
    name: 'Gurleen Example',
    headline: 'Senior accountant',
    email: 'gurleen@example.com',
    phone: '+91 98000 00005',
    city: 'Panchkula',
    family: 'finance',
    summary: 'Accountant with seven years in GST, TDS and monthly closing for trading and manufacturing firms.',
    experience: [
      E(
        'Senior Accountant',
        'Example Traders Pvt. Ltd.',
        'Panchkula',
        '2021-08',
        'present',
        'File GST returns for 12 group firms every month',
        'Closed books by the 5th working day, down from the 12th'
      ),
      E(
        'Accounts Executive',
        'Example Steel Works',
        'Derabassi',
        '2019-01',
        '2021-07',
        'Reconciled 9 bank accounts each week',
        'Processed payroll for 140 workers'
      )
    ],
    education: [Q('M.Com', 'Example University', 'Chandigarh', '2016', '2018', '70%')],
    skills: ['Tally', 'GST', 'TDS', 'Bank reconciliation', 'Payroll', 'Excel'],
    extra: { tools: 'Tally Prime, Excel', cert: 'CA Inter, Group 1' }
  },
  nurse: {
    ...emptyProfile(),
    name: 'Jasleen Example',
    headline: 'Staff nurse, ICU',
    email: 'jasleen@example.com',
    phone: '+91 98000 00006',
    city: 'Mohali',
    family: 'health',
    summary: 'ICU nurse with four years in a 12-bed unit, trained in BLS and ventilator care.',
    experience: [
      E(
        'Staff Nurse',
        'Example Hospital',
        'Mohali',
        '2022-10',
        'present',
        'Care for two to three ICU patients each shift',
        'Trained 9 new nurses on infection control rounds'
      )
    ],
    education: [Q('B.Sc. Nursing', 'Example College of Nursing', 'Ludhiana', '2018', '2022', '73%')],
    skills: ['Patient care', 'ICU', 'Medication administration', 'Infection control', 'CPR'],
    certs: [{ id: 'c', name: 'BLS', by: 'AHA', date: '2025' }],
    extra: { reg: 'Punjab Nurses Registration Council', ward: 'ICU, 12 beds' }
  },
  manager: {
    ...emptyProfile(),
    name: 'Rakesh Example',
    headline: 'General manager, operations',
    email: 'rakesh@example.com',
    phone: '+91 98000 00007',
    city: 'Gurugram',
    family: 'manager',
    summary:
      'Operations leader with eighteen years in logistics and retail, last running a 260-person network across nine cities.',
    experience: [
      E(
        'General Manager, Operations',
        'Example Logistics Ltd.',
        'Gurugram',
        '2018-04',
        'present',
        'Run nine warehouses and 260 people with a yearly budget of ₹48 crore',
        'Brought delivery cost per order down 14% in two years',
        'Opened three new sites within 11 months',
        'Negotiated a five-year lease that saved ₹3.2 crore'
      ),
      E(
        'Regional Manager',
        'Example Retail Group',
        'Delhi',
        '2012-06',
        '2018-03',
        'Managed 22 stores with ₹110 crore yearly sales',
        'Cut stock loss from 1.9% to 0.8%'
      ),
      E('Store Manager', 'Example Bazaar', 'Noida', '2008-05', '2012-05', 'Led a team of 45 and passed every audit')
    ],
    education: [
      Q('MBA Operations', 'Example School of Management', 'Delhi', '2006', '2008', '7.6 CGPA'),
      Q('B.Com', 'Example College', 'Delhi', '2003', '2006', '66%')
    ],
    skills: [
      'Operations management',
      'Supply chain',
      'P&L management',
      'Negotiation',
      'Team leadership',
      'Process improvement',
      'SAP'
    ],
    awards: ['Leader of the Year, Example Logistics, 2022'],
    extra: { team: '260 people in nine cities', budget: '₹48 crore a year' }
  },
  changer: {
    ...emptyProfile(),
    name: 'Neha Example',
    headline: 'Moving from teaching to HR',
    email: 'neha@example.com',
    phone: '+91 98000 00008',
    city: 'Zirakpur',
    family: 'hr',
    targetRoles: ['HR Executive'],
    summary:
      'School coordinator moving into HR after completing an HR diploma; handled teacher hiring and onboarding for a 70-person school.',
    experience: [
      E(
        'Academic Coordinator',
        'Example Heights School',
        'Zirakpur',
        '2020-04',
        '2026-03',
        'Scheduled and sat on interviews for 30 teaching hires',
        'Ran induction for every new teacher',
        'Kept leave and attendance records for 70 staff'
      )
    ],
    education: [
      Q('PG Diploma in HR Management', 'Example Institute', 'Chandigarh', '2025', '2026', 'A grade'),
      Q('M.A. English', 'Example University', 'Chandigarh', '2016', '2018', '65%')
    ],
    skills: ['Recruitment', 'Onboarding', 'Record keeping', 'Communication', 'Excel']
  }
};
