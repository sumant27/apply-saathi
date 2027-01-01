import { useContext, useEffect, useState } from 'preact/hooks';
import {
  Ctx,
  Btn,
  Field,
  Text,
  useAsync,
  Err,
  Dialog,
  Postmark,
  go,
  say,
  saveBlob,
  when,
  Empty,
  canShare,
  share
} from './bits.jsx';
import { T } from '../core/i18n.js';
import { PHONE } from '../core/where.js';
import { phone } from './phone.js';
import { W } from './words.js';
import { get, patch } from '../platform/db.js';
import { saveSettings } from '../platform/state.js';
import { approve, move, editLetter, letterAsWord, WORD } from '../platform/apply.js';
import { composeLink } from '../platform/google.js';
import { DEFAULT_PATTERN, patternText, makeLetter, letterText, SLOTS, factCheck } from '../core/tailor.js';
import { hash } from '../core/util.js';
import { slot, sentToday, HARD_DAILY_MAX } from '../core/rules.js';
import { closedSite } from '../core/ats.js';
import { AiHelp } from './aihelp.jsx';
// Sites that do not allow apps: the files go to Downloads and the person applies there
export async function openManual(a) {
  // On a phone the form helper has the files and the answers, so nothing is downloaded unasked
  for (const id of PHONE ? [] : a.files || []) {
    const f = await get('files', id);
    if (f && f.kind !== 'cvWord') saveBlob(f.blob, f.name);
  }
  await say('openForm', { app: a.id });
}
const order = { unknown: 0, action: 1, failed: 2, needOk: 3 };
export function Send() {
  const d = useContext(Ctx),
    sub = d.sub,
    r = d.s.rules;
  const need = d.apps
      .filter(a => order[a.state] != null)
      .sort((a, b) => order[a.state] - order[b.state] || (a.at < b.at ? 1 : -1)),
    mail = need.filter(a => a.route === 'email'),
    forms = need.filter(a => a.route !== 'email');
  const line = d.apps
      .filter(a => ['queued', 'sending'].includes(a.state))
      .sort((a, b) => (a.notBefore || 0) - (b.notBefore || 0)),
    openF = d.apps.filter(a => a.state === 'formOpen');
  const clear = mail.filter(a => a.state === 'needOk' && !a.stop?.length);
  const cur = d.apps.find(a => a.id === sub),
    help = PHONE && sub.startsWith('form/') && d.apps.find(a => a.id === sub.slice(5));
  const [read, setRead] = useState(false);
  const today = sentToday(d.apps, Date.now());
  if (sub === 'pattern') return <Pattern />;
  return (
    <>
      <header class="top">
        <h1>
          {mail.length || forms.length
            ? T('Ready to go out', 'Jaane ke liye taiyaar')
            : line.length
              ? T('On their way', 'Raste mein')
              : T('Nothing is waiting here', 'Yahan kuch baaki nahi')}
        </h1>
        <div class="acts">
          <span class="soft">
            {T(
              `${today} of ${Math.min(r.perDay, HARD_DAILY_MAX)} sent today`,
              `Aaj ${Math.min(r.perDay, HARD_DAILY_MAX)} mein se ${today} gaye`
            )}
          </span>
          <Btn onClick={() => go('send/pattern')}>
            {T('Letter pattern', 'Letter ka pattern')}
            {!d.letterOk && ' \u2022'}
          </Btn>
        </div>
      </header>
      {!d.letterOk && (
        <p class="note">
          {T('Your letter pattern needs one OK from you.', 'Letter ke pattern par aapki ek OK baaki hai.')}{' '}
          <button type="button" class="link" onClick={() => go('send/pattern')}>
            {T('Read it', 'Padho')}
          </button>
        </p>
      )}
      {line.length > 0 && (
        <section>
          <h2>
            {r.paused
              ? T('Stopped, waiting for you to start again', 'Ruka hua, aapke shuru karne ka wait')
              : T('In line', 'Line mein')}
          </h2>
          {line.map(a => (
            <Envelope key={a.id} a={a} onOpen={() => go(`send/${a.id}`)} />
          ))}
        </section>
      )}
      {mail.length > 0 && (
        <section>
          <div class="row">
            <h2>{T('Emails that need your OK', 'Emails jinhe aapki OK chahiye')}</h2>
            {clear.length > 1 && d.s.google.email && (
              <Btn kind="pri" onClick={() => setRead(true)}>
                {T(`Read and send all ${clear.length}`, `Saare ${clear.length} padh kar bhejo`)}
              </Btn>
            )}
          </div>
          {mail.map(a => (
            <Envelope key={a.id} a={a} onOpen={() => go(`send/${a.id}`)} />
          ))}
        </section>
      )}
      {(forms.length > 0 || openF.length > 0) && (
        <section>
          <div class="row">
            <h2>{T('Forms', 'Forms')}</h2>
            {forms.filter(a => a.route === 'form').length > 1 && (
              <Btn kind="pri" onClick={() => say('startForms', { ids: forms.filter(a => a.route === 'form').map(a => a.id) })}>
                {T('Open one after another', 'Ek ke baad ek kholo')}
              </Btn>
            )}
          </div>
          {[...openF, ...forms].map(a => (
            <Envelope key={a.id} a={a} onOpen={() => go(`send/${a.id}`)} />
          ))}
        </section>
      )}
      {!need.length && !line.length && !openF.length && (
        <Empty title={T('Choose openings and press Apply', 'Openings chuno aur Apply dabao')}>
          <Btn kind="pri" onClick={() => go('openings')}>
            {T('Go to openings', 'Openings dekho')}
          </Btn>
        </Empty>
      )}
      {cur && <Letter key={cur.id} a={cur} onClose={() => go('send')} />}
      {help && <phone.FormHelp key={help.id} a={help} />}
      {read && <ReadAll list={clear} onClose={() => setRead(false)} />}
    </>
  );
}
// One application, drawn as an addressed envelope. The airmail edge means it is on its way.
export function Envelope({ a, brief, onOpen }) {
  const d = useContext(Ctx),
    go2 = ['queued', 'sending'].includes(a.state);
  const why = [...(a.stop || []), ...(['needOk', 'action'].includes(a.state) ? a.ask || [] : [])];
  const est =
    go2 &&
    slot(
      { ...a, practice: d.s.rules.practice },
      { rules: a.rush ? { ...d.s.rules, hours: false } : d.s.rules, apps: d.apps, now: Date.now() }
    );
  const url = a.job.applyUrl || a.job.url;
  const undo = () =>
    move(a.id, 'needOk', { auto: false, by: 'you' }).then(() =>
      d.tell(T('Taken back. It will not go.', 'Wapas le liya. Ab nahi jayega.'))
    );
  return (
    <article class={`env ${go2 ? 'air' : ''} ${a.state}`}>
      <div class="to">
        <b>{a.job.company || T('Employer', 'Company')}</b>
        {a.route === 'email' ? (
          <span>{a.to || T('no address', 'address nahi')}</span>
        ) : (
          <span>
            {a.route === 'form' ? T('Online form', 'Online form') : closedSite(url) || T('On their site', 'Unki site par')}
          </span>
        )}
        {a.toFrom && (
          <small>
            {W.kind(a.toFrom.kind)}
            {a.toFrom.url && (
              <>
                {' '}
                <a href={a.toFrom.url} target="_blank" rel="noreferrer">
                  {T('see where', 'kahan likha hai')}
                </a>
              </>
            )}
          </small>
        )}
      </div>
      <div class="what">
        <button type="button" class="link big" onClick={onOpen}>
          {a.kind === 'follow' ? T(`Follow-up: ${a.job.title}`, `Yaad dilana: ${a.job.title}`) : a.job.title || a.subject}
        </button>
        {why.length > 0 && (
          <ul>
            {why.slice(0, brief ? 1 : 4).map(k => (
              <li key={k} class={a.stop?.includes(k) ? 'bad' : ''}>
                {W.hold(k)}
              </li>
            ))}
          </ul>
        )}
        {a.state === 'unknown' && (
          <p>
            {a.route === 'email'
              ? T('Look in Gmail > Sent. Did it go?', 'Gmail ke Sent mein dekho. Kya gaya tha?')
              : T('Did you submit that form?', 'Kya aapne woh form submit kiya tha?')}
          </p>
        )}
        {a.state === 'failed' && (
          <p class="bad">
            {a.why === 'refused'
              ? T(`Gmail refused it: ${a.detail || ''}`, `Gmail ne mana kiya: ${a.detail || ''}`)
              : W.err(a.why)}
          </p>
        )}
        {go2 && (
          <p>
            {a.state === 'sending'
              ? T('Going now', 'Abhi ja raha hai')
              : a.waiting === 'signin' && !d.s.google.email
                ? T('Waits until Gmail is connected', 'Gmail judne ka wait')
                : est.wait === 'paused'
                  ? T('Stopped', 'Ruka hua')
                  : est.wait === 'dayFull'
                    ? T('Today\u2019s limit is full, goes tomorrow', 'Aaj ki limit poori, kal jayega')
                    : PHONE
                      ? T('Goes in a moment, while this page is open', 'Abhi jayega, jab tak yeh page khula hai')
                      : T(`Goes ${when(est.at)}, when Chrome is open`, `${when(est.at)} jayega, jab Chrome khula ho`)}
          </p>
        )}
        {!brief && (
          <div class="acts">
            {a.state === 'needOk' && a.route === 'email' && (
              <Btn kind="pri" onClick={onOpen}>
                {T('Read and send', 'Padh kar bhejo')}
              </Btn>
            )}
            {a.state === 'queued' && (
              <>
                <Btn onClick={undo}>{T('Take back', 'Wapas lo')}</Btn>
                <Btn
                  kind="quiet"
                  onClick={() =>
                    patch('apps', a.id, x => (x.state === 'queued' ? { ...x, notBefore: Date.now(), rush: true } : x)).then(() =>
                      say('tick')
                    )
                  }
                >
                  {T('Send now', 'Abhi bhejo')}
                </Btn>
              </>
            )}
            {a.state === 'unknown' && a.route === 'email' && (
              <>
                <a
                  class="btn"
                  href={`https://mail.google.com/mail/u/?authuser=${encodeURIComponent(d.s.google.email)}#search/${encodeURIComponent(`in:sent to:${a.to}`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {T('Open Gmail Sent', 'Gmail Sent kholo')}
                </a>
                <Btn onClick={() => move(a.id, 'sent', { sentAt: a.tryAt || new Date().toISOString(), by: 'you' })}>
                  {T('It went', 'Gaya tha')}
                </Btn>
                <Btn onClick={() => move(a.id, 'needOk', { by: 'you' })}>{T('It did not', 'Nahi gaya')}</Btn>
              </>
            )}
            {(a.state === 'formOpen' || (a.state === 'unknown' && a.route !== 'email')) && (
              <Btn onClick={() => move(a.id, 'submitted', { submittedAt: new Date().toISOString(), by: 'you' })}>
                {a.route === 'email' ? T('I sent it', 'Maine bhej diya') : T('I submitted it', 'Maine submit kiya')}
              </Btn>
            )}
            {a.route !== 'email' && url && !['submitted', 'confirmed', 'sent'].includes(a.state) && (
              <Btn
                kind={a.state === 'needOk' ? 'pri' : ''}
                onClick={() => (a.route === 'manual' ? openManual(a) : say('openForm', { app: a.id }))}
              >
                {PHONE
                  ? T('Open form and answers', 'Form aur jawab kholo')
                  : a.route === 'form'
                    ? T('Open filled form', 'Bhara hua form kholo')
                    : T('Open the site, files download', 'Site kholo, files download hongi')}
              </Btn>
            )}
            {['needOk', 'action', 'failed', 'formOpen', 'unknown'].includes(a.state) && (
              <Btn
                kind="quiet"
                onClick={() =>
                  move(a.id, 'cancelled', { by: 'you' }).then(() => d.tell(T('Removed', 'Hata diya'), () => move(a.id, 'needOk')))
                }
              >
                {T('Do not apply', 'Apply nahi karna')}
              </Btn>
            )}
          </div>
        )}
      </div>
      <Postmark a={a} />
    </article>
  );
}
function Files({ a }) {
  const d = useContext(Ctx),
    w = useAsync(),
    [f, set] = useState([]);
  useEffect(() => {
    Promise.all((a.files || []).map(i => get('files', i))).then(x => set(x.filter(Boolean)));
  }, [a.files?.join()]);
  const open = x => window.open(URL.createObjectURL(x.blob), '_blank');
  return (
    <ul class="files">
      {f.map(x => (
        <li key={x.id}>
          <span class="grow">
            {x.name}{' '}
            <small>
              {Math.round(x.size / 1024)} KB{x.kind === 'cvWord' && !d.s.word ? T(', not attached', ', saath nahi jaati') : ''}
            </small>
          </span>
          {x.type === 'application/pdf' && (
            <Btn kind="quiet" onClick={() => open(x)}>
              {T('See', 'Dekho')}
            </Btn>
          )}
          <Btn kind="quiet" onClick={() => saveBlob(x.blob, x.name)}>
            {T('Download', 'Download')}
          </Btn>
          {canShare && x.type === 'application/pdf' && (
            <Btn kind="quiet" onClick={() => w.run(() => share([x]))}>
              {T('Share', 'Share karo')}
            </Btn>
          )}
          {x.kind === 'letter' && (
            <Btn
              kind="quiet"
              busy={w.busy}
              onClick={() =>
                w.run(async () => saveBlob(new Blob([await letterAsWord(a)], { type: WORD }), x.name.replace(/\.pdf$/i, '.docx')))
              }
            >
              {T('In Word', 'Word mein')}
            </Btn>
          )}
        </li>
      ))}
    </ul>
  );
}
function Letter({ a, onClose }) {
  const d = useContext(Ctx),
    w = useAsync(),
    [body, setBody] = useState(a.body || ''),
    [subject, setSubject] = useState(a.subject),
    [to, setTo] = useState(a.to),
    [ai, setAi] = useState(false);
  const edit = ['needOk', 'action', 'failed'].includes(a.state),
    mail = a.route === 'email',
    dirty = body !== a.body || subject !== a.subject || to !== a.to;
  const bad = a.kind === 'follow' ? [] : factCheck(d.p, body, { ...a.job, text: '' });
  const save = () =>
    a.kind === 'follow'
      ? patch('apps', a.id, { body, subject })
      : editLetter(a, body, { subject, ...(to !== a.to ? { to } : {}) });
  const send = now =>
    w.run(async () => {
      if (dirty) await save();
      const r = await approve([a.id], { now });
      if (r.queued.length) {
        d.tell(
          PHONE
            ? T('Goes in 10 seconds. Keep this page open.', '10 second mein jayega. Yeh page khula rakho.')
            : now
              ? T('Going now', 'Abhi ja raha hai')
              : T('In line. You have 15 minutes to take it back.', 'Line mein. Wapas lene ke liye 15 minute hain.'),
          now && !PHONE ? undefined : () => move(a.id, 'needOk')
        );
        onClose();
      }
    });
  const job = d.jobs.find(j => j.id === a.jobId);
  return (
    <Dialog
      wide
      title={[a.job.title, a.job.company].filter(Boolean).join(', ')}
      onClose={onClose}
      actions={
        edit && (
          <>
            {dirty && (
              <Btn busy={w.busy} onClick={() => w.run(save)}>
                {T('Save changes', 'Badlav save karo')}
              </Btn>
            )}
            {mail &&
              (d.s.google.email ? (
                <>
                  {!PHONE && (
                    <Btn
                      busy={w.busy}
                      disabled={bad.length > 0 || a.stop?.some(s => s !== 'facts' && s !== 'noAddress')}
                      onClick={() => send(true)}
                    >
                      {T('Send now', 'Abhi bhejo')}
                    </Btn>
                  )}
                  <Btn
                    kind="pri"
                    busy={w.busy}
                    disabled={bad.length > 0 || a.stop?.some(s => s !== 'facts' && s !== 'noAddress')}
                    onClick={() => send(false)}
                  >
                    {d.s.rules.practice ? T('OK, send practice', 'OK, practice bhejo') : T('OK, send', 'OK, bhejo')}
                  </Btn>
                </>
              ) : (
                <Btn
                  kind="pri"
                  disabled={bad.length > 0}
                  onClick={() =>
                    w.run(async () => {
                      if (dirty) await save();
                      const fs = (await Promise.all(a.files.map(f => get('files', f)))).filter(x => x && x.kind !== 'cvWord');
                      if (canShare) {
                        // The phone's own share sheet carries the files and the text into Gmail; only the address is left
                        await navigator.clipboard.writeText(to).catch(() => {});
                        if (!(await share(fs, { title: subject, text: body }))) return;
                      } else {
                        fs.forEach(x => saveBlob(x.blob, x.name));
                        window.open(composeLink({ to, subject, body }), '_blank');
                      }
                      await move(a.id, 'formOpen');
                    })
                  }
                >
                  {T('Open in Gmail with files', 'Gmail mein files ke saath kholo')}
                </Btn>
              ))}
          </>
        )
      }
    >
      {(a.stop?.length > 0 || a.ask?.length > 0) && edit && (
        <ul class="note">
          {[...(a.stop || []), ...(a.ask || [])].map(k => (
            <li key={k} class={a.stop?.includes(k) ? 'bad' : ''}>
              {W.hold(k)}
            </li>
          ))}
        </ul>
      )}
      {a.job.signs?.length > 0 && (
        <div class="note bad">
          <ul>
            {a.job.signs.map(s => (
              <li key={s}>{W.sign(s)}</li>
            ))}
          </ul>
        </div>
      )}
      {mail && (
        <div class="grid">
          <Field
            label={T('To', 'Kisko')}
            hint={a.toFrom ? `${W.kind(a.toFrom.kind)}${a.toFrom.seenAt ? `, ${String(a.toFrom.seenAt).slice(0, 10)}` : ''}` : ''}
          >
            <input type="email" value={to} disabled={!edit} onInput={e => setTo(e.currentTarget.value.trim())} />
          </Field>
          <Field label={T('Subject', 'Subject')}>
            <input type="text" value={subject} disabled={!edit} onInput={e => setSubject(e.currentTarget.value)} />
          </Field>
        </div>
      )}
      <Field
        label={
          mail
            ? T('Email text. The same letter also goes as a PDF.', 'Email ka text. Yahi letter PDF mein bhi jaata hai.')
            : T('Cover letter', 'Cover letter')
        }
      >
        <textarea class="letter" rows={16} value={body} disabled={!edit} onInput={e => setBody(e.currentTarget.value)} />
      </Field>
      {canShare && edit && mail && !d.s.google.email && (
        <p class="note">
          {T(
            'Choose Gmail in the list that opens. The address is copied: paste it in "To" and press send.',
            'Jo list khule usme Gmail chuno. Address copy ho chuka hoga: "To" mein paste karo aur send dabao.'
          )}
        </p>
      )}
      {bad.length > 0 && (
        <div class="note bad">
          <b>{T('Not in your profile:', 'Aapke profile mein nahi hai:')}</b>{' '}
          {bad.map(b => `${b.what} (${W.fact(b.kind)})`).join(', ')}.{' '}
          {T('Remove it, or add it in My CV if it is true.', 'Hatao, ya sach ho to Mera CV mein jodo.')}
        </div>
      )}
      {edit && a.kind !== 'follow' && <Btn onClick={() => setAi(true)}>{T('Help me write this', 'Likhne mein madad karo')}</Btn>}
      <Files a={a} />
      <Err e={w.err} />
      {a.proof && (
        <p class="note ok">
          {T('The site said:', 'Site ne kaha:')} {a.proof.text}
        </p>
      )}
      <ol class="hist">
        {(a.hist || []).map((h, n) => (
          <li key={n}>
            {new Date(h.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}:{' '}
            {h.s === 'ready'
              ? T('Prepared', 'Taiyaar hua')
              : h.s === 'practice'
                ? T('Practice email sent to you', 'Practice email aapko bheja')
                : W.state(h.s)}
            {h.by === 'you' ? T(' (you)', ' (aapne)') : h.by === 'auto' ? T(' (autopilot)', ' (autopilot)') : ''}
          </li>
        ))}
      </ol>
      {ai && (
        <AiHelp
          kind="letter"
          job={job || { ...a.job, text: '' }}
          label={T('Letter for this job', 'Is job ka letter')}
          onUse={t => setBody(t)}
          onClose={() => setAi(false)}
        />
      )}
    </Dialog>
  );
}
// Read the waiting emails one after another, then one button sends them all
function ReadAll({ list, onClose }) {
  const d = useContext(Ctx),
    [n, setN] = useState(0),
    [skip, setSkip] = useState(new Set()),
    w = useAsync();
  const [fix] = useState(list),
    a = fix[n],
    end = n >= fix.length;
  const ok = fix.filter(x => !skip.has(x.id));
  return (
    <Dialog
      wide
      title={end ? T('All read', 'Sab padh liye') : `${n + 1} / ${fix.length}: ${a.job.title}, ${a.job.company}`}
      onClose={onClose}
      actions={
        end ? (
          <Btn
            kind="pri"
            busy={w.busy}
            disabled={!ok.length}
            onClick={() =>
              w.run(async () => {
                const r = await approve(ok.map(x => x.id));
                d.tell(T(`${r.queued.length} in line`, `${r.queued.length} line mein`));
                onClose();
              })
            }
          >
            {T(`Send these ${ok.length}`, `Yeh ${ok.length} bhejo`)}
          </Btn>
        ) : (
          <>
            <Btn
              onClick={() => {
                setSkip(s => new Set([...s, a.id]));
                setN(n + 1);
              }}
            >
              {T('Not this one', 'Yeh nahi')}
            </Btn>
            <Btn kind="pri" onClick={() => setN(n + 1)}>
              {T('This is fine', 'Yeh theek hai')}
            </Btn>
          </>
        )
      }
    >
      {end ? (
        <p>
          {PHONE
            ? T(
                'They go one by one, a minute apart. Keep this page open until they are done.',
                'Yeh ek-ek karke jayenge, beech mein ek minute. Tab tak yeh page khula rakho.'
              )
            : T(
                'They go one by one during office hours. You can take any of them back for 15 minutes.',
                'Yeh office time mein ek-ek karke jayenge. 15 minute tak kisi ko bhi wapas le sakte ho.'
              )}
        </p>
      ) : (
        <>
          <p>
            <b>{a.to}</b> <span class="soft">{W.kind(a.toFrom?.kind)}</span>
          </p>
          {a.ask?.length > 0 && (
            <ul class="note">
              {a.ask.map(k => (
                <li key={k}>{W.hold(k)}</li>
              ))}
            </ul>
          )}
          <pre class="letter">{a.body}</pre>
        </>
      )}
    </Dialog>
  );
}
const PART = [
  ['greeting', ['Greeting', 'Shuruaat']],
  ['opening', ['First lines', 'Pehli line']],
  ['pointsLead', ['Line before your points', 'Points se pehle ki line']],
  ['fit', ['Line about matching skills', 'Skills wali line']],
  ['closing', ['Closing', 'Aakhri line']],
  ['signoff', ['Sign-off', 'Ant']]
];
const SLOT = {
  hiring_team: ['Hiring Team', 'Hiring Team'],
  role: ['the post', 'post ka naam'],
  company: ['the company', 'company ka naam'],
  seen_in: ['where you saw it', 'kahan dekha'],
  intro: ['your present job or degree', 'aapki abhi ki job ya degree'],
  matching_skills: ['skills you and the advert share', 'jo skills aap mein aur ad mein hain'],
  notice: ['your notice period', 'aapka notice period'],
  city: ['your city', 'aapka sheher']
};
function Pattern() {
  const d = useContext(Ctx),
    [pt, setPt] = useState({ ...DEFAULT_PATTERN, ...d.s.pattern });
  const j = d.jobs.find(x => !x.hidden && x.title && x.company && (x.text || '').length > 100) || {
    title: d.p.targetRoles[0] || d.p.headline || 'Teacher',
    company: 'Example Company',
    city: '',
    text: d.p.skills.slice(0, 4).join(', '),
    country: d.p.country
  };
  const l = letterText(makeLetter(d.p, j, pt)),
    bad = factCheck(d.p, l, j);
  const badSlot = [...patternText(pt).matchAll(/\[(\w+)\]/g)].map(m => m[1]).filter(s => !SLOTS.includes(s));
  const ok = async () => {
    const h = await hash(patternText(pt));
    await saveSettings(s => ({ ...s, pattern: { ...pt, approvedAt: new Date().toISOString(), approvedHash: h } }));
    d.tell(T('Approved. Only the parts in brackets change from now on.', 'OK ho gaya. Ab sirf bracket wale hisse badlenge.'));
    go('send');
  };
  return (
    <>
      <header class="top">
        <h1>{T('Your letter pattern', 'Aapke letter ka pattern')}</h1>
        <div class="acts">
          <Btn onClick={() => go('send')}>{T('Back', 'Peeche')}</Btn>
        </div>
      </header>
      <p>
        {T(
          'Read it once and approve. In every letter only the parts in brackets change, plus two or three points taken word for word from your CV.',
          'Ek baar padho aur OK karo. Har letter mein sirf bracket wale hisse badlenge, aur aapke CV se do-teen points jaise ke taise aayenge.'
        )}
      </p>
      <div class="two">
        <div>
          {PART.map(([k, n]) => (
            <Field key={k} label={T(...n)}>
              <Text
                area
                rows={k === 'opening' ? 3 : k === 'closing' ? 2 : 1}
                wait={120}
                value={pt[k]}
                onChange={v => setPt(p => ({ ...p, [k]: v }))}
              />
            </Field>
          ))}
          <details>
            <summary>{T('What the brackets mean', 'Bracket ka matlab')}</summary>
            <ul>
              {SLOTS.map(s => (
                <li key={s}>
                  <code>[{s}]</code> {T(...SLOT[s])}
                </li>
              ))}
            </ul>
          </details>
          <Btn kind="quiet" onClick={() => setPt({ ...DEFAULT_PATTERN })}>
            {T('Back to the original wording', 'Pehle wala text wapas')}
          </Btn>
        </div>
        <div>
          <h2>{T('How it looks', 'Aisa dikhega')}</h2>
          <pre class="letter">{l}</pre>
          {badSlot.length > 0 && (
            <p class="note bad">
              {T('Unknown brackets:', 'Yeh bracket pata nahi:')} {badSlot.map(s => `[${s}]`).join(', ')}
            </p>
          )}
          {bad.length > 0 && (
            <p class="note bad">
              {T('Not in your profile:', 'Aapke profile mein nahi:')} {bad.map(b => b.what).join(', ')}
            </p>
          )}
          <Btn kind="pri" disabled={badSlot.length > 0 || bad.length > 0 || !d.p.name} onClick={ok}>
            {T('I approve this pattern', 'Yeh pattern OK hai')}
          </Btn>
        </div>
      </div>
    </>
  );
}
