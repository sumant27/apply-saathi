import { useEffect, useState, useMemo, useRef, useCallback } from 'preact/hooks';
import { all, get, onChange, kv } from '../platform/db.js';
import { settings, profile, cvs, answers, saveSettings, letterOk, bundled } from '../platform/state.js';
import { signedIn } from '../platform/google.js';
import { setLang, T } from '../core/i18n.js';
import { PHONE } from '../core/where.js';
import { Ctx, go, Btn, Dialog, hasWeb, say } from './bits.jsx';
import { W } from './words.js';
import { Today } from './home.jsx';
import { MyCv } from './cv.jsx';
import { Openings } from './openings.jsx';
import { Send } from './send.jsx';
import { Track } from './track.jsx';
import { Settings } from './settings.jsx';
import { sentToday } from '../core/rules.js';
const base = async () => {
  const [s, p, c, ans, friends, reviewed, web, signed, installed, update, group] = await Promise.all([
    settings(),
    profile(),
    cvs(),
    answers(),
    kv('friends', []),
    kv('reviewed', 0),
    hasWeb(),
    signedIn(),
    kv('installed', false),
    kv('update', {}),
    bundled()
  ]);
  setLang(s.lang);
  return {
    s,
    p,
    cvs: c,
    answers: ans,
    friends,
    reviewed,
    web,
    signed,
    installed,
    page: group.phone || '',
    update: update.version || '',
    letterOk: await letterOk(s.pattern)
  };
};
// Only what changed is read again: one row, one list, or the settings
async function refresh(d, marks) {
  const o = { ...d };
  if (!d || marks.some(m => m.s === 'kv' || m.s === '*')) Object.assign(o, await base());
  for (const s of ['jobs', 'apps']) {
    const ms = marks.filter(m => m.s === s || m.s === '*');
    if (!d || ms.some(m => m.id === '*') || ms.length > 30) o[s] = await all(s);
    else if (ms.length) {
      const ids = new Set(ms.map(m => m.id)),
        rows = new Map(d[s].map(r => [r.id, r]));
      for (const id of ids) {
        const r = await get(s, id);
        if (r) rows.set(id, r);
        else rows.delete(id);
      }
      o[s] = [...rows.values()];
    }
  }
  return o;
}
const PAGES = {
  today: [['Today', 'Aaj'], Today],
  cv: [['My CV', 'Mera CV'], MyCv],
  openings: [['Openings', 'Openings'], Openings],
  send: [['Send', 'Bhejna'], Send],
  track: [['Tracker', 'Tracker'], Track],
  settings: [['Settings', 'Settings'], Settings]
};
// Small line drawings for the phone's bottom bar
const ICON = {
  today: 'M5 6.5h14v13H5zM5 10.5h14M9 4v4M15 4v4M9 15l2 2 4-4',
  cv: 'M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 15.5h6',
  openings: 'M4 8.5h16v11H4zM9 8.5v-3h6v3M4 13h16M12 12v2.5',
  send: 'M3.5 6h17v12h-17zM3.5 6.5l8.5 7 8.5-7',
  track: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM8.5 12l2.5 2.5 4.5-5',
  settings: 'M4 7h8M16 7h4M4 12h3M11 12h9M4 17h9M17 17h3M14 5v4M9 10v4M15 15v4'
};
export function App({ start }) {
  const [d, set] = useState(null),
    [hash, setHash] = useState(location.hash.slice(1)),
    [toast, setToast] = useState(null),
    [group, setGroup] = useState(start?.setup || null);
  const t = useRef(0);
  const tell = useCallback((text, undo) => {
    setToast({ text, undo, k: Date.now() });
  }, []);
  useEffect(() => {
    let dead = false,
      cur = null,
      marks = [],
      run = null;
    const work = async () => {
      if (run) return;
      run = (async () => {
        do {
          const m = marks;
          marks = [];
          cur = await refresh(cur, m);
          if (!dead) set(cur);
        } while (marks.length);
      })();
      await run;
      run = null;
    };
    const re = () => {
      marks.push({ s: 'kv' });
      work();
    };
    work();
    const off = onChange(m => {
      if (['files', 'log', 'versions'].includes(m.s)) return;
      marks.push(m);
      clearTimeout(t.current);
      t.current = setTimeout(work, 50);
    });
    const h = () => setHash(location.hash.slice(1));
    // On a phone the messages that would be Chrome notifications appear inside the page
    const heard = e => e.detail && tell([e.detail.title, e.detail.message].filter(Boolean).join('. '));
    addEventListener('hashchange', h);
    addEventListener('as-tell', heard);
    addEventListener('as-signed', re);
    chrome.permissions.onAdded.addListener(re);
    chrome.permissions.onRemoved.addListener(re);
    if (start?.email) tell(T(`${start.email} connected`, `${start.email} jud gaya`));
    else if (start?.err) tell(W.err(start.err));
    else if (start?.text) tell(T(...start.text));
    return () => {
      dead = true;
      off();
      removeEventListener('hashchange', h);
      removeEventListener('as-tell', heard);
      removeEventListener('as-signed', re);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const x = setTimeout(() => setToast(null), toast.undo ? 9000 : 4500);
    return () => clearTimeout(x);
  }, [toast]);
  const [page, ...rest] = (hash || 'today').split('/');
  useEffect(() => {
    scrollTo(0, 0);
  }, [page, rest[0] === 'pattern', rest[0] === 'companies']);
  const cur = PAGES[page] ? page : 'today';
  const ctx = useMemo(() => d && { ...d, tell, sub: rest.join('/') }, [d, hash]);
  useEffect(() => {
    document.title = `${T(...PAGES[cur][0])} | Apply Saathi`;
  }, [cur, d?.s.lang]);
  if (!d) return <main class="boot">Apply Saathi</main>;
  const wait = d.apps.filter(a => ['needOk', 'action', 'unknown', 'failed'].includes(a.state)).length,
    fresh = d.jobs.filter(j => j.isNew && !j.hidden && !j.gone).length,
    line = d.apps.filter(a => a.state === 'queued').length;
  const count = { send: wait, openings: fresh };
  const Page = PAGES[cur][1];
  const r = d.s.rules;
  return (
    <Ctx.Provider value={ctx}>
      <div class="shell">
        <nav aria-label="Apply Saathi">
          <a class="brand" href="#today">
            <img src="icons/48.png" width="30" height="30" alt="" />
            Apply Saathi
          </a>
          <div class="pages">
            {Object.entries(PAGES).map(([k, [n]]) => (
              <a key={k} href={`#${k}`} aria-current={cur === k ? 'page' : undefined}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={ICON[k]} />
                </svg>
                {T(...n)}
                {count[k] > 0 && <b class="n">{count[k] > 99 ? '99+' : count[k]}</b>}
              </a>
            ))}
          </div>
          <div class={`stop ${PHONE && !line && !r.paused ? 'idle' : ''}`}>
            {r.paused ? (
              <>
                <p>{T('Everything is stopped.', 'Sab kuch ruka hua hai.')}</p>
                <Btn kind="pri" onClick={() => saveSettings(s => ({ ...s, rules: { ...s.rules, paused: false } }))}>
                  {T('Start again', 'Phir se shuru')}
                </Btn>
              </>
            ) : (
              <>
                <p>
                  {PHONE && line
                    ? d.signed
                      ? T(`${line} in line. Keep this page open.`, `${line} line mein. Yeh page khula rakho.`)
                      : T(`${line} in line, waiting for Gmail.`, `${line} line mein, Gmail ka wait.`)
                    : line
                      ? T(
                          `${line} in line, ${sentToday(d.apps, Date.now())} sent today`,
                          `${line} line mein, aaj ${sentToday(d.apps, Date.now())} gaye`
                        )
                      : T(`${sentToday(d.apps, Date.now())} sent today`, `Aaj ${sentToday(d.apps, Date.now())} email gaye`)}
                </p>
                {PHONE && line > 0 && !d.signed && (
                  <Btn kind="pri" onClick={() => say('tick')}>
                    {T('Send now', 'Ab bhejo')}
                  </Btn>
                )}
                <Btn
                  kind="red"
                  onClick={() =>
                    saveSettings(s => ({ ...s, rules: { ...s.rules, paused: true } })).then(() =>
                      tell(T('Stopped. No email will go.', 'Rok diya. Koi email nahi jayega.'))
                    )
                  }
                >
                  {T('Stop everything', 'Sab roko')}
                </Btn>
              </>
            )}
          </div>
        </nav>
        <main id="main" class={`p-${cur}`}>
          {r.practice && ['today', 'send', 'openings'].includes(cur) && (
            <div class="strip">
              {PHONE
                ? T('Practice mode: emails come to your own Gmail.', 'Practice mode: email aapke apne Gmail par aayenge.')
                : T(
                    'Practice mode is on: every email comes to your own Gmail, not to companies.',
                    'Practice mode chalu hai: har email aapke apne Gmail par aayega, company ko nahi.'
                  )}{' '}
              <button type="button" class="link" onClick={() => go('settings/rules')}>
                {T('Change', 'Badlo')}
              </button>
            </div>
          )}
          <Page key={cur} />
        </main>
      </div>
      {group && (
        <Dialog
          title={T('Use this group\u2019s settings?', 'Is group ki setting lagayein?')}
          onClose={() => setGroup(null)}
          actions={
            <>
              <Btn onClick={() => setGroup(null)}>{T('No, keep mine', 'Nahi, pehle wali rakho')}</Btn>
              <Btn
                kind="pri"
                onClick={async () => {
                  await group.use();
                  setGroup(null);
                  go('settings/gmail');
                }}
              >
                {T('Yes', 'Haan')}
              </Btn>
            </>
          }
        >
          <p>
            {T(
              'This link brings another Gmail setup. Say yes only if the friend who shares this app sent it to you. You then connect Gmail again. Your CV and applications stay.',
              'Yeh link doosra Gmail setup laata hai. Haan tabhi karo jab yeh app dene wale dost ne link bheja ho. Phir Gmail dobara jodna hoga. CV aur applications waise hi rahenge.'
            )}
          </p>
        </Dialog>
      )}
      {toast && (
        <div class="toast" role="status" key={toast.k}>
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo();
                setToast(null);
              }}
            >
              {T('Undo', 'Wapas lo')}
            </button>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}
