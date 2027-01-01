import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { settings, setKv } from '../platform/state.js';
import { all } from '../platform/db.js';
import { setLang, T } from '../core/i18n.js';
import { closedSite } from '../core/ats.js';
import { Btn, say } from './bits.jsx';
const grab = () => ({
  html: document.documentElement.outerHTML.slice(0, 3e6),
  text: document.body.innerText.slice(0, 40000),
  url: location.href
});
function Popup() {
  const [s, set] = useState(null),
    [msg, setMsg] = useState('');
  useEffect(() => {
    (async () => {
      const x = await settings();
      setLang(x.lang);
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const apps = await all('apps');
      set({
        tab,
        site: closedSite(tab?.url || ''),
        web: /^https?:/.test(tab?.url || ''),
        need: apps.filter(a => ['needOk', 'action', 'unknown', 'failed'].includes(a.state)).length,
        line: apps.filter(a => a.state === 'queued').length,
        paused: x.rules.paused
      });
    })();
  }, []);
  if (!s) return null;
  const open = h => say('openApp', { hash: h }).then(() => window.close());
  const put = async v => {
    await setKv('inbox', { ...v, at: Date.now() });
    open('openings/add');
  };
  const paste = async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const i of items) {
        const t = i.types.find(x => x.startsWith('image/'));
        if (t) return put({ kind: 'pic', blob: await i.getType(t) });
      }
      const t = await navigator.clipboard.readText();
      if (!t.trim()) return setMsg(T('Nothing is copied yet.', 'Abhi kuch copy nahi hai.'));
      return put(/^https?:\/\/\S+$/.test(t.trim()) ? { kind: 'link', url: t.trim() } : { kind: 'text', text: t });
    } catch {
      setMsg(
        T(
          'Chrome did not allow reading the copied text. Press Add a job and paste there.',
          'Chrome ne copy kiya text padhne nahi diya. "Job daalo" mein paste karo.'
        )
      );
    }
  };
  const page = async () => {
    try {
      const [r] = await chrome.scripting.executeScript({ target: { tabId: s.tab.id }, func: grab });
      await put({ kind: 'html', ...r.result });
    } catch {
      setMsg(T('This page cannot be read.', 'Yeh page nahi padha ja sakta.'));
    }
  };
  const fill = async () => {
    const r = await say('fillTab', { tab: s.tab.id, url: s.tab.url });
    if (r?.ok) window.close();
    else setMsg(T('This page cannot be filled.', 'Yeh page nahi bhara ja sakta.'));
  };
  return (
    <div class="pop">
      <header>
        <img src="icons/48.png" width="26" height="26" alt="" />
        <b>Apply Saathi</b>
      </header>
      {s.site ? (
        <p class="note">
          {T(
            `${s.site} does not allow apps on its pages. Copy the text (Ctrl+C) or take a screenshot, then press the button below.`,
            `${s.site} apne page par apps allow nahi karta. Text copy karo (Ctrl+C) ya screenshot lo, phir neeche wala button dabao.`
          )}
        </p>
      ) : (
        s.web && (
          <div class="acts col">
            <Btn kind="pri" onClick={page}>
              {T('Add this page as a job', 'Yeh page job mein daalo')}
            </Btn>
            <Btn onClick={fill}>{T('Fill the form on this page', 'Is page ka form bharo')}</Btn>
          </div>
        )
      )}
      <div class="acts col">
        <Btn kind={s.site || !s.web ? 'pri' : ''} onClick={paste}>
          {T('Add what I copied', 'Jo copy kiya hai woh daalo')}
        </Btn>
      </div>
      {msg && <p class="note">{msg}</p>}
      <div class="acts col">
        <Btn onClick={() => open('send')}>
          {s.need
            ? T(`${s.need} waiting for your OK`, `${s.need} aapki OK ka wait`)
            : s.line
              ? T(`${s.line} in line`, `${s.line} line mein`)
              : T('Applications', 'Applications')}
        </Btn>
        <Btn onClick={() => open('today')}>{T('Open the app', 'App kholo')}</Btn>
      </div>
      {s.paused && <p class="note bad">{T('Everything is stopped.', 'Sab kuch ruka hua hai.')}</p>}
    </div>
  );
}
render(<Popup />, document.getElementById('app'));
