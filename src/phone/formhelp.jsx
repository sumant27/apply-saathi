import { useContext, useEffect, useState } from 'preact/hooks';
import { Ctx, Btn, Dialog, go, saveBlob, canShare, share } from '../ui/bits.jsx';
import { T } from '../core/i18n.js';
import { get, kv, setKv } from '../platform/db.js';
import { move } from '../platform/apply.js';
import { formFacts } from '../core/form.js';
import { closedSite } from '../core/ats.js';
// Forms are in English, so the names of the boxes are too
const ROWS = [
  ['fullName', 'Full name'],
  ['firstName', 'First name'],
  ['lastName', 'Last name'],
  ['email', 'Email'],
  ['phone', 'Phone'],
  ['phoneLocal', 'Phone without code'],
  ['city', 'City'],
  ['region', 'State or province'],
  ['country', 'Country'],
  ['company', 'Present company'],
  ['title', 'Present job title'],
  ['years', 'Years of experience'],
  ['notice', 'Notice period'],
  ['degree', 'Degree'],
  ['school', 'College'],
  ['gradYear', 'Year of passing'],
  ['linkedin', 'LinkedIn'],
  ['github', 'GitHub'],
  ['website', 'Website']
];
function Row({ name, value }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setOk(true);
      setTimeout(() => setOk(false), 1600);
    } catch {
      setOk(null);
    }
  };
  return (
    <li>
      <button type="button" class="copy" onClick={copy}>
        <span class="grow">
          <small>{name}</small>
          <b>{value}</b>
        </span>
        <i role="status">
          {ok ? T('Copied', 'Copy ho gaya') : ok === null ? T('Press and hold', 'Dabakar copy karo') : T('Copy', 'Copy')}
        </i>
      </button>
    </li>
  );
}
// A phone browser does not let one page fill another, so the answers are kept one tap away
export function FormHelp({ a }) {
  const d = useContext(Ctx),
    [files, setFiles] = useState([]),
    [left, setLeft] = useState([]);
  useEffect(() => {
    Promise.all((a.files || []).map(f => get('files', f))).then(x => setFiles(x.filter(f => f && f.kind !== 'cvWord')));
    kv('formQueue', []).then(q => setLeft(q.filter(x => x !== a.id)));
  }, [a.id]);
  const f = formFacts(d.p, a),
    url = a.job.applyUrl || a.job.url,
    site = closedSite(url);
  const rows = ROWS.filter(
    ([k]) => f[k] && !(k === 'firstName' && !f.lastName) && !(k === 'phoneLocal' && f.phoneLocal === f.phone)
  );
  const own = Object.values(d.answers).filter(x => x.a);
  const next = async () => {
    await setKv('formQueue', left);
    const id = left.find(x => d.apps.some(y => y.id === x));
    go(id ? `send/form/${id}` : 'send');
  };
  const opened = () => move(a.id, 'formOpen');
  return (
    <Dialog
      wide
      title={[a.job.title, a.job.company].filter(Boolean).join(', ')}
      onClose={next}
      actions={
        <>
          <Btn onClick={next}>{left.length ? T('Next one', 'Agla form') : T('Later', 'Baad mein')}</Btn>
          <Btn
            kind="pri"
            onClick={async () => {
              await move(a.id, 'submitted', { submittedAt: new Date().toISOString(), by: 'you' });
              d.tell(T('Saved in your tracker', 'Tracker mein likh diya'));
              next();
            }}
          >
            {T('I submitted it', 'Maine submit kiya')}
          </Btn>
        </>
      }
    >
      <p>
        {site
          ? T(
              `Open ${site}, sign in there yourself and apply. Your answers are here to copy.`,
              `${site} kholo, wahan khud login karke apply karo. Jawab yahan se copy karo.`
            )
          : T(
              'Open the form, then come back here and tap an answer to copy it. On a laptop the app fills this form by itself.',
              'Form kholo, phir yahan aakar jawab par tap karo, copy ho jayega. Laptop par yahi form app khud bhar deta hai.'
            )}
      </p>
      <div class="acts">
        <a class="btn pri" href={url} target="_blank" rel="noreferrer" onClick={opened}>
          {site ? T('Open the site', 'Site kholo') : T('Open the form', 'Form kholo')}
        </a>
        {files.map(x => (
          <Btn key={x.id} onClick={() => saveBlob(x.blob, x.name)}>
            {x.kind === 'letter' ? T('Download letter', 'Letter download') : T('Download CV', 'CV download')}
          </Btn>
        ))}
        {canShare && files.length > 0 && (
          <Btn kind="quiet" onClick={() => share(files).catch(() => {})}>
            {T('Share files', 'Files share karo')}
          </Btn>
        )}
      </div>
      <ul class="copies">
        {rows.map(([k, n]) => (
          <Row key={k} name={n} value={f[k]} />
        ))}
        {own.map(x => (
          <Row key={x.q} name={x.q} value={x.a} />
        ))}
        {f.letter && <Row name="Cover letter" value={f.letter} />}
      </ul>
    </Dialog>
  );
}
