import { useContext } from 'preact/hooks';
import { Ctx, go, Btn, Empty, askWeb, lookNow, Tag, useAsync, Err, when } from './bits.jsx';
import { T } from '../core/i18n.js';
import { PHONE } from '../core/where.js';
import { phone } from './phone.js';
import { newer } from '../bg/update.js';
import { setKv } from '../platform/state.js';
import { W } from './words.js';
import { reviewProfile } from '../core/profile.js';
import { validClient } from '../platform/google.js';
import { useScores } from './scores.js';
import { Envelope } from './send.jsx';
export function steps(d) {
  const must = reviewProfile(d.p).filter(x => x.level === 'must');
  const has = !!(d.p.name && (d.p.experience.length || d.p.education.length));
  return [
    {
      k: 'cv',
      ok: has,
      t: ['Add your old CV', 'Apna purana CV daalo'],
      h: [
        'PDF, Word, photo or LinkedIn PDF. No CV? Fill the blanks.',
        'PDF, Word, photo ya LinkedIn PDF. CV nahi hai to khaali jagah bharo.'
      ],
      b: ['Open My CV', 'Mera CV kholo'],
      go: () => go('cv')
    },
    {
      k: 'facts',
      ok: has && !must.length,
      t: ['Check that everything is right', 'Dekho sab sahi hai ya nahi'],
      h: [
        must.length ? W.review(must[0]) : 'The app only uses what you confirm.',
        must.length ? W.review(must[0]) : 'App sirf wahi likhta hai jo aap sahi bolte ho.'
      ],
      b: ['Check my details', 'Details dekho'],
      go: () => go('cv')
    },
    PHONE && {
      k: 'app',
      ok: d.installed || phone.isApp(),
      t: ['Put it on your home screen', 'Home screen par lagao'],
      h: phone.isIphone
        ? [
            'Press the Share button of the browser, then "Add to Home Screen".',
            'Browser ka Share button dabao, phir "Add to Home Screen".'
          ]
        : [
            'Then it opens like an app, and Instagram or WhatsApp can share to it.',
            'Phir yeh app ki tarah khulega, aur Instagram ya WhatsApp se seedha isme share hoga.'
          ],
      b: phone.isIphone ? null : ['Add', 'Lagao'],
      go: async () => {
        if (!(await phone.install()))
          d.tell(
            T(
              'Open Chrome\u2019s menu (three dots) and press "Add to Home screen", then Install.',
              'Chrome ka menu (teen dots) kholo, "Add to Home screen" dabao, phir Install.'
            )
          );
      },
      skip: () => setKv('installed', true)
    },
    !PHONE && {
      k: 'web',
      ok: d.web,
      t: ['Let it open company websites', 'Company ki websites kholne do'],
      h: [
        'Needed to read job pages and fill forms: press Allow in Chrome\u2019s question. It stays away from LinkedIn, Naukri and Instagram pages.',
        'Job page padhne aur form bharne ke liye: Chrome ke sawaal mein "Allow" dabao. LinkedIn, Naukri aur Instagram ke page yeh khud nahi padhta.'
      ],
      b: ['Allow', 'Haan, allow karo'],
      go: () => askWeb()
    },
    {
      k: 'mail',
      ok: !!d.s.google.email,
      t: ['Connect your Gmail', 'Apna Gmail jodo'],
      h: [
        validClient(d.s.google.clientId)
          ? 'You sign in on Google\u2019s page. The app can only send, it cannot read your mail.'
          : 'Optional at first. Without it, emails open in Gmail ready to send by hand.',
        validClient(d.s.google.clientId)
          ? 'Login Google ke page par hota hai. App sirf bhej sakta hai, aapke email padh nahi sakta.'
          : 'Abhi chhod bhi sakte ho. Iske bina email Gmail mein taiyaar khulega, bhejoge aap.'
      ],
      b: ['Connect', 'Jodo'],
      go: () => go('settings/gmail')
    },
    {
      k: 'letter',
      ok: d.letterOk,
      t: ['Read your letter pattern once', 'Letter ka pattern ek baar padho'],
      h: [
        'After this only the company, the role and your matching points change.',
        'Iske baad sirf company, post aur aapke kaam ke points badlenge.'
      ],
      b: ['Read it', 'Padho'],
      go: () => go('send/pattern')
    }
  ].filter(Boolean);
}
export function Today() {
  const d = useContext(Ctx),
    st = steps(d),
    left = st.filter(x => !x.ok),
    scores = useScores(d);
  const need = d.apps
    .filter(a => ['needOk', 'action', 'unknown', 'failed'].includes(a.state))
    .sort((a, b) => (a.at < b.at ? 1 : -1));
  const act = new Set(d.apps.filter(a => a.state !== 'cancelled').map(a => a.jobId));
  const best = d.jobs
    .filter(j => !j.hidden && !j.gone && !act.has(j.id))
    .map(j => ({ j, s: scores.get(j.id)?.score ?? 0 }))
    .filter(x => x.s >= 55)
    .sort((a, b) => (b.j.isNew ? 8 : 0) + b.s - a.s - (a.j.isNew ? 8 : 0))
    .slice(0, 5);
  // Interviews with a date come first, and leave this page a day after they are over
  const talks = d.apps
    .filter(a => a.outcome === 'interview' && !(a.talkAt && Date.now() - new Date(a.talkAt) > 864e5))
    .sort((a, b) => ((a.talkAt || '9') < (b.talkAt || '9') ? -1 : 1));
  const watch = useAsync();
  const first = d.p.name.split(' ')[0];
  const old = !PHONE && d.update && newer(d.update, chrome.runtime.getManifest().version);
  return (
    <>
      {old && (
        <p class="note">
          {T(`Version ${d.update} is out.`, `Naya version ${d.update} aaya hai.`)}{' '}
          <a href={`${d.page}guide.html#update`} target="_blank" rel="noreferrer">
            {T('How to get it', 'Kaise lagana hai')}
          </a>
        </p>
      )}
      <header class="top">
        <h1>
          {left.length
            ? T(
                first ? `${first}, ${left.length} small steps left` : 'Five small steps to start',
                first ? `${first}, bas ${left.length} chhote kaam baaki` : 'Shuru karne ke paanch chhote kaam'
              )
            : need.length
              ? T(`${need.length} waiting for your OK`, `${need.length} aapki OK ka wait kar rahe hain`)
              : T('Nothing is waiting for you', 'Abhi aapka koi kaam baaki nahi')}
        </h1>
      </header>
      {left.length > 0 && (
        <ol class="steps">
          {st.map((x, i) => (
            <li key={x.k} class={x.ok ? 'done' : x === left[0] ? 'now' : ''}>
              <i aria-hidden="true">{x.ok ? '\u2713' : i + 1}</i>
              <div>
                <h3>{T(...x.t)}</h3>
                {!x.ok && <p>{T(...x.h)}</p>}
              </div>
              {!x.ok && x.b && (
                <Btn kind={x === left[0] ? 'pri' : ''} onClick={x.go}>
                  {T(...x.b)}
                </Btn>
              )}
              {!x.ok && x.skip && (
                <Btn kind="quiet" onClick={x.skip}>
                  {T('Skip', 'Rehne do')}
                </Btn>
              )}
            </li>
          ))}
        </ol>
      )}
      {need.length > 0 && (
        <section>
          <div class="row">
            <h2>{T('Waiting for you', 'Aapka wait kar rahe hain')}</h2>
            <Btn onClick={() => go('send')}>{T('Open all', 'Sab kholo')}</Btn>
          </div>
          {need.slice(0, 3).map(a => (
            <Envelope key={a.id} a={a} brief onOpen={() => go(`send/${a.id}`)} />
          ))}
        </section>
      )}
      {talks.length > 0 && (
        <section>
          <h2>{T('Interviews', 'Interview')}</h2>
          {talks.map(a => (
            <div class="line" key={a.id}>
              <div class="grow">
                <b>{a.job.title}</b>
                <span>
                  {a.job.company}
                  {a.talkAt ? `, ${when(new Date(a.talkAt))}` : ''}
                </span>
              </div>
              <Btn onClick={() => go(`track/${a.id}`)}>{T('Prepare', 'Taiyaari karo')}</Btn>
            </div>
          ))}
        </section>
      )}
      <section>
        <div class="row">
          <h2>{T('Jobs that fit you', 'Aap ke laayak jobs')}</h2>
          <Btn
            busy={watch.busy}
            onClick={() =>
              watch.run(async () => {
                const r = await lookNow();
                d.tell(
                  r.added
                    ? T(`${r.added} new jobs`, `${r.added} nayi jobs aayi`)
                    : T('Nothing new right now', 'Abhi kuch naya nahi')
                );
              })
            }
          >
            {T('Look again now', 'Abhi dobara dekho')}
          </Btn>
        </div>
        <Err e={watch.err} />
        {best.length ? (
          best.map(({ j, s }) => (
            <a class="line" key={j.id} href={`#openings/job/${j.id}`}>
              <span class="score">{s}</span>
              <div class="grow">
                <b>{j.title}</b>
                <span>{[j.company, j.city].filter(Boolean).join(', ')}</span>
              </div>
              {j.isNew && <Tag kind="go">{T('New', 'Nayi')}</Tag>}
            </a>
          ))
        ) : (
          <Empty>
            <p>
              {d.jobs.length
                ? T(
                    'No close match yet. Add more companies or job links.',
                    'Abhi koi pakka match nahi. Aur companies ya job link daalo.'
                  )
                : T(
                    'Add companies to watch, or paste a job link, text or screenshot.',
                    'Companies daalo jin par nazar rakhni hai, ya job ka link, text ya screenshot daalo.'
                  )}
            </p>
            <div class="acts">
              <Btn kind={left.length ? '' : 'pri'} onClick={() => go('openings/add')}>
                {T('Add a job', 'Job daalo')}
              </Btn>
              <Btn onClick={() => go('openings/companies')}>{T('Choose companies', 'Companies chuno')}</Btn>
            </div>
          </Empty>
        )}
      </section>
    </>
  );
}
