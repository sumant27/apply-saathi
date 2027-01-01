import { useContext, useState } from 'preact/hooks';
import { Ctx, Btn, Field, Text, Dialog, Postmark, go, saveBlob, Empty, since } from './bits.jsx';
import { T } from '../core/i18n.js';
import { W } from './words.js';
import { patch } from '../platform/db.js';
import { OUTCOMES, isDone } from '../core/rules.js';
import { interviewSheet, calendarLink } from '../core/interview.js';
import { toCsv, norm } from '../core/util.js';
const day = s => (s ? new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export function Track() {
  const d = useContext(Ctx),
    [q, setQ] = useState(''),
    [show, setShow] = useState('all');
  const all = d.apps
    .filter(a => a.kind !== 'follow' && (isDone(a) || a.outcome))
    .sort((a, b) => ((a.sentAt || a.submittedAt || a.at) < (b.sentAt || b.submittedAt || b.at) ? 1 : -1));
  const rows = all.filter(
    a =>
      (show === 'all' || (show === 'open' ? !a.outcome : a.outcome === show)) &&
      (!q || norm(`${a.job.title} ${a.job.company}`).includes(norm(q)))
  );
  const cur = d.apps.find(a => a.id === d.sub);
  const mail = a =>
    `https://mail.google.com/mail/u/?authuser=${encodeURIComponent(d.s.google.email)}#search/${encodeURIComponent(`${a.to ? `from:${a.to.split('@')[1]}` : `"${a.job.company}"`} newer_than:60d`)}`;
  const by = Object.entries(
    all.reduce((o, a) => {
      const k = a.route === 'email' ? 'email' : 'form';
      (o[k] ||= { n: 0, r: 0, i: 0 }).n++;
      if (['acknowledged', 'interview', 'offer', 'rejected'].includes(a.outcome)) o[k].r++;
      if (['interview', 'offer'].includes(a.outcome)) o[k].i++;
      return o;
    }, {})
  );
  const csv = () =>
    saveBlob(
      new Blob(
        [
          '\ufeff',
          toCsv([
            ['Date', 'Job', 'Company', 'City', 'Route', 'Address or link', 'State', 'Answer', 'Notes'],
            ...all.map(a => [
              day(a.sentAt || a.submittedAt),
              a.job.title,
              a.job.company,
              a.job.city,
              a.route,
              a.to || a.job.applyUrl || a.job.url,
              W.state(a.state),
              W.outcome(a.outcome || ''),
              a.notes || ''
            ])
          ])
        ],
        { type: 'text/csv' }
      ),
      'applications.csv'
    );
  return (
    <>
      <header class="top">
        <h1>{all.length ? T(`${all.length} applications`, `${all.length} applications`) : T('Tracker', 'Tracker')}</h1>
        {all.length > 0 && (
          <div class="acts">
            <Btn onClick={csv}>{T('Download as a sheet', 'Sheet download karo')}</Btn>
          </div>
        )}
      </header>
      {all.length ? (
        <>
          {by.length > 0 && all.length >= 3 && (
            <table class="sum">
              <thead>
                <tr>
                  <th>{T('Route', 'Raasta')}</th>
                  <th>{T('Applied', 'Apply')}</th>
                  <th>{T('Any answer', 'Jawab aaya')}</th>
                  <th>{T('Interviews', 'Interview')}</th>
                </tr>
              </thead>
              <tbody>
                {by.map(([k, v]) => (
                  <tr key={k}>
                    <th>{W.route(k)}</th>
                    <td>{v.n}</td>
                    <td>{v.r}</td>
                    <td>{v.i}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div class="filters">
            <Field label={T('Job or company', 'Job ya company')}>
              <Text type="search" wait={150} value={q} onChange={setQ} />
            </Field>
            <Field label={T('Show', 'Dikhao')}>
              <select value={show} onChange={e => setShow(e.currentTarget.value)}>
                <option value="all">{T('All', 'Sab')}</option>
                <option value="open">{W.outcome('')}</option>
                {OUTCOMES.filter(Boolean).map(o => (
                  <option key={o} value={o}>
                    {W.outcome(o)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div class="track">
            {rows.map(a => (
              <div class="trow" key={a.id}>
                <Postmark a={a} />
                <div class="grow">
                  <button type="button" class="link big" onClick={() => go(`send/${a.id}`)}>
                    {a.job.title || a.subject}
                  </button>
                  <span>{[a.job.company, a.job.city].filter(Boolean).join(', ')}</span>
                  <small>
                    {a.route === 'email' ? a.to : W.route(a.route)}, {since(a.sentAt || a.submittedAt)}
                  </small>
                </div>
                <Field label={T('Their answer', 'Unka jawab')}>
                  <select
                    value={a.outcome || ''}
                    onChange={e => {
                      const outcome = e.currentTarget.value;
                      patch('apps', a.id, x => ({
                        ...x,
                        outcome,
                        hist: [...x.hist, { at: new Date().toISOString(), s: x.state, by: 'you', outcome }]
                      }));
                    }}
                  >
                    {OUTCOMES.map(o => (
                      <option key={o} value={o}>
                        {W.outcome(o)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={T('Notes', 'Notes')}>
                  <Text value={a.notes || ''} onChange={notes => patch('apps', a.id, { notes })} />
                </Field>
                {a.outcome === 'interview' && (
                  <div class="talk">
                    <Field label={T('When is the interview', 'Interview kab hai')}>
                      <input
                        type="datetime-local"
                        value={a.talkAt || ''}
                        onChange={e => patch('apps', a.id, { talkAt: e.currentTarget.value })}
                      />
                    </Field>
                    {a.talkAt && (
                      <a class="btn" href={calendarLink(a.job, a.talkAt)} target="_blank" rel="noreferrer">
                        {T('Put it in Google Calendar', 'Google Calendar mein daalo')}
                      </a>
                    )}
                  </div>
                )}
                <div class="acts">
                  {a.route === 'email' && (
                    <a class="btn" href={mail(a)} target="_blank" rel="noreferrer">
                      {T('Look for replies', 'Jawab dekho')}
                    </a>
                  )}
                  <Btn onClick={() => go(`track/${a.id}`)}>{T('Interview sheet', 'Interview taiyaari')}</Btn>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <Empty title={T('Your applications will be listed here', 'Aapki applications yahan dikhengi')}>
          <p>
            {T(
              'Each one shows whether it was sent, submitted or confirmed. Those are different things.',
              'Har ek par likha hoga ki bheji gayi, submit hui ya confirm hui. Yeh teeno alag baatein hain.'
            )}
          </p>
          <Btn kind="pri" onClick={() => go('openings')}>
            {T('Go to openings', 'Openings dekho')}
          </Btn>
        </Empty>
      )}
      {cur && <Sheet a={cur} onClose={() => go('track')} />}
    </>
  );
}
function Sheet({ a, onClose }) {
  const d = useContext(Ctx),
    j = d.jobs.find(x => x.id === a.jobId) || { ...a.job, text: '' },
    s = interviewSheet(d.p, j);
  const L = ({ t, i }) => (
    <section>
      <h3>{t}</h3>
      <ul>
        {i.map((x, n) => (
          <li key={n}>{x}</li>
        ))}
      </ul>
    </section>
  );
  return (
    <Dialog
      wide
      title={T(`Interview: ${a.job.title}, ${a.job.company}`, `Interview: ${a.job.title}, ${a.job.company}`)}
      onClose={onClose}
      actions={
        <Btn kind="pri" onClick={() => window.print()}>
          {T('Print', 'Print karo')}
        </Btn>
      }
    >
      <div class="print">
        <h2 class="only">
          {a.job.title}, {a.job.company}
        </h2>
        <section>
          <h3>{T('Your points to talk about', 'Apne yeh points bolo')}</h3>
          <ul>
            {s.points.map((x, n) => (
              <li key={n}>
                {x.t} <small>({x.from})</small>
              </li>
            ))}
          </ul>
        </section>
        <L t={T('Questions to expect', 'Yeh sawaal aa sakte hain')} i={s.questions} />
        <L t={T('Questions you can ask', 'Aap yeh poochh sakte ho')} i={s.ask} />
        <L t={T('Take with you', 'Saath le jao')} i={s.carry} />
      </div>
    </Dialog>
  );
}
