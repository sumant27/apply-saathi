import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { Ctx, Btn, Field, Text, useAsync, Err, Dialog, Tag, Check, Sorter, saveBlob, canShare, share } from './bits.jsx';
import { T } from '../core/i18n.js';
import { W, DEV } from './words.js';
import { put, all, del } from '../platform/db.js';
import { setKv } from '../platform/state.js';
import { makeCv, docs, PDF, WORD } from '../platform/apply.js';
import { TEMPLATES, FONTS, ACCENTS } from '../docs/styles.js';
import { reviewProfile, defaultOrder, SECTION_TITLE, SECTIONS, profileFamily, emptyProfile } from '../core/profile.js';
import { FAMILIES, QUESTIONS, SKILLS } from '../core/skills.js';
import { uid, clean, uniq, norm } from '../core/util.js';
import { AiHelp } from './aihelp.jsx';
const fileBase = p => (clean(p.name).replace(/[^\w ]/g, '') || 'My').replace(/ /g, '_');
const SEC = {
  contact: ['Name and contact', 'Naam aur contact'],
  summary: ['About you', 'Aapke baare mein'],
  experience: ['Work', 'Kaam'],
  education: ['Education', 'Padhai'],
  skills: ['Skills', 'Skills'],
  extra: ['Questions for your job', 'Aapke kaam ke sawaal'],
  projects: ['Projects', 'Projects'],
  certs: ['Certificates', 'Certificates'],
  languages: ['Languages', 'Bhashaayein'],
  awards: ['Achievements', 'Achievements']
};
export function MyCv() {
  const d = useContext(Ctx),
    [st, setSt] = useState(() => ({ p: d.p, cvs: d.cvs, i: 0 })),
    [tab, setTab] = useState('facts'),
    past = useRef([]),
    next = useRef([]),
    timer = useRef(0),
    cur = useRef(st);
  cur.current = st;
  const [, tick] = useState(0);
  const write = s => {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      await setKv('profile', s.p);
      await setKv('cvs', s.cvs);
    }, 300);
  };
  const apply = s => {
    cur.current = s;
    setSt(s);
    write(s);
    tick(n => n + 1);
  };
  const change = f => {
    const o = cur.current,
      n = f(o);
    if (JSON.stringify([o.p, o.cvs]) === JSON.stringify([n.p, n.cvs])) return setSt(n);
    past.current = [...past.current.slice(-79), o];
    next.current = [];
    apply(n);
  };
  const undo = () => {
      const o = past.current.pop();
      if (o) {
        next.current.push(cur.current);
        apply({ ...o, i: Math.min(o.i, o.cvs.length - 1) });
      }
    },
    redo = () => {
      const o = next.current.pop();
      if (o) {
        past.current.push(cur.current);
        apply(o);
      }
    };
  useEffect(() => {
    const k = e => {
      if (!(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
      const z = e.key.toLowerCase();
      if (z === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (z === 'y' || (z === 'z' && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      setKv('profile', cur.current.p);
      setKv('cvs', cur.current.cvs);
    },
    []
  );
  const { p, cvs, i } = st,
    cv = cvs[i];
  const setP = f => change(s => ({ ...s, p: typeof f === 'function' ? f(s.p) : { ...s.p, ...f } })),
    setCv = f => change(s => ({ ...s, cvs: s.cvs.map((c, n) => (n === s.i ? { ...c, ...f } : c)) }));
  const issues = reviewProfile(p, { country: cv.paper === 'LETTER' ? 'CA' : p.country });
  return (
    <div class={`cvpage ${tab === 'see' ? 'see' : ''}`}>
      <div class="edit">
        <header class="top">
          <h1>{T('My CV', 'Mera CV')}</h1>
          <div class="acts">
            <Btn disabled={!past.current.length} onClick={undo} title="Ctrl+Z">
              {T('Undo', 'Wapas lo')}
            </Btn>
            <Btn disabled={!next.current.length} onClick={redo} title="Ctrl+Y">
              {T('Redo', 'Aage')}
            </Btn>
          </div>
        </header>
        <div class="tabs" role="tablist">
          {[
            ['facts', T('Details', 'Details')],
            ['style', T('Look', 'Look')],
            ['docs', T('Documents', 'Documents')],
            ['old', T('Old versions', 'Purane versions')],
            ['see', T('See the CV', 'CV dekho')]
          ].map(([k, l]) => (
            <button
              key={k}
              role="tab"
              type="button"
              class={k === 'see' ? 'narrow' : ''}
              aria-selected={tab === k}
              onClick={() => setTab(k)}
            >
              {l}
            </button>
          ))}
        </div>
        {['facts', 'see'].includes(tab) && (
          <Facts p={p} setP={setP} issues={issues} replace={n => change(s => ({ ...s, p: n }))} />
        )}
        {tab === 'style' && (
          <Look p={p} cv={cv} setCv={setCv} cvs={cvs} i={i} pick={n => setSt(s => ({ ...s, i: n }))} change={change} />
        )}
        {tab === 'docs' && <Docs />}
        {tab === 'old' && (
          <Old
            onUse={v => {
              change(s => ({
                ...s,
                p: v.profile,
                cvs: s.cvs.map((c, n) => (n === s.i ? { ...v.cv, id: c.id, name: c.name } : c))
              }));
              d.tell(T('Old version is back. Undo works too.', 'Purana version wapas aa gaya. "Wapas lo" bhi chalega.'));
            }}
          />
        )}
      </div>
      <Preview p={p} cv={cv} issues={issues} main={i === 0} />
    </div>
  );
}
function Importer({ p, replace, big }) {
  const d = useContext(Ctx),
    a = useAsync(),
    [res, setRes] = useState(null),
    inp = useRef(),
    [over, setOver] = useState(false);
  const take = f =>
    f &&
    a.run(async () => {
      const [{ readImage }, { importCv }] = await Promise.all([import('./ocr.js'), docs()]);
      const r = await importCv(f, readImage);
      await put('files', {
        id: uid('o'),
        name: f.name,
        type: f.type || 'application/octet-stream',
        blob: f,
        size: f.size,
        at: new Date().toISOString(),
        kind: 'original'
      });
      const q = r.profile;
      if (!p.name && !p.experience.length) {
        use(q);
      } else setRes(q);
    });
  const use = async q => {
    if (p.name || p.experience.length)
      await put('versions', { id: uid('v'), at: new Date().toISOString(), why: 'import', profile: p, cv: d.cvs[0] });
    replace({
      ...emptyProfile(),
      ...q,
      photo: p.photo,
      targetRoles: p.targetRoles,
      notice: p.notice,
      country: q.country || p.country
    });
    setRes(null);
    d.tell(T('CV read. Now check each part once.', 'CV padh liya. Ab har hissa ek baar check karo.'));
  };
  const fill = q => {
    const o = { ...p };
    for (const k of ['name', 'headline', 'email', 'phone', 'city', 'summary']) o[k] ||= q[k];
    for (const k of ['experience', 'education', 'projects', 'certs', 'languages', 'awards', 'links'])
      if (!o[k].length) o[k] = q[k];
    o.skills = uniq([...p.skills, ...q.skills], norm);
    o.unchecked = uniq([
      ...p.unchecked,
      ...q.unchecked.filter(k => k === 'skills' || !(k === 'contact' ? p.name : k === 'summary' ? p.summary : p[k]?.length))
    ]);
    o.leftover = q.leftover;
    replace(o);
    setRes(null);
  };
  return (
    <div
      class={`drop ${big ? 'big' : ''} ${over ? 'over' : ''}`}
      onDragOver={e => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={e => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files[0]);
      }}
    >
      <div class="grow">
        <b>{T('Bring your old CV', 'Apna purana CV lao')}</b>
        <span>
          {T(
            `PDF, Word, photo, or LinkedIn profile saved as PDF. It stays on this ${DEV}.`,
            `PDF, Word, photo, ya LinkedIn profile ka PDF. File isi ${DEV} par rehti hai.`
          )}
        </span>
      </div>
      <Btn kind={big ? 'pri' : ''} busy={a.busy} onClick={() => inp.current.click()}>
        {T('Choose file', 'File chuno')}
      </Btn>
      <input
        ref={inp}
        type="file"
        hidden
        accept=".pdf,.docx,.txt,.rtf,image/*"
        data-t="cvfile"
        onChange={e => {
          take(e.currentTarget.files[0]);
          e.currentTarget.value = '';
        }}
      />
      <Err e={a.err} />
      {res && (
        <Dialog
          title={T('You already have details here', 'Yahan pehle se details hain')}
          onClose={() => setRes(null)}
          actions={
            <>
              <Btn onClick={() => fill(res)}>{T('Fill only the blanks', 'Sirf khaali jagah bharo')}</Btn>
              <Btn kind="pri" onClick={() => use(res)}>
                {T('Replace with this CV', 'Is CV se badal do')}
              </Btn>
            </>
          }
        >
          <p>
            {T(
              `Found ${res.experience.length} jobs, ${res.education.length} education entries and ${res.skills.length} skills in the file. Your present details are kept under Old versions.`,
              `File mein ${res.experience.length} jobs, ${res.education.length} padhai aur ${res.skills.length} skills mile. Abhi wali details "Purane versions" mein rahengi.`
            )}
          </p>
        </Dialog>
      )}
    </div>
  );
}
function Facts({ p, setP, issues, replace }) {
  const [open, setOpen] = useState(p.unchecked[0] || (p.name ? '' : 'contact')),
    [ai, setAi] = useState(null);
  const must = issues.filter(x => x.level === 'must'),
    should = issues.filter(x => x.level === 'should');
  const fam = profileFamily(p);
  const count = k =>
    k === 'contact'
      ? p.name
        ? 1
        : 0
      : k === 'summary'
        ? p.summary
          ? 1
          : 0
        : k === 'extra'
          ? Object.values(p.extra).filter(Boolean).length
          : p[k].length;
  const upd = (k, id, f) => setP(x => ({ ...x, [k]: x[k].map(e => (e.id === id ? { ...e, ...f } : e)) })),
    add = (k, e) => setP(x => ({ ...x, [k]: [...x[k], e] })),
    rm = (k, id) => setP(x => ({ ...x, [k]: x[k].filter(e => e.id !== id) }));
  const secUi = (k, body) => (
    <details
      class="sec"
      key={k}
      open={open === k}
      onToggle={e => {
        if (e.currentTarget.open) setOpen(k);
        else if (open === k) setOpen('');
      }}
    >
      <summary>
        <b>{T(...SEC[k])}</b>
        {p.unchecked.includes(k) ? (
          <Tag kind="wait">{T('Check this', 'Check karo')}</Tag>
        ) : (
          count(k) > 0 && <span class="soft">{k === 'contact' || k === 'summary' ? '\u2713' : count(k)}</span>
        )}
      </summary>
      {p.unchecked.includes(k) && (
        <div class="note">
          <p>
            {T(
              'Read from your old CV. Correct anything wrong, then confirm.',
              'Yeh purane CV se padha hai. Galat ho to theek karo, phir confirm karo.'
            )}
          </p>
          <Btn
            kind="pri"
            onClick={() => {
              setP(x => ({ ...x, unchecked: x.unchecked.filter(y => y !== k) }));
              setOpen(p.unchecked.find(y => y !== k) || '');
            }}
          >
            {T('This is right', 'Yeh sahi hai')}
          </Btn>
        </div>
      )}
      {body()}
    </details>
  );
  const inp = (k, l, o = {}) => (
    <Field label={l} hint={o.hint} wide={o.wide}>
      <Text value={p[k]} onChange={v => setP({ [k]: v })} {...o.p} />
    </Field>
  );
  const dates = (k, e) => (
    <>
      <Field label={T('From', 'Kab se')}>
        <input
          type="month"
          value={/^\d{4}$/.test(e.start) ? `${e.start}-01` : e.start}
          onChange={x => upd(k, e.id, { start: x.currentTarget.value })}
        />
      </Field>
      <Field label={T('To', 'Kab tak')}>
        <input
          type="month"
          disabled={e.end === 'present'}
          value={e.end === 'present' ? '' : /^\d{4}$/.test(e.end) ? `${e.end}-12` : e.end}
          onChange={x => upd(k, e.id, { end: x.currentTarget.value })}
        />
      </Field>
    </>
  );
  const year = (e, k, l) => (
    <Field label={l}>
      <Text
        inputMode="numeric"
        maxLength={4}
        value={(e[k] || '').slice(0, 4)}
        onChange={v => upd('education', e.id, { [k]: v.replace(/\D/g, '').slice(0, 4) })}
      />
    </Field>
  );
  return (
    <div class="facts">
      <Importer p={p} replace={replace} big={!p.name} />
      {must.length > 0 && p.name && (
        <ul class="todo">
          {must.map((x, n) => (
            <li key={n}>
              <button type="button" class="link" onClick={() => setOpen(x.where)}>
                {W.review(x)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {secUi('contact', () => (
        <div class="grid">
          {inp('name', T('Full name', 'Poora naam'), { p: { autocomplete: 'name' } })}
          {inp('headline', T('Your job in a few words', 'Aapka kaam, thode shabdon mein'), {
            p: { placeholder: 'PGT Mathematics' }
          })}
          {inp('email', 'Email', { p: { type: 'email', autocomplete: 'email' } })}
          {inp('phone', T('Phone with country code', 'Phone, country code ke saath'), {
            p: { type: 'tel', placeholder: '+91 98\u2026' }
          })}
          {inp('city', T('City', 'Sheher'))}
          {inp('region', T('State or province', 'State ya province'))}
          <Field label={T('Country you live in', 'Kis desh mein rehte ho')}>
            <select value={p.country} onChange={e => setP({ country: e.currentTarget.value })}>
              <option value="IN">India</option>
              <option value="CA">Canada</option>
              <option value="">{T('Other', 'Koi aur')}</option>
            </select>
          </Field>
          {inp('notice', T('Notice period', 'Notice period'), { p: { placeholder: T('30 days', '30 din') } })}
          {inp('relocate', T('Other cities you can work in', 'Aur kin sheheron mein kaam kar sakte ho'), {
            p: { placeholder: 'Chandigarh, Delhi' }
          })}
          <Field label={T('Kind of job you want', 'Kis tarah ki job chahiye')}>
            <select value={p.family || fam} onChange={e => setP({ family: e.currentTarget.value })}>
              {Object.entries(FAMILIES).map(([k, f]) => (
                <option key={k} value={k}>
                  {T(f.en, f.hi)}
                </option>
              ))}
            </select>
          </Field>
          <Field
            wide
            label={T('Job titles you are looking for', 'Kaun si posts dhoondh rahe ho')}
            hint={T('Separate with commas', 'Comma lagakar likho')}
          >
            <Text
              value={p.targetRoles.join(', ')}
              onChange={v => setP({ targetRoles: v.split(',').map(clean).filter(Boolean) })}
              placeholder="Mathematics Teacher, TGT Maths"
            />
          </Field>
          <Field
            wide
            label={T('LinkedIn, GitHub or website', 'LinkedIn, GitHub ya website')}
            hint={T('One link on each line', 'Har line par ek link')}
          >
            <Text
              area
              rows={2}
              value={p.links.map(l => l.url).join('\n')}
              onChange={v =>
                setP({
                  links: v
                    .split(/\s+/)
                    .filter(Boolean)
                    .map(u => ({ label: /linkedin/i.test(u) ? 'LinkedIn' : /github/i.test(u) ? 'GitHub' : 'Website', url: u }))
                })
              }
            />
          </Field>
        </div>
      ))}
      {secUi('summary', () => (
        <>
          <Field
            label={T(
              'Two or three lines: what you do, how long, what you are good at',
              'Do-teen line: kya karte ho, kab se, kis mein achhe ho'
            )}
          >
            <Text area rows={4} value={p.summary} onChange={v => setP({ summary: v })} />
          </Field>
          <Btn
            onClick={() =>
              setAi({ kind: 'summary', label: T('Better summary', 'Behtar summary'), use: v => setP({ summary: v }) })
            }
          >
            {T('Help me write this', 'Likhne mein madad karo')}
          </Btn>
        </>
      ))}
      {secUi('experience', () => (
        <>
          {p.experience.map((e, n) => (
            <div class="item" key={e.id}>
              <div class="grid">
                <Field label={T('Post', 'Post')}>
                  <Text value={e.title} onChange={v => upd('experience', e.id, { title: v })} />
                </Field>
                <Field label={T('Company or school', 'Company ya school')}>
                  <Text value={e.company} onChange={v => upd('experience', e.id, { company: v })} />
                </Field>
                <Field label={T('City', 'Sheher')}>
                  <Text value={e.city} onChange={v => upd('experience', e.id, { city: v })} />
                </Field>
                <Check
                  label={T('I work here now', 'Abhi yahin kaam karta/karti hoon')}
                  checked={e.end === 'present'}
                  onChange={x => upd('experience', e.id, { end: x.currentTarget.checked ? 'present' : '' })}
                />
                {dates('experience', e)}
                <Field
                  wide
                  label={T('What you did, one point on each line', 'Kya kaam kiya, har line par ek point')}
                  hint={T(
                    'Numbers help: how many students, customers, rupees, days saved',
                    'Number likho: kitne students, customers, rupaye, din bache'
                  )}
                >
                  <Text
                    area
                    rows={Math.min(8, Math.max(3, e.bullets.length + 1))}
                    value={e.bullets.join('\n')}
                    onChange={v =>
                      upd('experience', e.id, {
                        bullets: v
                          .split('\n')
                          .map(x => clean(x.replace(/^[\u2022*-]\s*/, '')))
                          .filter(Boolean)
                      })
                    }
                  />
                </Field>
              </div>
              <div class="acts">
                {e.bullets.length > 0 && (
                  <Btn
                    onClick={() =>
                      setAi({
                        kind: 'bullets',
                        extra: e.bullets.map(b => `- ${b}`).join('\n'),
                        label: T('Clearer points', 'Saaf points'),
                        use: v =>
                          upd('experience', e.id, {
                            bullets: v
                              .split('\n')
                              .map(x => clean(x.replace(/^[\u2022*-]\s*/, '')))
                              .filter(Boolean)
                          })
                      })
                    }
                  >
                    {T('Make points clearer', 'Points saaf karo')}
                  </Btn>
                )}
                {n > 0 && (
                  <Btn
                    onClick={() =>
                      setP(x => {
                        const a = [...x.experience];
                        a.splice(n - 1, 0, a.splice(n, 1)[0]);
                        return { ...x, experience: a };
                      })
                    }
                  >
                    {T('Move up', 'Upar karo')}
                  </Btn>
                )}
                <Btn kind="quiet" onClick={() => rm('experience', e.id)}>
                  {T('Remove', 'Hatao')}
                </Btn>
              </div>
            </div>
          ))}
          <Btn
            onClick={() => add('experience', { id: uid('e'), title: '', company: '', city: '', start: '', end: '', bullets: [] })}
          >
            {T('Add a job', 'Job jodo')}
          </Btn>
        </>
      ))}
      {secUi('education', () => (
        <>
          {p.education.map(e => (
            <div class="item" key={e.id}>
              <div class="grid">
                <Field label={T('Degree or class', 'Degree ya class')}>
                  <Text value={e.degree} onChange={v => upd('education', e.id, { degree: v })} placeholder="B.Ed" />
                </Field>
                <Field label={T('College or school', 'College ya school')}>
                  <Text value={e.school} onChange={v => upd('education', e.id, { school: v })} />
                </Field>
                <Field label={T('City', 'Sheher')}>
                  <Text value={e.city} onChange={v => upd('education', e.id, { city: v })} />
                </Field>
                <Field label={T('Marks or grade', 'Marks ya grade')}>
                  <Text value={e.grade} onChange={v => upd('education', e.id, { grade: v })} placeholder="72%" />
                </Field>
                {year(e, 'start', T('From year', 'Kis saal se'))}
                {year(e, 'end', T('Passing year', 'Pass hone ka saal'))}
              </div>
              <div class="acts">
                <Btn kind="quiet" onClick={() => rm('education', e.id)}>
                  {T('Remove', 'Hatao')}
                </Btn>
              </div>
            </div>
          ))}
          <Btn
            onClick={() => add('education', { id: uid('s'), degree: '', school: '', city: '', start: '', end: '', grade: '' })}
          >
            {T('Add education', 'Padhai jodo')}
          </Btn>
        </>
      ))}
      {secUi('skills', () => (
        <Skills p={p} setP={setP} fam={fam} />
      ))}
      {secUi('extra', () => (
        <div class="grid">
          {(QUESTIONS[fam] || QUESTIONS.other)
            .filter(q => q[0] !== 'links')
            .map(([k, en, hi, ex]) => (
              <Field key={k} wide label={T(en, hi)}>
                <Text
                  value={p.extra[k] || ''}
                  placeholder={ex}
                  onChange={v => setP(x => ({ ...x, extra: { ...x.extra, [k]: v } }))}
                />
              </Field>
            ))}
        </div>
      ))}
      {secUi('projects', () => (
        <>
          {p.projects.map(e => (
            <div class="item" key={e.id}>
              <div class="grid">
                <Field label={T('Project', 'Project')}>
                  <Text value={e.name} onChange={v => upd('projects', e.id, { name: v })} />
                </Field>
                <Field label={T('Year', 'Saal')}>
                  <Text value={e.date} onChange={v => upd('projects', e.id, { date: v })} />
                </Field>
                <Field wide label="Link">
                  <Text value={e.link} onChange={v => upd('projects', e.id, { link: v })} />
                </Field>
                <Field wide label={T('What it does, one point on each line', 'Kya karta hai, har line par ek point')}>
                  <Text
                    area
                    value={e.bullets.join('\n')}
                    onChange={v => upd('projects', e.id, { bullets: v.split('\n').map(clean).filter(Boolean) })}
                  />
                </Field>
              </div>
              <Btn kind="quiet" onClick={() => rm('projects', e.id)}>
                {T('Remove', 'Hatao')}
              </Btn>
            </div>
          ))}
          <Btn onClick={() => add('projects', { id: uid('p'), name: '', link: '', date: '', bullets: [] })}>
            {T('Add a project', 'Project jodo')}
          </Btn>
        </>
      ))}
      {secUi('certs', () => (
        <>
          {p.certs.map(e => (
            <div class="grid item" key={e.id}>
              <Field label={T('Certificate', 'Certificate')}>
                <Text value={e.name} onChange={v => upd('certs', e.id, { name: v })} />
              </Field>
              <Field label={T('Given by', 'Kisne diya')}>
                <Text value={e.by} onChange={v => upd('certs', e.id, { by: v })} />
              </Field>
              <Field label={T('Year', 'Saal')}>
                <Text value={e.date} onChange={v => upd('certs', e.id, { date: v })} />
              </Field>
              <div class="acts end">
                <Btn kind="quiet" onClick={() => rm('certs', e.id)}>
                  {T('Remove', 'Hatao')}
                </Btn>
              </div>
            </div>
          ))}
          <Btn onClick={() => add('certs', { id: uid('c'), name: '', by: '', date: '' })}>
            {T('Add a certificate', 'Certificate jodo')}
          </Btn>
        </>
      ))}
      {secUi('languages', () => (
        <Field label={T('Languages, separated by commas', 'Bhashaayein, comma lagakar')} hint="English (fluent), Hindi, Punjabi">
          <Text
            value={p.languages.map(l => (l.level ? `${l.name} (${l.level})` : l.name)).join(', ')}
            onChange={v =>
              setP({
                languages: v
                  .split(',')
                  .map(clean)
                  .filter(Boolean)
                  .map(x => {
                    const m = /^(.+?)\s*\((.+)\)$/.exec(x);
                    return m ? { name: m[1], level: m[2] } : { name: x, level: '' };
                  })
              })
            }
          />
        </Field>
      ))}
      {secUi('awards', () => (
        <Field label={T('Achievements, one on each line', 'Achievements, har line par ek')}>
          <Text area value={p.awards.join('\n')} onChange={v => setP({ awards: v.split('\n').map(clean).filter(Boolean) })} />
        </Field>
      ))}
      {p.leftover.length > 0 && (
        <details class="sec">
          <summary>
            <b>{T('Lines I could not place', 'Yeh lines samajh nahi aayi')}</b>
            <Tag kind="wait">{p.leftover.length}</Tag>
          </summary>
          <p class="soft">
            {T(
              'From your old CV. Copy anything useful into the right part above.',
              'Purane CV se. Jo kaam ka ho use upar sahi jagah copy karo.'
            )}
          </p>
          <ul class="left">
            {p.leftover.map((l, n) => (
              <li key={n}>{l}</li>
            ))}
          </ul>
          <Btn kind="quiet" onClick={() => setP({ leftover: [] })}>
            {T('Done with these', 'Inka kaam ho gaya')}
          </Btn>
        </details>
      )}
      {should.length > 0 && p.name && (
        <section>
          <h2>{T('This would make it stronger', 'Isse CV aur mazboot hoga')}</h2>
          <ul class="todo soft">
            {should.slice(0, 8).map((x, n) => (
              <li key={n}>
                <button type="button" class="link" onClick={() => setOpen(x.where)}>
                  {W.review(x)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {ai && <AiHelp kind={ai.kind} extra={ai.extra} label={ai.label} onUse={ai.use} onClose={() => setAi(null)} />}
    </div>
  );
}
function Skills({ p, setP, fam }) {
  const [v, set] = useState('');
  const add = s => {
    const a = s
      .split(/[,;\n]/)
      .map(clean)
      .filter(Boolean);
    if (a.length) setP(x => ({ ...x, skills: uniq([...x.skills, ...a], norm) }));
    set('');
  };
  const G = {
    teacher: ['Teaching'],
    it: ['Programming', 'Web and mobile', 'Data', 'Cloud and DevOps'],
    office: ['Office and admin'],
    finance: ['Finance', 'Office and admin'],
    sales: ['Sales and marketing'],
    health: ['Health'],
    hr: ['People and leadership'],
    manager: ['People and leadership'],
    engineer: ['Engineering and trades'],
    service: ['Engineering and trades', 'Sales and marketing']
  }[fam] || ['Office and admin'];
  const sug = SKILLS.filter(s => G.includes(s.group) && !p.skills.some(x => norm(x) === norm(s.name))).slice(0, 26);
  return (
    <>
      <div class="chips">
        {p.skills.map(s => (
          <button
            type="button"
            class="chip on"
            key={s}
            aria-label={`${T('Remove', 'Hatao')} ${s}`}
            onClick={() => setP(x => ({ ...x, skills: x.skills.filter(y => y !== s) }))}
          >
            {s} ×
          </button>
        ))}
      </div>
      <div class="inline">
        <input
          type="text"
          value={v}
          aria-label={T('New skill', 'Nayi skill')}
          placeholder={T('Type a skill and press Enter', 'Skill likho aur Enter dabao')}
          onInput={e => set(e.currentTarget.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add(v);
            }
          }}
        />
        <Btn onClick={() => add(v)}>{T('Add', 'Jodo')}</Btn>
      </div>
      <p class="soft">{T('Press only what you can really do:', 'Sirf wahi dabao jo aapko sach mein aata hai:')}</p>
      <div class="chips">
        {sug.map(s => (
          <button type="button" class="chip" key={s.name} onClick={() => add(s.name)}>
            + {s.name}
          </button>
        ))}
      </div>
    </>
  );
}
function Look({ p, cv, setCv, cvs, i, pick, change }) {
  const file = useRef(),
    a = useAsync();
  const order = uniq([...(cv.order || defaultOrder(p)), ...SECTIONS]).filter(k => SECTIONS.includes(k));
  const tog = (k, v) => {
    const s = new Set(cv[k] || []);
    s.has(v) ? s.delete(v) : s.add(v);
    setCv({ [k]: [...s] });
  };
  const photo = f =>
    f &&
    a.run(async () => {
      const b = await createImageBitmap(f),
        c = document.createElement('canvas');
      c.width = 350;
      c.height = 450;
      const r = Math.max(350 / b.width, 450 / b.height);
      c.getContext('2d').drawImage(b, (350 - b.width * r) / 2, (450 - b.height * r) * 0.35, b.width * r, b.height * r);
      const blob = await new Promise(z => c.toBlob(z, 'image/jpeg', 0.9));
      const x = {
        id: uid('ph'),
        name: 'photo.jpg',
        type: 'image/jpeg',
        blob,
        size: blob.size,
        at: new Date().toISOString(),
        kind: 'photo'
      };
      await put('files', x);
      change(s => ({ ...s, p: { ...s.p, photo: x.id }, cvs: s.cvs.map((q, n) => (n === s.i ? { ...q, photo: true } : q)) }));
    });
  return (
    <div class="look">
      <div class="inline">
        <Field label={T('Which CV', 'Kaun sa CV')}>
          <select value={i} onChange={e => pick(+e.currentTarget.value)}>
            {cvs.map((c, n) => (
              <option key={c.id} value={n}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Btn
          onClick={() =>
            change(s => ({
              ...s,
              cvs: [...s.cvs, { ...s.cvs[s.i], id: uid('cv'), name: `CV ${s.cvs.length + 1}` }],
              i: s.cvs.length
            }))
          }
        >
          {T('Make another CV', 'Ek aur CV banao')}
        </Btn>
        {i > 0 && (
          <Btn kind="quiet" onClick={() => change(s => ({ ...s, cvs: s.cvs.filter((_, n) => n !== s.i), i: 0 }))}>
            {T('Delete this CV', 'Yeh CV hatao')}
          </Btn>
        )}
      </div>
      {i > 0 && (
        <div class="grid">
          <Field label={T('Name of this CV', 'Is CV ka naam')}>
            <Text value={cv.name} onChange={v => setCv({ name: v || 'CV' })} />
          </Field>
          <Field label={T('Job line for this CV', 'Is CV ki job line')}>
            <Text value={cv.headline} placeholder={p.headline} onChange={v => setCv({ headline: v })} />
          </Field>
          <Field wide label={T('Summary for this CV', 'Is CV ki summary')}>
            <Text area value={cv.summary} placeholder={p.summary} onChange={v => setCv({ summary: v })} />
          </Field>
        </div>
      )}
      <h2>{T('Style', 'Style')}</h2>
      <div class="styles">
        {Object.entries(TEMPLATES).map(([k, t]) => (
          <button
            type="button"
            key={k}
            class={`style s-${k}`}
            aria-pressed={cv.template === k}
            onClick={() => setCv({ template: k })}
            style={{ '--ac': cv.accent }}
          >
            <span class="mini" aria-hidden="true">
              <i class="nm" />
              <i class="a" />
              <i class="b" />
              <i class="c" />
              <i class="d" />
            </span>
            <b>{t.name}</b>
            <small>{T(...t.hint)}</small>
          </button>
        ))}
      </div>
      <div class="grid">
        <Field label={T('Letters', 'Font')}>
          <select value={cv.font} onChange={e => setCv({ font: e.currentTarget.value })}>
            <option value="">{T('As the style suggests', 'Style ke hisaab se')}</option>
            {Object.entries(FONTS).map(([k, f]) => (
              <option key={k} value={k}>
                {f.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={T('Paper', 'Paper')}>
          <select value={cv.paper} onChange={e => setCv({ paper: e.currentTarget.value })}>
            <option value="A4">A4 (India)</option>
            <option value="LETTER">Letter (Canada)</option>
          </select>
        </Field>
        <Field label={`${T('Letter size', 'Akshar ka size')}: ${cv.size}`}>
          <input
            type="range"
            min="9"
            max="12"
            step="0.5"
            value={cv.size}
            onChange={e => setCv({ size: +e.currentTarget.value })}
          />
        </Field>
        <Field label={`${T('Space between parts', 'Hisson ke beech jagah')}: ${Math.round(cv.spacing * 100)}%`}>
          <input
            type="range"
            min="0.7"
            max="1.3"
            step="0.05"
            value={cv.spacing}
            onChange={e => setCv({ spacing: +e.currentTarget.value })}
          />
        </Field>
      </div>
      <div class="inline">
        <div class="dots" role="group" aria-label={T('Colour', 'Rang')}>
          {ACCENTS.map(c => (
            <button
              type="button"
              key={c}
              style={{ background: c }}
              aria-label={c}
              aria-pressed={cv.accent === c}
              onClick={() => setCv({ accent: c })}
            />
          ))}
          <input
            type="color"
            value={cv.accent}
            aria-label={T('Own colour', 'Apna rang')}
            onChange={e => setCv({ accent: e.currentTarget.value })}
          />
        </div>
        <Check
          label={T('Show photo', 'Photo dikhao')}
          hint={cv.paper === 'LETTER' ? T('Canadian CVs do not carry a photo', 'Canada ke CV mein photo nahi lagti') : ''}
          checked={cv.photo}
          onChange={e => (e.currentTarget.checked && !p.photo ? file.current.click() : setCv({ photo: e.currentTarget.checked }))}
        />
        <Btn busy={a.busy} onClick={() => file.current.click()}>
          {p.photo ? T('Change photo', 'Photo badlo') : T('Add photo', 'Photo daalo')}
        </Btn>
        <input
          ref={file}
          type="file"
          hidden
          accept="image/*"
          onChange={e => {
            photo(e.currentTarget.files[0]);
            e.currentTarget.value = '';
          }}
        />
      </div>
      <Err e={a.err} />
      <h2>{T('Order of parts', 'Hisson ka order')}</h2>
      <p class="soft">
        {T('Drag to change the order. Untick to hide.', 'Kheench kar order badlo. Chhupane ke liye tick hatao.')}
      </p>
      <Sorter
        items={order}
        label={k => SECTION_TITLE[k]}
        onMove={o => setCv({ order: o })}
        render={k => (
          <div class="secrow">
            <Check
              label=""
              aria-label={`${T('Show', 'Dikhao')} ${SECTION_TITLE[k]}`}
              checked={!cv.hidden.includes(k)}
              onChange={() => tog('hidden', k)}
            />
            <Text
              value={cv.titles?.[k] || SECTION_TITLE[k]}
              aria-label={T('Heading', 'Heading')}
              onChange={v => setCv({ titles: { ...cv.titles, [k]: v === SECTION_TITLE[k] ? '' : v } })}
            />
            <button
              type="button"
              class={`chip ${cv.breaks.includes(k) ? 'on' : ''}`}
              aria-pressed={cv.breaks.includes(k)}
              onClick={() => tog('breaks', k)}
            >
              {T('New page', 'Naya page')}
            </button>
          </div>
        )}
      />
    </div>
  );
}
// Certificates and mark sheets, ready for forms that ask for them. Never attached to an email by themselves.
function Docs() {
  const d = useContext(Ctx),
    [l, set] = useState([]),
    inp = useRef();
  const load = () => all('files').then(f => set(f.filter(x => x.kind === 'doc').sort((a, b) => (a.name > b.name ? 1 : -1))));
  useEffect(() => {
    load();
  }, []);
  const add = async fs => {
    for (const f of fs) {
      if (f.size > 1.5e7) {
        d.tell(T(`${f.name} is too big (limit 15 MB)`, `${f.name} bahut badi hai (limit 15 MB)`));
        continue;
      }
      await put('files', {
        id: uid('d'),
        name: f.name,
        type: f.type || 'application/octet-stream',
        blob: f,
        size: f.size,
        at: new Date().toISOString(),
        kind: 'doc'
      });
    }
    load();
  };
  return (
    <>
      <p>
        {T(
          'Keep certificates, mark sheets and letters here. On a form that asks for a file, you pick one from the small panel. They are never sent by themselves.',
          'Certificates, marksheets aur letters yahan rakho. Jis form mein file maangi jaye, wahan chhote panel se chun lo. Yeh apne aap kabhi nahi jaate.'
        )}
      </p>
      <Btn kind="pri" onClick={() => inp.current.click()}>
        {T('Add documents', 'Documents daalo')}
      </Btn>
      <input
        ref={inp}
        type="file"
        multiple
        hidden
        data-t="docs"
        onChange={async e => {
          const t = e.currentTarget;
          await add([...t.files]);
          t.value = '';
        }}
      />
      {l.length > 0 && (
        <div>
          {l.map(f => (
            <div class="line" key={f.id}>
              <div class="grow">
                <b>{f.name}</b>
                <span>{Math.round(f.size / 1024)} KB</span>
              </div>
              <Btn onClick={() => saveBlob(f.blob, f.name)}>{T('Download', 'Download')}</Btn>
              <Btn kind="quiet" onClick={() => del('files', f.id).then(load)}>
                {T('Remove', 'Hatao')}
              </Btn>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
function Old({ onUse }) {
  const [l, set] = useState(null);
  const load = () => all('versions').then(v => set(v.sort((a, b) => (a.at < b.at ? 1 : -1))));
  useEffect(() => {
    load();
  }, []);
  if (!l) return null;
  return l.length ? (
    <div>
      {l.map(v => (
        <div class="line" key={v.id}>
          <div class="grow">
            <b>
              {new Date(v.at).toLocaleString('en-GB', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
              })}
            </b>
            <span>
              {v.why === 'import'
                ? T('Before a new CV was brought in', 'Naya CV laane se pehle')
                : T('When you downloaded', 'Jab aapne download kiya')}
              , {v.profile.headline || v.profile.name}
            </span>
          </div>
          <Btn onClick={() => onUse(v)}>{T('Bring back', 'Wapas lao')}</Btn>
          <Btn kind="quiet" onClick={() => del('versions', v.id).then(load)}>
            {T('Delete', 'Hatao')}
          </Btn>
        </div>
      ))}
    </div>
  ) : (
    <p class="soft">
      {T(
        'A copy is kept here each time you download your CV or bring in a new one.',
        'Jab bhi CV download karoge ya naya laoge, ek copy yahan rahegi.'
      )}
    </p>
  );
}
function Preview({ p, cv, issues, main }) {
  const d = useContext(Ctx),
    box = useRef(),
    [s, setS] = useState({ pages: 0 }),
    run = useRef(0),
    a = useAsync();
  const has = !!(p.name || p.experience.length || p.education.length);
  const key = JSON.stringify([p, cv]);
  useEffect(() => {
    if (!has) return;
    const me = ++run.current;
    const t = setTimeout(
      () =>
        a.run(async () => {
          const r = await makeCv(p, cv, {}, { word: false });
          if (me !== run.current) return;
          const { openPdf, renderPage } = await docs();
          const doc = await openPdf(r.pdf);
          const w = Math.max(280, box.current.clientWidth - 2),
            cs = [];
          for (let n = 1; n <= doc.numPages; n++) {
            const c = document.createElement('canvas');
            const z = await renderPage(doc, n, c, w, Math.min(2, devicePixelRatio || 1));
            c.style.cssText = `width:${z.w}px;height:${z.h}px`;
            c.setAttribute('role', 'img');
            c.setAttribute('aria-label', `${T('CV page', 'CV ka page')} ${n}`);
            cs.push(c);
          }
          if (me !== run.current) return;
          box.current.replaceChildren(...cs);
          setS({ pages: doc.numPages, check: r.check, pdf: r.pdf });
          if (main && r.check.ok)
            await put('files', {
              id: 'mainCv',
              name: `${fileBase(p)}_CV.pdf`,
              type: PDF,
              blob: new Blob([r.pdf], { type: PDF }),
              size: r.pdf.length,
              at: new Date().toISOString(),
              kind: 'mainCv'
            });
        }),
      420
    );
    return () => clearTimeout(t);
  }, [key]);
  const save = type =>
    a.run(async () => {
      const r = await makeCv(p, cv);
      setS({ pages: r.check.pages, check: r.check, pdf: r.pdf });
      if (!r.check.ok)
        return d.tell(T('Some words are missing in the file. See the note.', 'File mein kuch shabd nahi aaye. Note dekho.'));
      saveBlob(
        new Blob([type === 'pdf' ? r.pdf : r.word], { type: type === 'pdf' ? PDF : WORD }),
        `${fileBase(p)}_CV.${type === 'pdf' ? 'pdf' : 'docx'}`
      );
      await put('versions', { id: uid('v'), at: new Date().toISOString(), why: 'download', profile: p, cv });
      d.tell(
        type === 'pdf' ? T('PDF downloaded', 'PDF download ho gaya') : T('Word file downloaded', 'Word file download ho gayi')
      );
    });
  const must = issues.filter(x => x.level === 'must').length,
    c = s.check;
  return (
    <aside class="prev" aria-label={T('CV preview', 'CV ka preview')}>
      <div class="bar">
        <Btn kind="pri" disabled={!has || a.busy} onClick={() => save('pdf')}>
          {T('Download PDF', 'PDF download')}
        </Btn>
        <Btn disabled={!has || a.busy} onClick={() => save('word')}>
          {T('Download Word', 'Word download')}
        </Btn>
        {canShare && (
          <Btn
            disabled={!s.pdf || a.busy || !s.check?.ok}
            onClick={() => a.run(() => share([{ blob: new Blob([s.pdf], { type: PDF }), name: `${fileBase(p)}_CV.pdf` }]))}
          >
            {T('Share', 'Share karo')}
          </Btn>
        )}
        <span class="soft">
          {a.busy
            ? T('Making\u2026', 'Ban raha hai\u2026')
            : s.pages
              ? T(`${s.pages} page${s.pages > 1 ? 's' : ''}`, `${s.pages} page`)
              : ''}
        </span>
      </div>
      <Err e={a.err} />
      {c && !c.ok && (
        <p class="note bad">
          {T('Missing in the file:', 'File mein nahi aaye:')} {[...c.missPdf, ...c.missWord].slice(0, 8).join(', ')}
        </p>
      )}
      {must > 0 && has && (
        <p class="note">
          {T(
            `${must} thing${must > 1 ? 's' : ''} to fix before this CV can be sent.`,
            `Bhejne se pehle ${must} cheez theek karni hai.`
          )}
        </p>
      )}
      <div class="sheets" ref={box}>
        {!has && <p class="soft">{T('Your CV shows here as you fill it.', 'Jaise-jaise bharoge, CV yahan dikhega.')}</p>}
      </div>
    </aside>
  );
}
