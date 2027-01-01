import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  Ctx,
  Btn,
  Field,
  Group,
  Text,
  useAsync,
  Err,
  Dialog,
  Tag,
  Check,
  go,
  say,
  askWeb,
  lookNow,
  Empty,
  since
} from './bits.jsx';
import { T } from '../core/i18n.js';
import { PHONE } from '../core/where.js';
import { phone } from './phone.js';
import { W } from './words.js';
import { useScores } from './scores.js';
import { patch, put, kv, get, del } from '../platform/db.js';
import { setKv, saveSettings } from '../platform/state.js';
import {
  jobFromLink,
  fillText,
  siteEmails,
  guessSite,
  hunterEmails,
  adzuna,
  searchLinks,
  emailSearchLink,
  siteSearchLink,
  boardAtHome
} from '../platform/sources.js';
import { jobFromText, splitAds, dress, forRole } from '../core/parse-job.js';
import { ocrDoubt, isFreeMail, emailsInText, joinEmails } from '../core/emails.js';
import { prepare, approve, routeOf, bestEmail, liveFor, docs } from '../platform/apply.js';
import { norm, clean, hostOf, uniq, safeUrl } from '../core/util.js';
import { nearby, matchJob, nearestRole } from '../core/match.js';
import { blockedHit } from '../core/rules.js';
import { ATS, closedSite } from '../core/ats.js';
import { openManual } from './send.jsx';
const VIA = [
  ['', ['Not sure', 'Yaad nahi']],
  ['linkedin', ['LinkedIn']],
  ['naukri', ['Naukri']],
  ['instagram', ['Instagram']],
  ['whatsapp', ['WhatsApp']],
  ['facebook', ['Facebook']],
  ['newspaper', ['Newspaper', 'Akhbaar']],
  ['jobbank', ['Job Bank']],
  ['link', ['Company website', 'Company ki website']]
];
const F0 = { q: '', city: '', country: '', route: '', score: 0, mode: '', src: '', days: '', show: 'open' };
export function Openings() {
  const d = useContext(Ctx),
    [a, b] = d.sub.split('/');
  if (a === 'companies') return <Companies />;
  return (
    <>
      <List openId={a === 'job' ? b : ''} />
      {a === 'add' && <AddJob onClose={() => go('openings')} />}
    </>
  );
}

function List({ openId }) {
  const d = useContext(Ctx),
    scores = useScores(d),
    [f, setF] = useState(F0),
    [sel, setSel] = useState(new Set()),
    [n, setN] = useState(60),
    [work, setWork] = useState(null),
    [filt, setFilt] = useState(false),
    place = useRef(0);
  useEffect(() => {
    kv('filters', F0).then(v => setF({ ...F0, ...v }));
  }, []);
  const upd = x =>
    setF(o => {
      const v = { ...o, ...x };
      setKv('filters', v);
      setN(60);
      return v;
    });
  const live = useMemo(
    () => new Map(d.apps.filter(a => a.kind !== 'follow' && a.state !== 'cancelled').map(a => [a.jobId, a])),
    [d.apps]
  );
  const rows = useMemo(
    () =>
      d.jobs
        .map(j => ({ j, m: scores.get(j.id), a: live.get(j.id), r: routeOf(j) }))
        .filter(({ j, m, a, r }) => {
          const s = f.show;
          if (s === 'hidden' ? !j.hidden : j.hidden) return false;
          if (s === 'open' && (a || j.gone)) return false;
          if (s === 'saved' && !j.saved) return false;
          if (s === 'new' && (!j.isNew || a || j.gone)) return false;
          if (s === 'applied' && !a) return false;
          if (
            f.q &&
            !norm(f.q)
              .split(/[\s,]+/)
              .every(w => norm(`${j.title} ${j.company}`).includes(w))
          )
            return false;
          if (
            f.city &&
            !f.city.split(',').some(c => nearby(j.city, clean(c))) &&
            !(j.mode === 'remote' && /remote/i.test(f.city))
          )
            return false;
          if (f.country && j.country !== f.country && !(j.mode === 'remote' && !j.country)) return false;
          if (f.route && r !== f.route) return false;
          if (f.mode && j.mode !== f.mode) return false;
          if (f.src && W.src(j.source) !== f.src) return false;
          if (f.score && (m?.score ?? 0) < f.score) return false;
          if (f.days && Date.now() - new Date(j.posted || j.addedAt) > f.days * 864e5) return false;
          return true;
        })
        .sort(
          (x, y) =>
            (y.j.saved ? 1 : 0) - (x.j.saved ? 1 : 0) ||
            (y.m?.score ?? 0) - (x.m?.score ?? 0) ||
            (x.j.addedAt < y.j.addedAt ? 1 : -1)
        ),
    [d.jobs, live, f, scores.size]
  );
  const ids = [...sel].filter(i => rows.some(r => r.j.id === i));
  const open = openId && d.jobs.find(j => j.id === openId);
  const srcs = uniq(d.jobs.map(j => W.src(j.source)));
  const used =
    ['city', 'country', 'route', 'score', 'mode', 'src', 'days'].filter(k => f[k]).length + (f.show !== 'open' ? 1 : 0);
  // On a narrow screen the job takes the place of the list. Closing it goes back to the same line.
  useEffect(() => {
    if (!matchMedia('(max-width: 1080px)').matches) return;
    scrollTo({ top: open ? 0 : place.current, behavior: 'instant' });
  }, [!!open, openId]);
  const applyTo = list => setWork({ ids: list });
  const tog = id =>
    setSel(s => {
      const x = new Set(s);
      x.has(id) ? x.delete(id) : x.add(id);
      return x;
    });
  const seen = j => {
    if (j.isNew) patch('jobs', j.id, { isNew: false });
    if (!open) place.current = scrollY;
    go(`openings/job/${j.id}`);
  };
  return (
    <div class={`split ${open ? 'has' : ''}`}>
      <div class="listcol">
        <header class="top">
          <h1>{T('Openings', 'Openings')}</h1>
          <div class="acts">
            <Btn onClick={() => go('openings/companies')}>
              {T(`Companies (${d.s.watch.length})`, `Companies (${d.s.watch.length})`)}
            </Btn>
            <Btn kind="pri" onClick={() => go('openings/add')}>
              {T('Add a job', 'Job daalo')}
            </Btn>
          </div>
        </header>
        <div class={`filters folds ${filt ? 'open' : ''}`}>
          <Field label={T('Job or company', 'Job ya company')}>
            <Text type="search" wait={150} value={f.q} onChange={q => upd({ q })} />
          </Field>
          <button type="button" class="btn narrow" aria-expanded={filt} onClick={() => setFilt(!filt)}>
            {T('Filter', 'Filter')}
            {used > 0 && ` (${used})`}
          </button>
          <Field label={T('City', 'Sheher')}>
            <Text wait={250} value={f.city} placeholder={d.p.city} onChange={city => upd({ city })} />
          </Field>
          <Field label={T('Country', 'Desh')}>
            <select value={f.country} onChange={e => upd({ country: e.currentTarget.value })}>
              <option value="">{T('Any', 'Koi bhi')}</option>
              <option value="IN">India</option>
              <option value="CA">Canada</option>
            </select>
          </Field>
          <Field label={T('Match', 'Match')}>
            <select value={f.score} onChange={e => upd({ score: +e.currentTarget.value })}>
              <option value="0">{T('All', 'Sab')}</option>
              {[40, 55, 70, 85].map(x => (
                <option key={x} value={x}>
                  {x}+
                </option>
              ))}
            </select>
          </Field>
          <Field label={T('How to apply', 'Apply kaise')}>
            <select value={f.route} onChange={e => upd({ route: e.currentTarget.value })}>
              <option value="">{T('Any', 'Koi bhi')}</option>
              {['email', 'form', 'manual'].map(r => (
                <option key={r} value={r}>
                  {W.route(r)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T('Show', 'Dikhao')}>
            <select value={f.show} onChange={e => upd({ show: e.currentTarget.value })}>
              {[
                ['open', ['Not applied yet', 'Jin par apply nahi kiya']],
                ['new', ['New', 'Nayi']],
                ['saved', ['Shortlisted', 'Shortlist']],
                ['applied', ['Applied', 'Apply kiya']],
                ['hidden', ['Hidden', 'Chhupayi hui']],
                ['all', ['All', 'Sab']]
              ].map(([k, l]) => (
                <option key={k} value={k}>
                  {T(...l)}
                </option>
              ))}
            </select>
          </Field>
          <details class="more">
            <summary>{T('More', 'Aur')}</summary>
            <div class="grid">
              <Field label={T('Where you work', 'Kaam kahan se')}>
                <select value={f.mode} onChange={e => upd({ mode: e.currentTarget.value })}>
                  <option value="">{T('Any', 'Koi bhi')}</option>
                  <option value="remote">{T('From home', 'Ghar se')}</option>
                  <option value="hybrid">{T('Both', 'Dono')}</option>
                  <option value="onsite">{T('Office', 'Office')}</option>
                </select>
              </Field>
              <Field label={T('Added in', 'Kab aayi')}>
                <select value={f.days} onChange={e => upd({ days: e.currentTarget.value })}>
                  <option value="">{T('Any time', 'Kabhi bhi')}</option>
                  <option value="1">{T('Today', 'Aaj')}</option>
                  <option value="7">{T('7 days', '7 din')}</option>
                  <option value="30">{T('30 days', '30 din')}</option>
                </select>
              </Field>
              <Field label={T('Came from', 'Kahan se mili')}>
                <select value={f.src} onChange={e => upd({ src: e.currentTarget.value })}>
                  <option value="">{T('Anywhere', 'Kahin se bhi')}</option>
                  {srcs.map(s => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
            </div>
          </details>
        </div>
        <div class="row count">
          <label class="check">
            <input
              type="checkbox"
              checked={rows.length > 0 && ids.length === Math.min(rows.length, n)}
              onChange={e =>
                setSel(
                  e.currentTarget.checked
                    ? new Set(
                        rows
                          .slice(0, n)
                          .filter(r => !r.a)
                          .map(r => r.j.id)
                      )
                    : new Set()
                )
              }
            />
            <span>{T(`${rows.length} openings`, `${rows.length} openings`)}</span>
          </label>
          <span class="soft">
            {T(
              'Match is an estimate: skills 50, kind of job 22, experience 14, place 14.',
              'Match ek andaaza hai: skills 50, kaam ka type 22, experience 14, jagah 14.'
            )}
          </span>
        </div>
        {rows.length ? (
          <ul class="jobs">
            {rows.slice(0, n).map(({ j, m, a, r }) => (
              <li key={j.id} class={`${openId === j.id ? 'cur' : ''} ${j.isNew ? 'new' : ''}`}>
                <input
                  type="checkbox"
                  aria-label={`${T('Select', 'Chuno')}: ${j.title}, ${j.company}`}
                  checked={sel.has(j.id)}
                  disabled={!!a}
                  onChange={() => tog(j.id)}
                />
                <button type="button" class="open" onClick={() => seen(j)}>
                  <span
                    class="score"
                    title={m?.sure ? '' : T('Rough: the advert says little', 'Kachcha andaaza: ad mein kam likha hai')}
                  >
                    {m ? m.score : '\u2026'}
                  </span>
                  <span class="grow">
                    <b>{j.title || T('Untitled', 'Bina naam')}</b>
                    <span>{[j.company, j.city].filter(Boolean).join(', ')}</span>
                  </span>
                  <span class="tags">
                    {a ? <Tag kind="ok">{W.state(a.state)}</Tag> : <Tag kind={r === 'email' ? 'go' : ''}>{W.route(r)}</Tag>}
                    {j.signs?.length > 0 && <Tag kind="bad">{T('Careful', 'Sambhal kar')}</Tag>}
                    {j.gone && <Tag>{T('Closed', 'Band')}</Tag>}
                    <small>{since(j.posted || j.addedAt)}</small>
                  </span>
                </button>
                <button
                  type="button"
                  class={`star ${j.saved ? 'on' : ''}`}
                  aria-pressed={!!j.saved}
                  aria-label={T('Shortlist', 'Shortlist')}
                  onClick={() => patch('jobs', j.id, { saved: !j.saved })}
                >
                  {j.saved ? '\u2605' : '\u2606'}
                </button>
              </li>
            ))}
          </ul>
        ) : d.jobs.length ? (
          <Empty title={T('Nothing matches these filters', 'In filters mein kuch nahi mila')}>
            <Btn onClick={() => upd(F0)}>{T('Clear filters', 'Filter hatao')}</Btn>
          </Empty>
        ) : (
          <Empty title={T('No openings yet', 'Abhi koi opening nahi')}>
            <p>
              {T(
                'Paste a job link, a WhatsApp or LinkedIn post, or a screenshot. Or choose companies and the app looks at them every day.',
                'Job ka link, WhatsApp ya LinkedIn post, ya screenshot daalo. Ya companies chuno, app unhe roz dekhega.'
              )}
            </p>
            <div class="acts">
              <Btn kind="pri" onClick={() => go('openings/add')}>
                {T('Add a job', 'Job daalo')}
              </Btn>
              <Btn onClick={() => go('openings/companies')}>{T('Choose companies', 'Companies chuno')}</Btn>
            </div>
          </Empty>
        )}
        {rows.length > n && <Btn onClick={() => setN(n + 100)}>{T('Show more', 'Aur dikhao')}</Btn>}
        {ids.length > 0 && (
          <div class="bulk">
            <b>{T(`${ids.length} selected`, `${ids.length} chuni`)}</b>
            <Btn kind="pri" onClick={() => applyTo(ids)}>
              {T(`Apply to ${ids.length}`, `${ids.length} par apply karo`)}
            </Btn>
            <Btn onClick={() => ids.forEach(i => patch('jobs', i, { saved: true }))}>{T('Shortlist', 'Shortlist')}</Btn>
            <Btn
              onClick={() => {
                ids.forEach(i => patch('jobs', i, { hidden: true }));
                setSel(new Set());
                d.tell(T(`${ids.length} hidden`, `${ids.length} chhupa di`), () =>
                  ids.forEach(i => patch('jobs', i, { hidden: false }))
                );
              }}
            >
              {T('Hide', 'Chhupao')}
            </Btn>
            <Btn kind="quiet" onClick={() => setSel(new Set())}>
              {T('Clear', 'Hatao')}
            </Btn>
          </div>
        )}
      </div>
      {open && (
        <Detail
          key={open.id}
          j={open}
          m={scores.get(open.id) || matchJob(d.p, open)}
          onApply={o => setWork({ ids: [open.id], ...o })}
        />
      )}
      {work && (
        <ApplyRun
          {...work}
          onClose={() => {
            setWork(null);
            setSel(new Set());
          }}
        />
      )}
    </div>
  );
}
// One press: prepares every chosen job, queues the clean emails, lists what needs a look, then opens forms one by one
export function ApplyRun({ ids, route, general, onClose }) {
  const d = useContext(Ctx),
    [st, setSt] = useState({ n: 0, out: [] }),
    stop = useRef(false);
  const must = d.p.unchecked.length || !d.p.name || !d.p.email;
  useEffect(() => {
    if (must) return;
    (async () => {
      const out = [];
      for (const id of ids) {
        if (stop.current) break;
        const j = await get('jobs', id);
        setSt({ n: out.length, out: [...out], cur: j });
        let r;
        try {
          const full = await fillText(j);
          await put('jobs', { ...full, isNew: false });
          const a = await prepare(full, { route, general });
          if (d.s.google.email && a.route === 'email' && !a.stop?.length && !a.ask?.length && a.state === 'needOk') {
            const q = await approve([a.id]);
            r = { j, a: q.queued[0] || q.held[0] || a };
          } else r = { j, a };
        } catch (e) {
          console.warn('[apply-saathi]', e);
          r = { j, e };
        }
        out.push(r);
      }
      setSt({ n: out.length, out, end: true });
    })();
    return () => {
      stop.current = true;
    };
  }, []);
  const g = k => st.out.filter(k),
    q = g(r => r.a?.state === 'queued'),
    ok = g(r => r.a?.route === 'email' && r.a.state === 'needOk'),
    can = r => ['needOk', 'action', 'draft'].includes(r.a.state),
    fm = g(r => r.a?.route === 'form' && can(r)),
    mn = g(r => r.a?.route === 'manual' && can(r)),
    no = g(r => r.a?.route === 'none'),
    bad = g(r => r.e);
  if (must)
    return (
      <Dialog
        title={T('First your CV', 'Pehle aapka CV')}
        onClose={onClose}
        actions={
          <Btn kind="pri" onClick={() => go('cv')}>
            {T('Open My CV', 'Mera CV kholo')}
          </Btn>
        }
      >
        <p>
          {T(
            'Add your details and confirm them once. Then every application uses them.',
            'Apni details bharo aur ek baar confirm karo. Phir har application mein wahi jayengi.'
          )}
        </p>
      </Dialog>
    );
  return (
    <Dialog
      title={
        st.end
          ? T('Ready', 'Taiyaar')
          : T(`Preparing ${st.n + 1} of ${ids.length}`, `${ids.length} mein se ${st.n + 1} taiyaar ho rahi hai`)
      }
      onClose={onClose}
      actions={
        st.end && (
          <>
            {ok.length > 0 && (
              <Btn
                kind={fm.length ? '' : 'pri'}
                onClick={() => {
                  onClose();
                  go('send');
                }}
              >
                {T(`Read ${ok.length} email${ok.length > 1 ? 's' : ''} and send`, `${ok.length} email padh kar bhejo`)}
              </Btn>
            )}
            {fm.length > 0 && (
              <Btn
                kind="pri"
                onClick={async () => {
                  await say('startForms', { ids: fm.map(r => r.a.id) });
                  onClose();
                }}
              >
                {PHONE
                  ? T(`Open ${fm.length} form${fm.length > 1 ? 's' : ''}`, `${fm.length} form kholo`)
                  : T(`Open ${fm.length} form${fm.length > 1 ? 's' : ''}, filled`, `${fm.length} form bhar kar kholo`)}
              </Btn>
            )}
            {mn.length > 0 && (
              <Btn
                kind={fm.length || ok.length ? '' : 'pri'}
                onClick={async () => {
                  await openManual(mn[0].a);
                  onClose();
                }}
              >
                {PHONE
                  ? T('Open the site', 'Site kholo')
                  : T('Open the site, files download', 'Site kholo, files download hongi')}
              </Btn>
            )}
            {!ok.length && !fm.length && !mn.length && (
              <Btn kind="pri" onClick={onClose}>
                {T('Done', 'Ho gaya')}
              </Btn>
            )}
          </>
        )
      }
    >
      {!st.end ? (
        <>
          <progress max={ids.length} value={st.n} />
          <p>{st.cur && `${st.cur.title}, ${st.cur.company}`}</p>
          <p class="soft">
            {T(
              'Making the CV and letter for this job from your own details, and checking both files.',
              'Is job ke liye aapki apni details se CV aur letter ban raha hai, aur dono files check ho rahi hain.'
            )}
          </p>
        </>
      ) : (
        <div class="result">
          {q.length > 0 && (
            <p class="note ok">
              <b>{T(`${q.length} in line.`, `${q.length} line mein.`)}</b>{' '}
              {PHONE
                ? T(
                    'They go one by one, a minute apart. Keep this page open until they are done.',
                    'Ek-ek karke jayenge, beech mein ek minute. Tab tak yeh page khula rakho.'
                  )
                : T(
                    'They go by themselves during office hours. You can undo for 15 minutes.',
                    'Office time mein apne aap jayenge. 15 minute tak wapas le sakte ho.'
                  )}
            </p>
          )}
          {ok.length > 0 && (
            <div>
              <b>{T(`${ok.length} need one look from you`, `${ok.length} ko aap ek baar dekh lo`)}</b>
              <ul>
                {ok.slice(0, 8).map(r => (
                  <li key={r.j.id}>
                    {r.j.title}, {r.j.company}: {W.hold(r.a.stop?.[0] || r.a.ask?.[0])}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {fm.length > 0 && (
            <p>
              <b>{T(`${fm.length} have a form.`, `${fm.length} mein form hai.`)}</b>{' '}
              {PHONE
                ? T(
                    'A phone cannot fill it by itself. The app keeps every answer one tap away to copy.',
                    'Phone par form khud nahi bharta. App har jawab ek tap mein copy karne ko deta hai.'
                  )
                : T(
                    'The app opens each one filled. You check, answer what is left and press Submit.',
                    'App har form bhar kar kholega. Aap dekho, jo bacha ho bharo aur Submit dabao.'
                  )}
            </p>
          )}
          {mn.length > 0 && (
            <p>
              <b>
                {T(
                  `${mn.length} on a site where apps may not work.`,
                  `${mn.length} aisi site par hai jahan app kaam nahi kar sakta.`
                )}
              </b>{' '}
              {PHONE
                ? T(
                    'Your CV, letter and answers are ready, and you apply there yourself.',
                    'CV, letter aur jawab taiyaar milenge, wahan apply aap karoge.'
                  )
                : T(
                    'Your CV and letter download, and you apply there yourself.',
                    'CV aur letter download ho jayenge, wahan apply aap karoge.'
                  )}
            </p>
          )}
          {no.length > 0 && (
            <div>
              <b>{T(`${no.length} have no address yet`, `${no.length} ka address nahi hai`)}</b>
              <ul>
                {no.map(r => (
                  <li key={r.j.id}>
                    <button
                      type="button"
                      class="link"
                      onClick={() => {
                        onClose();
                        go(`openings/job/${r.j.id}`);
                      }}
                    >
                      {r.j.title}, {r.j.company}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {bad.length > 0 && (
            <p class="note bad">
              {T(
                `${bad.length} could not be prepared. Try those again.`,
                `${bad.length} taiyaar nahi hui. Unhe dobara try karo.`
              )}
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}
function Detail({ j, m, onApply }) {
  const d = useContext(Ctx),
    a = liveFor(d.apps, j.id),
    friend = d.friends.filter(
      f =>
        j.company && norm(f.company) && (norm(j.company).includes(norm(f.company)) || norm(f.company).includes(norm(j.company)))
    );
  const [edit, setEdit] = useState(!j.title || !j.company);
  const r = routeOf(j),
    link = j.applyUrl || j.url;
  const block = blockedHit(d.s.rules, j.company);
  useEffect(() => {
    if ((j.text || '').length < 200 && j.board)
      fillText(j)
        .then(x => x !== j && put('jobs', x))
        .catch(() => {});
  }, [j.id]);
  return (
    <aside class="detail">
      <header>
        <div>
          <h2>{j.title || T('Job', 'Job')}</h2>
          <p>{[j.company, j.city].filter(Boolean).join(', ')}</p>
        </div>
        <button type="button" class="x" aria-label={T('Close', 'Band karo')} onClick={() => go('openings')}>
          ×
        </button>
      </header>
      <div class="acts">
        {a ? (
          <Btn onClick={() => go(`send/${a.id}`)}>{W.state(a.state)}</Btn>
        ) : (
          <>
            {r === 'email' && (
              <Btn kind="pri" onClick={() => onApply({})}>
                {T('Apply by email', 'Email se apply karo')}
              </Btn>
            )}
            {link && (
              <Btn kind={r === 'email' ? '' : 'pri'} onClick={() => onApply({ route: closedSite(link) ? 'manual' : 'form' })}>
                {closedSite(link)
                  ? T('Open the site with files ready', 'Files ke saath site kholo')
                  : PHONE
                    ? T('Apply by form', 'Form se apply karo')
                    : T('Fill the form', 'Form bharo')}
              </Btn>
            )}
            {r !== 'email' && bestEmail(j) && (
              <Btn onClick={() => onApply({ route: 'email' })}>{T('Email instead', 'Form ki jagah email karo')}</Btn>
            )}
          </>
        )}
        {link && (
          <a class="btn" href={link} target="_blank" rel="noreferrer">
            {T('See advert', 'Ad dekho')}
          </a>
        )}
        <Btn kind="quiet" onClick={() => setEdit(!edit)}>
          {T('Correct details', 'Details theek karo')}
        </Btn>
      </div>
      {j.signs?.length > 0 && (
        <div class="note bad">
          <b>{T('Be careful with this one', 'Is ad se sambhal kar')}</b>
          <ul>
            {j.signs.map(s => (
              <li key={s}>{W.sign(s)}</li>
            ))}
          </ul>
          {T(
            'Never pay for a job. This is a warning, the decision is yours.',
            'Job ke liye kabhi paise mat do. Yeh sirf chetavni hai, faisla aapka.'
          )}
        </div>
      )}
      {block && <p class="note bad">{W.hold('blocked')}</p>}
      {j.gone && <p class="note">{T('The company has taken this job down.', 'Company ne yeh job hata di hai.')}</p>}
      {edit && (
        <div class="grid box">
          <Field label={T('Post', 'Post')}>
            <Text value={j.title} onChange={title => patch('jobs', j.id, { title })} />
          </Field>
          <Field label={T('Company', 'Company')}>
            <Text value={j.company} onChange={company => patch('jobs', j.id, { company })} />
          </Field>
          <Field label={T('City', 'Sheher')}>
            <Text
              value={j.city}
              onChange={city => patch('jobs', j.id, x => ({ ...dress({ ...x, city, country: '' }), id: x.id }))}
            />
          </Field>
          <Field label={T('Country', 'Desh')}>
            <select value={j.country} onChange={e => patch('jobs', j.id, { country: e.currentTarget.value })}>
              <option value="">?</option>
              <option value="IN">India</option>
              <option value="CA">Canada</option>
              <option value="OTHER">{T('Other', 'Koi aur')}</option>
            </select>
          </Field>
          <Field label={T('Where did you see it', 'Kahan dekha')}>
            <select value={j.via || ''} onChange={e => patch('jobs', j.id, { via: e.currentTarget.value })}>
              {VIA.map(([k, l]) => (
                <option key={k} value={k}>
                  {T(...l)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T('Apply link', 'Apply ka link')}>
            <Text value={link || ''} onChange={v => patch('jobs', j.id, { applyUrl: safeUrl(v) })} />
          </Field>
        </div>
      )}
      {friend.length > 0 && (
        <p class="note ok">
          <b>{friend[0].name || T('A friend', 'Ek dost')}</b>{' '}
          {T(
            `is linked to ${friend[0].company}. Ask for a referral first.`,
            `${friend[0].company} se jude hain. Pehle referral maango.`
          )}{' '}
          {friend[0].contact} {friend[0].note}
        </p>
      )}
      <Emails j={j} />
      <section>
        <h3>
          {T(`Match ${m.score}`, `Match ${m.score}`)}
          {!m.sure && <small> {T('rough, the advert says little', 'kachcha, ad mein kam likha hai')}</small>}
        </h3>
        <dl class="parts">
          {m.parts.map(x => (
            <div key={x.k}>
              <dt>{W.part(x.k)}</dt>
              <dd>
                {x.v == null ? (
                  T('not given', 'nahi likha')
                ) : (
                  <>
                    <meter min="0" max="1" value={x.v} />
                    {Math.round(x.v * x.w)}/{x.w}
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
        {m.got.length > 0 && (
          <p>
            {T('You have:', 'Aapke paas hai:')} {m.got.join(', ')}
          </p>
        )}
        {m.miss.length > 0 && (
          <p>
            {T('They also ask:', 'Yeh bhi maanga hai:')} {m.miss.join(', ')}.{' '}
            <span class="soft">{T('Add only if you really know it.', 'Tabhi jodo jab sach mein aata ho.')}</span>
          </p>
        )}
        {m.abroad && (
          <p class="note">
            {T(
              'This job is in another country. Check your right to work there; the app never answers that question for you.',
              'Yeh job doosre desh mein hai. Wahan kaam karne ki permission dekh lo; app iska jawab khud nahi deta.'
            )}
          </p>
        )}
      </section>
      <dl class="facts2">
        {[
          [
            T('Experience asked', 'Experience chahiye'),
            j.years && (j.years.max ? `${j.years.min} - ${j.years.max}` : `${j.years.min}+`)
          ],
          [T('Pay', 'Salary'), j.salary],
          [T('Last date', 'Aakhri date'), j.closes],
          [T('Added by', 'Kisne daala'), j.by],
          [T('Source', 'Kahan se'), `${W.src(j.source)}, ${since(j.addedAt)}`]
        ]
          .filter(x => x[1])
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      {j.text && (
        <details class="text" open>
          <summary>{T('Full advert', 'Poora ad')}</summary>
          <div>{j.text}</div>
        </details>
      )}
      <div class="acts">
        <Btn
          kind="quiet"
          onClick={() => {
            patch('jobs', j.id, { hidden: !j.hidden });
            go('openings');
          }}
        >
          {j.hidden ? T('Show again', 'Phir dikhao') : T('Hide this job', 'Yeh job chhupao')}
        </Btn>
        {j.company && !block && (
          <Btn
            kind="quiet"
            onClick={() =>
              saveSettings(s => ({ ...s, rules: { ...s.rules, blocked: uniq([...s.rules.blocked, j.company]) } })).then(() =>
                d.tell(T(`${j.company} is blocked`, `${j.company} block kar di`))
              )
            }
          >
            {T('Never apply to this company', 'Is company ko kabhi mat bhejo')}
          </Btn>
        )}
      </div>
    </aside>
  );
}
function Emails({ j }) {
  const d = useContext(Ctx),
    a = useAsync(),
    [site, setSite] = useState(j.site || ''),
    [hint, setHint] = useState([]),
    [step, setStep] = useState(''),
    [none, setNone] = useState(false);
  const list = (j.emails || []).filter(e => e.fit > 0);
  const merge = async add => {
    await patch('jobs', j.id, x => ({ ...x, site: site || x.site, emails: joinEmails(x.emails, add) }));
    setNone(!add.length);
    if (add.length) d.tell(T(`${add.length} address found`, `${add.length} address mila`));
  };
  const find = () =>
    a.run(async () => {
      setNone(false);
      let s = site;
      if (!s) {
        const g = await guessSite(j);
        if (!g.length) {
          setHint(['?']);
          return;
        }
        if (g[0].why === 'wikidata') {
          setHint(g);
          setSite(g[0].url);
          return;
        }
        s = g[0].url;
        setSite(s);
      }
      const r = await siteEmails(s, { onStep: u => setStep(u) }).finally(() => setStep(''));
      setHint([]);
      if (r.board && !d.s.watch.some(w => w.token === r.board.token)) setHint([{ board: r.board }]);
      await merge(r.emails.map(e => ({ ...e, seenAt: e.seenAt })));
    });
  const typed = v => {
    const e = emailsInText(v)[0];
    if (e) merge([{ email: e, fit: 90, kind: 'typed', url: '', seenAt: new Date().toISOString() }]);
  };
  return (
    <section class="emails">
      <h3>{T('Hiring email', 'HR ka email')}</h3>
      {list.length ? (
        <ul>
          {list.map((e, n) => (
            <li key={e.email}>
              <div class="grow">
                <b>{e.email}</b>
                <span>
                  {W.kind(e.kind)}
                  {e.who ? `, ${e.who}` : ''}
                  {e.post ? ` (${e.post})` : ''}
                  {e.url ? (
                    <>
                      {' '}
                      <a href={e.url} target="_blank" rel="noreferrer">
                        {T('see where', 'kahan likha hai')}
                      </a>
                    </>
                  ) : (
                    ''
                  )}
                  {isFreeMail(e.email) ? `. ${W.hold('freeMail')}` : ''}
                  {e.side ? `. ${W.hold('sideAddress')}` : ''}
                </span>
                {e.kind === 'post' && !e.checked && (
                  <span class="doubt">
                    {ocrDoubt(e.email).length > 0 &&
                      j.source === 'shot' &&
                      T(
                        `Look closely at: ${ocrDoubt(e.email).join('  ')}`,
                        `Dhyaan se dekho: ${ocrDoubt(e.email).join('  ')}`
                      )}{' '}
                    <button
                      type="button"
                      class="link"
                      onClick={() =>
                        patch('jobs', j.id, x => ({
                          ...x,
                          emails: x.emails.map(y => (y.email === e.email ? { ...y, checked: true } : y))
                        }))
                      }
                    >
                      {T('Spelling is right', 'Spelling sahi hai')}
                    </button>
                  </span>
                )}
              </div>
              {(n > 0 || e.side) && (
                <button
                  type="button"
                  class="link"
                  onClick={() =>
                    patch('jobs', j.id, x => ({
                      ...x,
                      emails: x.emails
                        .map(y => (y.email === e.email ? { ...y, fit: 200, side: false } : { ...y, fit: Math.min(y.fit, 150) }))
                        .sort((p, q) => q.fit - p.fit)
                    }))
                  }
                >
                  {T('Use this', 'Yeh use karo')}
                </button>
              )}
              <button
                type="button"
                class="ic"
                aria-label={`${T('Remove', 'Hatao')} ${e.email}`}
                onClick={() => patch('jobs', j.id, x => ({ ...x, emails: x.emails.filter(y => y.email !== e.email) }))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p class="soft">
          {none
            ? T(
                'No published address on their site. Use the form, or one of the ways below.',
                'Unki site par koi address nahi mila. Form use karo, ya neeche ka koi tareeka.'
              )
            : PHONE
              ? T(
                  'Not in the advert. Find it with one of these ways and paste it here. On a laptop the app looks on the company\u2019s website by itself.',
                  'Ad mein nahi hai. Neeche ke kisi tareeke se dhoondh kar yahan paste karo. Laptop par app company ki website khud dekh leta hai.'
                )
              : T(
                  'Not in the advert. The app can look on the company\u2019s own website.',
                  'Ad mein nahi hai. App company ki apni website par dhoondh sakta hai.'
                )}
        </p>
      )}
      {!PHONE && (
        <div class="inline">
          <Field label={T('Company website', 'Company ki website')}>
            <Text value={site} wait={200} placeholder="company.com" onChange={setSite} />
          </Field>
          <Btn kind={list.length ? '' : 'pri'} busy={a.busy} onClick={() => (d.web ? find() : askWeb())}>
            {d.web ? T('Find email', 'Email dhoondho') : T('Allow websites', 'Websites allow karo')}
          </Btn>
        </div>
      )}
      {step && (
        <p class="soft">
          {T('Reading', 'Padh raha hoon')} {hostOf(step)}
          {new URL(step).pathname}
        </p>
      )}
      <Err e={a.err} />
      {hint[0] === '?' && (
        <p class="note">
          {T('I could not find their website.', 'Website nahi mili.')}{' '}
          <a href={siteSearchLink(j.company)} target="_blank" rel="noreferrer">
            {T('Search it', 'Google par dekho')}
          </a>
          , {T('then paste the address above.', 'phir upar paste karo.')}
        </p>
      )}
      {hint[0]?.why === 'wikidata' && (
        <p class="note">
          {T('Is this the right company?', 'Kya yahi company hai?')} <b>{hostOf(hint[0].url)}</b>{' '}
          {hint[0].note && `(${hint[0].note})`}. {T('If yes, press Find email again.', 'Haan to "Email dhoondho" phir dabao.')}
        </p>
      )}
      {hint[0]?.board && (
        <p class="note ok">
          {T('This company lists its jobs openly.', 'Yeh company apni jobs khule mein dikhati hai.')}{' '}
          <button
            type="button"
            class="link"
            onClick={() => {
              saveSettings(s => ({
                ...s,
                watch: [...s.watch, { ...hint[0].board, company: j.company, site, addedAt: new Date().toISOString() }]
              }));
              setHint([]);
              say('watchNow');
            }}
          >
            {T('Look at it every day', 'Ise roz dekho')}
          </button>
        </p>
      )}
      <details class="ways" open={PHONE && !list.length}>
        <summary>{T('Other ways to find it', 'Address nikaalne ke aur tareeke')}</summary>
        <ul>
          {PHONE && site && (
            <li>
              <a href={safeUrl(/^https?:/i.test(site) ? site : `https://${site}`)} target="_blank" rel="noreferrer">
                {T('Company website', 'Company ki website')}
              </a>
              : {T('look for Careers or Contact.', 'Careers ya Contact dekho.')}
            </li>
          )}
          <li>
            <a href={emailSearchLink(j.company)} target="_blank" rel="noreferrer">
              {T('Ready Google search', 'Taiyaar Google search')}
            </a>
            : {T('open it, and paste here what you find.', 'kholo, jo mile yahan paste karo.')}
          </li>
          <li>
            {d.s.keys.hunter ? (
              <Btn
                busy={a.busy}
                onClick={() =>
                  a.run(async () => {
                    const s = site || (await guessSite(j))[0]?.url;
                    if (!s) {
                      setHint(['?']);
                      return;
                    }
                    await merge(await hunterEmails(hostOf(/^https?:/.test(s) ? s : `https://${s}`), d.s.keys.hunter));
                  })
                }
              >
                {T('Ask Hunter', 'Hunter se poochho')}
              </Btn>
            ) : (
              <>
                Hunter:{' '}
                <button type="button" class="link" onClick={() => go('settings/hunter')}>
                  {T('two easy ways, both optional', 'do aasaan tareeke, dono optional')}
                </button>
              </>
            )}
          </li>
          <li>
            {T(
              'LinkedIn, Instagram or WhatsApp post: add its text or screenshot with "Add a job".',
              'LinkedIn, Instagram ya WhatsApp post: "Job daalo" se uska text ya screenshot daalo.'
            )}
          </li>
          <li>
            <div class="inline">
              <Field label={T('Type or paste an address', 'Address likho ya paste karo')}>
                <input
                  type="text"
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      typed(e.currentTarget.value);
                      e.currentTarget.value = '';
                    }
                  }}
                  onPaste={e => {
                    const t = e.clipboardData.getData('text');
                    if (emailsInText(t).length) {
                      e.preventDefault();
                      typed(t);
                    }
                  }}
                />
              </Field>
            </div>
          </li>
        </ul>
      </details>
    </section>
  );
}
function AddJob({ onClose }) {
  const d = useContext(Ctx),
    a = useAsync(),
    [link, setLink] = useState(''),
    [text, setText] = useState(''),
    [found, setFound] = useState(null),
    [pic, setPic] = useState(''),
    [msg, setMsg] = useState(null),
    file = useRef();
  const [role, setRole] = useState(d.p.targetRoles[0] || d.p.headline || ''),
    [city, setCity] = useState(d.p.city || ''),
    [land, setLand] = useState(d.p.country || 'IN');
  // Of several openings in one post, the one nearest to the person's work is marked first
  const pick = j => ({ ...j, ...(j.roles ? forRole(j, nearestRole(d.p, j.roles)) : {}), on: true });
  const fromText = (t, source, url = '') => {
    const js = splitAds(t).map(x => jobFromText(x, { source, url }));
    setFound(js.map(pick));
    if (!js.some(j => j.emails.length || j.url || j.title)) setMsg({ t: 'weak' });
  };
  const fromPic = f =>
    a.run(async () => {
      setMsg(null);
      setPic(URL.createObjectURL(f));
      const { readImage } = await import('./ocr.js');
      const t = await readImage(f);
      setText(t);
      fromText(t, 'shot');
    });
  // A job advert sent as a PDF or Word file, as schools and agencies do on WhatsApp
  const fromDoc = f =>
    a.run(async () => {
      setMsg(null);
      const [{ readImage }, { adText }] = await Promise.all([import('./ocr.js'), docs()]);
      const t = await adText(f, readImage);
      setText(t);
      fromText(t, 'file');
    });
  const fromFile = f => (f.type.startsWith('image/') ? fromPic(f) : fromDoc(f));
  const fromLink = u =>
    a.run(async () => {
      setMsg(null);
      const url = safeUrl(/^https?:/i.test(u) ? u : `https://${u}`);
      const r = await jobFromLink(url).catch(e => {
        if (e.code !== 'phoneSite') throw e;
        // The page stays closed to a phone, but its link is still worth keeping
        setFound([{ ...jobFromText('', { source: 'link', url }), url, on: true }]);
        setMsg({ t: 'byHand' });
      });
      if (!r) return;
      if (r.board && !r.jobs.length) {
        const b = await boardAtHome(r.board).catch(() => null);
        if (b) {
          setMsg({ t: 'board', b: r.board, js: b.jobs, company: b.company });
          return;
        }
      }
      if (r.jobs.length) {
        setFound(r.jobs.map(pick));
        if (r.board) setMsg({ t: 'boardToo', b: r.board });
      } else setMsg({ t: 'noJob', p: r.page });
    });
  const inbox = async () => {
    const x = await kv('inbox', null);
    if (!x || Date.now() - x.at > 6e5) return;
    await del('kv', 'inbox');
    if (x.kind === 'text') {
      setText(x.text);
      fromText(x.text, 'paste', x.url);
    } else if (x.kind === 'link') {
      setLink(x.url);
      fromLink(x.url);
    } else if (x.kind === 'closed') setMsg({ t: 'closed', site: x.site });
    else if (x.kind === 'html') {
      const { jobFromHtml } = await import('../core/parse-job.js');
      setFound([{ ...pick(jobFromHtml(x.html, x.url, x.text)), source: 'page' }]);
    } else if (x.kind === 'pic') fromPic(x.blob);
    else if (x.kind === 'file') fromDoc(new File([x.blob], x.name || 'advert', { type: x.blob.type }));
  };
  useEffect(() => {
    inbox();
    const p = e => {
      const f = [...(e.clipboardData?.files || [])].find(f => /^image\/|pdf|wordprocessingml/.test(f.type));
      if (f) {
        e.preventDefault();
        fromFile(f);
      }
    };
    addEventListener('paste', p);
    return () => removeEventListener('paste', p);
  }, []);
  const save = async () => {
    const js = found.filter(j => j.on && (j.title || j.emails.length || j.url)).map(({ on, roles, ...j }) => dress(j));
    const r = await say('addJobs', { jobs: js });
    const ids = Array.isArray(r) ? r : [];
    d.tell(
      ids.length ? T(`${ids.length} added`, `${ids.length} job jud gayi`) : T('You already have this job', 'Yeh job pehle se hai')
    );
    if (ids.length === 1) go(`openings/job/${ids[0]}`);
    else onClose();
  };
  const ed = (n, x) => setFound(f => f.map((j, i) => (i === n ? { ...j, ...x } : j)));
  const photo = (
    <>
      <Btn kind={PHONE ? 'pri' : ''} busy={a.busy} onClick={() => file.current.click()}>
        {T('Photo or PDF', 'Photo ya PDF chuno')}
      </Btn>
      <input
        ref={file}
        type="file"
        hidden
        accept="image/*,.pdf,.docx,.txt,.rtf"
        data-t="pic"
        onChange={e => {
          const f = e.currentTarget.files[0];
          if (f) fromFile(f);
          e.currentTarget.value = '';
        }}
      />
    </>
  );
  return (
    <Dialog
      title={T('Add a job', 'Job daalo')}
      onClose={onClose}
      wide
      actions={
        found && (
          <>
            <Btn
              onClick={() => {
                setFound(null);
                setMsg(null);
                setPic('');
              }}
            >
              {T('Back', 'Peeche')}
            </Btn>
            <Btn kind="pri" disabled={!found.some(j => j.on)} onClick={save}>
              {T('Save', 'Save karo')}
            </Btn>
          </>
        )
      }
    >
      {found ? (
        <div class={pic ? 'with' : ''}>
          {pic && <img class="shot" src={pic} alt={T('Your screenshot', 'Aapka screenshot')} />}
          <div class="grow">
            {text && (pic || found[0]?.source === 'file') && (
              <details class="ways">
                <summary>
                  {pic
                    ? T('Text read from the picture', 'Photo se yeh text padha')
                    : T('Text read from the file', 'File se yeh text padha')}
                </summary>
                <textarea rows={7} data-t="ocr" value={text} onInput={e => setText(e.currentTarget.value)} />
                <Btn
                  onClick={() => {
                    setMsg(null);
                    fromText(text, pic ? 'shot' : 'file');
                  }}
                >
                  {T('Fill again from this text', 'Is text se phir bharo')}
                </Btn>
              </details>
            )}
            {found.map((j, n) => (
              <div class="item" key={n}>
                {found.length > 1 && (
                  <Check
                    label={T('Keep this one', 'Ise rakho')}
                    checked={j.on}
                    onChange={e => ed(n, { on: e.currentTarget.checked })}
                  />
                )}
                <div class="grid">
                  {j.roles && (
                    <Group
                      wide
                      label={T(
                        `This post has ${j.roles.length} openings. Which one is yours?`,
                        `Is post mein ${j.roles.length} naukriyan hain. Aapki kaun si?`
                      )}
                    >
                      <div class="chips">
                        {j.roles.map(r => (
                          <button
                            type="button"
                            key={r}
                            class={`chip ${r === j.title ? 'on' : ''}`}
                            aria-pressed={r === j.title}
                            onClick={() => ed(n, forRole(j, r))}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </Group>
                  )}
                  <Field label={T('Post', 'Post')}>
                    <Text value={j.title} onChange={title => ed(n, { title })} />
                  </Field>
                  <Field label={T('Company or school', 'Company ya school')}>
                    <Text value={j.company} onChange={company => ed(n, { company })} />
                  </Field>
                  <Field label={T('City', 'Sheher')}>
                    <Text value={j.city} onChange={city => ed(n, { city, country: '' })} />
                  </Field>
                  <Field label={T('Where did you see it', 'Kahan dekha')}>
                    <select value={j.via || ''} onChange={e => ed(n, { via: e.currentTarget.value })}>
                      {VIA.map(([k, l]) => (
                        <option key={k} value={k}>
                          {T(...l)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {j.emails.map((e, x) => (
                    <Group
                      wide
                      key={x}
                      label={T('Email in it', 'Isme email')}
                      hint={
                        j.source === 'shot' && ocrDoubt(e.email).length
                          ? T(
                              `Compare with the picture, especially: ${ocrDoubt(e.email).join('  ')}`,
                              `Photo se milao, khaas kar: ${ocrDoubt(e.email).join('  ')}`
                            )
                          : ''
                      }
                    >
                      <div class="inline">
                        <Text
                          value={e.email}
                          aria-label={T('Email in it', 'Isme email')}
                          onChange={v =>
                            ed(n, {
                              emails: j.emails.map((y, z) =>
                                z === x ? { ...y, email: clean(v).toLowerCase(), checked: true } : y
                              )
                            })
                          }
                        />
                        <Check
                          label={T('Spelling is right', 'Spelling sahi hai')}
                          checked={!!e.checked}
                          onChange={v =>
                            ed(n, { emails: j.emails.map((y, z) => (z === x ? { ...y, checked: v.currentTarget.checked } : y)) })
                          }
                        />
                      </div>
                    </Group>
                  ))}
                </div>
                {!j.emails.length && !j.url && (
                  <p class="note">
                    {T(
                      'No email or link in it. After saving you can look for one on the company website.',
                      'Isme email ya link nahi hai. Save karke company ki website par dhoondh sakte ho.'
                    )}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div class="add">
            {PHONE && (
              <div class="first">
                <b>{T('Screenshot, photo or PDF of the job', 'Job ka screenshot, photo ya PDF')}</b>
                <div class="acts">
                  {photo}
                  <Btn
                    onClick={() =>
                      a.run(async () => {
                        const t = (await navigator.clipboard.readText().catch(() => '')).trim();
                        if (!t) return d.tell(T('Nothing is copied yet', 'Abhi kuch copy nahi kiya hua'));
                        if (/^https?:\/\/\S+$/.test(t)) {
                          setLink(t);
                          return void fromLink(t);
                        }
                        setText(t);
                        fromText(t, 'paste');
                      })
                    }
                  >
                    {T('Paste what I copied', 'Copy kiya hua paste karo')}
                  </Btn>
                </div>
                <p class="soft">
                  {phone.isIphone
                    ? T(
                        'Take a screenshot of the post or reel and choose it here.',
                        'Post ya reel ka screenshot lo aur yahan chuno.'
                      )
                    : T(
                        'Even quicker: in Instagram or WhatsApp press Share and choose Apply Saathi.',
                        'Aur jaldi: Instagram ya WhatsApp mein Share dabao aur Apply Saathi chuno.'
                      )}
                </p>
              </div>
            )}
            <Group label={T('Link of the job or the careers page', 'Job ya careers page ka link')}>
              <div class="inline">
                <input
                  type="url"
                  aria-label={T('Link of the job or the careers page', 'Job ya careers page ka link')}
                  value={link}
                  data-t="link"
                  placeholder="https://"
                  onInput={e => setLink(e.currentTarget.value)}
                  onKeyDown={e => e.key === 'Enter' && link && fromLink(link)}
                />
                <Btn kind="pri" disabled={!link} busy={a.busy} onClick={() => fromLink(link)}>
                  {T('Read it', 'Padho')}
                </Btn>
              </div>
            </Group>
            <Field
              label={T(
                'Or paste a post: LinkedIn, Naukri, WhatsApp, Instagram caption, newspaper',
                'Ya post paste karo: LinkedIn, Naukri, WhatsApp, Instagram caption, akhbaar'
              )}
              hint={
                !PHONE &&
                T(
                  'You can paste a screenshot here too (Ctrl+V). Windows: Win+Shift+S. Mac: Cmd+Shift+4. Chromebook: Ctrl+Shift+Show windows.',
                  'Screenshot bhi yahin paste hota hai (Ctrl+V). Windows: Win+Shift+S. Mac: Cmd+Shift+4. Chromebook: Ctrl+Shift+Show windows.'
                )
              }
            >
              <textarea rows={6} value={text} data-t="text" onInput={e => setText(e.currentTarget.value)} />
            </Field>
            <div class="acts">
              <Btn disabled={text.trim().length < 8} onClick={() => fromText(text, 'paste')}>
                {T('Use this text', 'Yeh text lo')}
              </Btn>
              {!PHONE && photo}
            </div>
          </div>
          <section>
            <h3>{T('Or look for jobs yourself', 'Ya khud jobs dekho')}</h3>
            <div class="grid">
              <Field label={T('Job', 'Job')}>
                <Text wait={150} value={role} onChange={setRole} />
              </Field>
              <Field label={T('City', 'Sheher')}>
                <Text wait={150} value={city} onChange={setCity} />
              </Field>
              <Field label={T('Country', 'Desh')}>
                <select value={land} onChange={e => setLand(e.currentTarget.value)}>
                  <option value="IN">India</option>
                  <option value="CA">Canada</option>
                </select>
              </Field>
            </div>
            {role && (
              <div class="chips">
                {searchLinks({ role, city, country: land }).map(([n, u]) => (
                  <a class="chip" key={n} href={u} target="_blank" rel="noreferrer">
                    {n}
                  </a>
                ))}
                {d.s.keys.adzunaId && d.s.keys.adzunaKey && (
                  <button
                    type="button"
                    class="chip on"
                    onClick={() =>
                      a.run(async () => {
                        const js = await adzuna(
                          { id: d.s.keys.adzunaId, key: d.s.keys.adzunaKey },
                          { what: role, where: city, country: land }
                        );
                        const r = await say('addJobs', { jobs: js });
                        d.tell(
                          T(
                            `${Array.isArray(r) ? r.length : 0} new from Adzuna`,
                            `Adzuna se ${Array.isArray(r) ? r.length : 0} nayi`
                          )
                        );
                        onClose();
                      })
                    }
                  >
                    Adzuna: {T('bring here', 'yahan lao')}
                  </button>
                )}
              </div>
            )}
            <p class="soft">
              {T(
                'These open in new tabs. Copy a good job\u2019s link or text back here.',
                'Yeh naye tab mein khulenge. Achhi job ka link ya text yahan le aao.'
              )}
            </p>
          </section>
        </>
      )}
      <Err e={a.err} />
      {a.err?.code === 'permission' && (
        <Btn kind="pri" onClick={askWeb}>
          {T('Allow websites', 'Websites allow karo')}
        </Btn>
      )}
      {msg?.t === 'closed' && <p class="note">{W.err({ code: 'closed', site: msg.site })}</p>}
      {msg?.t === 'weak' && (
        <p class="note">
          {T(
            'I could not see a post, email or link in this. Fill the boxes by hand.',
            'Isme post, email ya link nahi dikha. Khud bhar do.'
          )}
        </p>
      )}
      {msg?.t === 'byHand' && (
        <p class="note">
          {W.err('phoneSite')}{' '}
          {T(
            'Or write the post and company here and save: the link is kept.',
            'Ya post aur company yahan likh kar save karo: link saath rahega.'
          )}
        </p>
      )}
      {msg?.t === 'noJob' && (
        <p class="note">
          {T('That page is not a single job.', 'Yeh page kisi ek job ka nahi hai.')}
          {msg.p?.emails?.length > 0 && ` ${T('But it shows', 'Par isme yeh address hai:')} ${msg.p.emails[0].email}`}{' '}
          {T('Open one job on it and paste that link.', 'Us par ek job kholo aur uska link daalo.')}
        </p>
      )}
      {(msg?.t === 'board' || msg?.t === 'boardToo') && (
        <div class="note ok">
          <p>
            {msg.js
              ? T(
                  `${msg.company || msg.b.token} has ${msg.js.length} open jobs in India and Canada.`,
                  `${msg.company || msg.b.token} ki India aur Canada mein ${msg.js.length} jobs khuli hain.`
                )
              : T('This company lists its jobs openly.', 'Yeh company apni jobs khule mein dikhati hai.')}
          </p>
          <Btn
            kind="pri"
            onClick={async () => {
              await saveSettings(s =>
                s.watch.some(w => w.ats === msg.b.ats && w.token === msg.b.token)
                  ? s
                  : {
                      ...s,
                      watch: [
                        ...s.watch,
                        {
                          ats: msg.b.ats,
                          token: msg.b.token,
                          eu: msg.b.eu,
                          company: msg.company || found?.[0]?.company || '',
                          addedAt: new Date().toISOString()
                        }
                      ]
                    }
              );
              if (msg.js) await say('addJobs', { jobs: msg.js });
              d.tell(T('Added. The app looks there every day.', 'Jud gayi. App roz wahan dekhega.'));
              if (!found) onClose();
              setMsg(null);
            }}
          >
            {T('Look there every day', 'Ise roz dekho')}
          </Btn>
        </div>
      )}
    </Dialog>
  );
}
function Companies() {
  const d = useContext(Ctx),
    a = useAsync(),
    [u, setU] = useState(''),
    [starter, setStarter] = useState(null),
    [area, setArea] = useState(d.p.country === 'CA' ? 'CA' : 'IN'),
    [res, setRes] = useState({});
  useEffect(() => {
    fetch('starter.json')
      .then(r => r.json())
      .then(setStarter)
      .catch(() => setStarter({ employers: [] }));
  }, []);
  const has = b => d.s.watch.some(w => w.ats === b.ats && w.token === b.token);
  const addBoard = (b, company, site) =>
    saveSettings(s =>
      s.watch.some(w => w.ats === b.ats && w.token === b.token)
        ? s
        : {
            ...s,
            watch: [...s.watch, { ats: b.ats, token: b.token, eu: b.eu, company, site, addedAt: new Date().toISOString() }]
          }
    );
  const added = async b => {
    await say('addJobs', { jobs: b.jobs });
    d.tell(
      b.jobs.length || !b.total
        ? T(`Added, ${b.jobs.length} jobs in India and Canada`, `Jud gayi, India aur Canada ki ${b.jobs.length} jobs`)
        : T('Added. Right now all their jobs are in other countries.', 'Jud gayi. Abhi inki saari jobs doosre deshon mein hain.')
    );
  };
  const add = () =>
    a.run(async () => {
      const r = await jobFromLink(/^https?:/i.test(u) ? u : `https://${u}`);
      if (r.board) {
        const b = await boardAtHome(r.board);
        await addBoard(r.board, b.company);
        await added(b);
        setU('');
      } else {
        const s = await siteEmails(u);
        if (s.board) {
          const b = await boardAtHome(s.board);
          await addBoard(s.board, b.company, s.site);
          await added(b);
          setU('');
          return;
        }
        setRes({ site: s.site, emails: s.emails });
      }
    });
  const general = async (e, company, city, country, url, site) => {
    const r = await say('addJobs', {
      jobs: [
        dress({
          title: '',
          company,
          city,
          country,
          url: '',
          site,
          text: T('General application', 'General application'),
          emails: [{ email: e, fit: 100, kind: 'site', url, seenAt: new Date().toISOString() }],
          source: 'company',
          general: true,
          ext: `general-${company}`,
          board: 'general:x'
        })
      ]
    });
    const id = Array.isArray(r) && r[0];
    if (id) {
      await patch('jobs', id, { title: d.p.targetRoles[0] || d.p.headline || 'General application', general: true });
      go(`openings/job/${id}`);
    } else d.tell(T('You already have this one', 'Yeh pehle se hai'));
  };
  const list = (starter?.employers || []).filter(e => e.country === area);
  return (
    <>
      <header class="top">
        <h1>{T('Companies the app looks at every day', 'Companies jinhe app roz dekhta hai')}</h1>
        <div class="acts">
          <Btn onClick={() => go('openings')}>{T('Back to openings', 'Openings par wapas')}</Btn>
        </div>
      </header>
      <div class="inline box">
        <Field label={T('Careers page or website of a company or school', 'Company ya school ka careers page ya website')}>
          <input
            type="url"
            value={u}
            placeholder="https://company.com/careers"
            onInput={e => setU(e.currentTarget.value)}
            onKeyDown={e => e.key === 'Enter' && u && add()}
          />
        </Field>
        <Btn kind="pri" disabled={!u} busy={a.busy} onClick={() => (d.web ? add() : askWeb())}>
          {T('Add', 'Jodo')}
        </Btn>
      </div>
      <Err e={a.err} />
      {res.site && (
        <div class="note">
          {res.emails.length ? (
            <>
              <p>
                {T(
                  'They do not list jobs in a way the app can follow, but they publish this address:',
                  'Inki job list app roz nahi dekh sakta, par inhone yeh address diya hai:'
                )}
              </p>
              <ul>
                {res.emails.map(e => (
                  <li key={e.email}>
                    {e.email}{' '}
                    <a href={e.url} target="_blank" rel="noreferrer">
                      {T('see where', 'kahan likha hai')}
                    </a>{' '}
                    <Btn onClick={() => general(e.email, hostOf(res.site).split('.')[0], '', d.p.country, e.url, res.site)}>
                      {T('Send a general application', 'General application bhejo')}
                    </Btn>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>
              {T(
                'No open job list and no published address there. Check their careers page yourself now and then.',
                'Wahan khuli job list ya address nahi mila. Unka careers page kabhi-kabhi khud dekh lo.'
              )}
            </p>
          )}
        </div>
      )}
      {d.s.watch.length > 0 && (
        <section>
          <div class="row">
            <h2>{T('Your list', 'Aapki list')}</h2>
            <Btn
              busy={a.busy}
              onClick={() =>
                a.run(async () => {
                  const r = await lookNow();
                  d.tell(T(`${r.added || 0} new jobs`, `${r.added || 0} nayi jobs`));
                })
              }
            >
              {T('Look now', 'Abhi dekho')}
            </Btn>
          </div>
          {d.s.watch.map(w => (
            <div class="line" key={`${w.ats}:${w.token}`}>
              <div class="grow">
                <b>{w.company || w.token}</b>
                <span>
                  {ATS[w.ats]?.label}
                  {w.count != null ? `, ${T(`${w.count} jobs`, `${w.count} jobs`)}` : ''}
                  {w.lastAt ? `, ${since(w.lastAt)}` : ''}
                  {w.error ? `. ${W.err(w.error)}` : ''}
                </span>
              </div>
              <Btn
                kind="quiet"
                onClick={() =>
                  saveSettings(s => ({ ...s, watch: s.watch.filter(x => !(x.ats === w.ats && x.token === w.token)) }))
                }
              >
                {T('Remove', 'Hatao')}
              </Btn>
            </div>
          ))}
        </section>
      )}
      <section>
        <div class="row">
          <h2>{T('Ready list to start with', 'Shuru karne ke liye taiyaar list')}</h2>
          <div class="tabs">
            {[
              ['IN', 'India'],
              ['CA', 'Canada']
            ].map(([k, l]) => (
              <button key={k} type="button" aria-pressed={area === k} onClick={() => setArea(k)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        {starter?.checked && (
          <p class="soft">
            {T(
              `Addresses and job lists were read from each employer\u2019s own site on ${starter.checked}. They can change.`,
              `Address aur job list har employer ki apni site se ${starter.checked} ko dekhi gayi. Badal bhi sakti hai.`
            )}
          </p>
        )}
        {list.map(e => (
          <div class="line" key={e.name}>
            <div class="grow">
              <b>{e.name}</b>
              <span>
                {[e.kind, e.city].filter(Boolean).join(', ')}
                {e.email ? `. ${e.email}` : ''}{' '}
                {e.source && (
                  <a href={e.source} target="_blank" rel="noreferrer">
                    {T('see where', 'kahan likha hai')}
                  </a>
                )}
              </span>
            </div>
            {e.ats && (
              <Btn
                disabled={has(e)}
                onClick={() =>
                  a.run(async () => {
                    await addBoard(e, e.name, e.site);
                    await added(await boardAtHome(e, e.name));
                  })
                }
              >
                {has(e) ? T('In your list', 'List mein hai') : T('Look every day', 'Roz dekho')}
              </Btn>
            )}
            {e.email && (
              <Btn onClick={() => general(e.email, e.name, e.city, e.country, e.source, e.site)}>
                {T('Apply by email', 'Email se apply')}
              </Btn>
            )}
            {!e.ats && !e.email && (
              <a class="btn" href={e.site} target="_blank" rel="noreferrer">
                {T('Open', 'Kholo')}
              </a>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
