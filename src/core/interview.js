// A one-page preparation sheet made from the job and the person's own facts
import { bestPoints } from './tailor.js';
import { matchJob } from './match.js';
import { familyOf } from './skills.js';
import { profileFamily, monthsWorked } from './profile.js';
const Q = {
  teacher: [
    'How do you plan a lesson for a class with mixed abilities?',
    'How do you handle a noisy class?',
    'How do you speak to a parent whose child is falling behind?',
    'Please give a five-minute demo lesson on a topic of your choice.'
  ],
  it: [
    'Explain one system you built, from input to output.',
    'Tell us about a production problem you solved.',
    'How do you test your work before release?',
    'What would you improve in your last project?'
  ],
  office: [
    'How do you keep track when many tasks arrive together?',
    'Show how you would handle an upset visitor or caller.',
    'Which Excel functions do you use most?'
  ],
  finance: [
    'Walk us through your month-end closing.',
    'How do you find the reason when accounts do not match?',
    'Which tax returns have you filed yourself?'
  ],
  sales: [
    'Tell us about a sale you nearly lost and won back.',
    'How do you plan your week to meet a target?',
    'Sell us something on this table.'
  ],
  health: [
    'Describe a busy shift and how you set priorities.',
    'What do you do first when a patient gets worse?',
    'How do you prevent medication errors?'
  ],
  hr: [
    'How do you fill a role that stays open for long?',
    'How would you handle a complaint between two employees?',
    'Which hiring numbers do you track?'
  ],
  engineer: [
    'Describe a breakdown or site problem you solved.',
    'How do you make sure safety rules are followed?',
    'How do you read and check a drawing?'
  ],
  manager: [
    'What did you change in your first 90 days in your last role?',
    'Tell us about a decision that did not work out.',
    'How do you handle a low performer?'
  ],
  service: [
    'Which shifts can you work?',
    'Tell us about a time you followed a safety rule under pressure.',
    'How do you deal with a difficult customer?'
  ],
  other: ['Tell us about your usual working day.', 'What work are you proud of?']
};
// A ready event for the person's own Google Calendar. 'at' is the local time typed by the person, like 2027-01-05T11:00
export function calendarLink(job, at, tz = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const p = n => String(n).padStart(2, '0'),
    f = d => `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
  const s = new Date(at);
  if (isNaN(s)) return '';
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Interview: ${[job.title, job.company].filter(Boolean).join(', ')}`,
    dates: `${f(s)}/${f(new Date(s.getTime() + 36e5))}`,
    ctz: tz
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}
export function interviewSheet(p, j) {
  const fam = familyOf(j.title) !== 'other' ? familyOf(j.title) : profileFamily(p),
    m = matchJob(p, j),
    pts = bestPoints(p, j, 5);
  const gap = p.experience.length > 1 || monthsWorked(p) < 1;
  return {
    points: pts.map(x => ({ t: x.t, from: x.from.company || x.from.name })),
    questions: [
      'Tell us about yourself.',
      `Why do you want to work at ${j.company || 'this company'}?`,
      ...(Q[fam] || Q.other),
      ...m.got.slice(0, 3).map(s => `Give an example of your work with ${s}.`),
      ...m.miss.slice(0, 3).map(s => `The advert asks for ${s}. What do you know about it, and how would you learn the rest?`),
      ...(gap ? ['Is there any gap between your jobs or studies? What did you do in that time?'] : []),
      'What pay do you expect, and when can you join?'
    ],
    ask: [
      'What does a normal day in this role look like?',
      'Who will I report to, and how big is the team?',
      'What should I have done well after three months?',
      'What are the next steps, and by when?'
    ],
    carry:
      j.country === 'CA'
        ? [
            'Two printed copies of your CV',
            'Names and phone numbers of two referees, after asking them',
            'Proof that you may work in Canada, only if they ask'
          ]
        : [
            'Two printed copies of your CV',
            'Original certificates and one set of copies',
            'Two passport-size photos',
            'Last salary slip, if you have one'
          ]
  };
}
