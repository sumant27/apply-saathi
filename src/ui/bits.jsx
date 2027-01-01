import { useEffect, useRef, useState, useCallback } from 'preact/hooks';
import { createContext } from 'preact';
import { T } from '../core/i18n.js';
import { PHONE } from '../core/where.js';
import { W } from './words.js';
export const Ctx = createContext(null);
export const go = h => {
  location.hash = h;
};
export const Btn = ({ kind = '', busy, children, ...p }) => (
  <button type="button" class={`btn ${kind}`} disabled={busy || p.disabled} aria-busy={busy || undefined} {...p}>
    {busy ? T('Wait\u2026', 'Ruko\u2026') : children}
  </button>
);
export const Field = ({ label, hint, children, wide, error }) => (
  <label class={`field ${wide ? 'wide' : ''}`}>
    <span>{label}</span>
    {children}
    {error ? <em class="bad">{error}</em> : hint && <em>{hint}</em>}
  </label>
);
// Same look as Field, for a row that holds more than one control
export const Group = ({ label, hint, children, wide }) => (
  <div class={`field ${wide ? 'wide' : ''}`} role="group" aria-label={label}>
    <span>{label}</span>
    {children}
    {hint && <em>{hint}</em>}
  </div>
);
// Text boxes keep their own draft while typing and hand it on after a short pause
export function Text({ value, onChange, area, rows = 3, wait = 350, ...p }) {
  const [v, set] = useState(value ?? ''),
    t = useRef(0),
    last = useRef(value ?? ''),
    cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    if ((value ?? '') !== last.current) {
      last.current = value ?? '';
      set(value ?? '');
    }
  }, [value]);
  const flush = x => {
    clearTimeout(t.current);
    if (x !== last.current) {
      last.current = x;
      cb.current(x);
    }
  };
  const on = e => {
    const x = e.currentTarget.value;
    set(x);
    clearTimeout(t.current);
    t.current = setTimeout(() => flush(x), wait);
  };
  const q = { value: v, onInput: on, onBlur: e => flush(e.currentTarget.value), ...p };
  return area ? <textarea rows={rows} {...q} /> : <input type="text" {...q} />;
}
export function useAsync() {
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState(null);
  const live = useRef(true);
  useEffect(
    () => () => {
      live.current = false;
    },
    []
  );
  const run = useCallback(async f => {
    setBusy(true);
    setErr(null);
    try {
      return await f();
    } catch (e) {
      console.warn('[apply-saathi]', e.code || e.message, e.detail || '');
      if (live.current) setErr(e);
      return undefined;
    } finally {
      if (live.current) setBusy(false);
    }
  }, []);
  return { busy, err, run, setErr };
}
export const Err = ({ e }) =>
  e ? (
    <p class="note bad" role="alert">
      {W.err(e)}
    </p>
  ) : null;
export function Dialog({ title, onClose, children, wide, actions }) {
  const r = useRef();
  useEffect(() => {
    const d = r.current;
    if (!d.open) d.showModal();
    return () => d.open && d.close();
  }, []);
  return (
    <dialog
      ref={r}
      class={wide ? 'wide' : ''}
      onCancel={e => {
        e.preventDefault();
        onClose();
      }}
      onClick={e => e.target === r.current && onClose()}
    >
      <div class="dlg">
        <header>
          <h2>{title}</h2>
          <button class="x" type="button" aria-label={T('Close', 'Band karo')} onClick={onClose}>
            ×
          </button>
        </header>
        <div class="dlgbody">{children}</div>
        {actions && <footer>{actions}</footer>}
      </div>
    </dialog>
  );
}
const MARK = {
  needOk: 'wait',
  action: 'wait',
  unknown: 'wait',
  failed: 'bad',
  queued: 'go',
  sending: 'go',
  sent: 'ok',
  submitted: 'ok',
  confirmed: 'ok',
  formOpen: 'go',
  cancelled: 'off',
  draft: 'off'
};
// The postmark: where this application has reached, and when
export const Postmark = ({ a }) => {
  const at = a.sentAt || a.submittedAt || a.hist?.[a.hist.length - 1]?.at;
  const d = at && new Date(at);
  return (
    <div class={`mark ${MARK[a.state]}`}>
      <svg viewBox="0 0 92 92" aria-hidden="true">
        <circle cx="46" cy="46" r="43" />
        <circle cx="46" cy="46" r="30" />
      </svg>
      <b>
        {a.route !== 'email' && a.state === 'needOk'
          ? a.route === 'form'
            ? T('Form ready', 'Form taiyaar')
            : T('Ready', 'Taiyaar')
          : a.route === 'email' && a.state === 'submitted'
            ? T('You sent it', 'Aapne bheja')
            : W.state(a.state)}
      </b>
      {d && <small>{d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</small>}
    </div>
  );
};
export const Tag = ({ kind = '', children, ...p }) => (
  <span class={`tag ${kind}`} {...p}>
    {children}
  </span>
);
export const Check = ({ label, hint, ...p }) => (
  <label class="check">
    <input type="checkbox" {...p} />
    <span>
      {label}
      {hint && <em>{hint}</em>}
    </span>
  </label>
);
export const Empty = ({ title, children }) => (
  <div class="empty">
    {title && <h3>{title}</h3>}
    {children}
  </div>
);
// Reorder by dragging, or with the arrow buttons
export function Sorter({ items, onMove, render, label }) {
  const [from, setFrom] = useState(-1),
    [over, setOver] = useState(-1);
  const mv = (a, b) => {
    if (b < 0 || b >= items.length || a === b) return;
    const x = [...items];
    x.splice(b, 0, x.splice(a, 1)[0]);
    onMove(x);
  };
  return (
    <ol class="sorter">
      {items.map((it, i) => (
        <li
          key={it.id ?? it}
          draggable
          onDragStart={e => {
            setFrom(i);
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(i));
          }}
          onDragOver={e => {
            if (from >= 0) {
              e.preventDefault();
              setOver(i);
            }
          }}
          onDrop={e => {
            e.preventDefault();
            mv(from, i);
            setFrom(-1);
            setOver(-1);
          }}
          onDragEnd={() => {
            setFrom(-1);
            setOver(-1);
          }}
          class={over === i && from !== i ? 'over' : ''}
        >
          <span class="grip" aria-hidden="true">
            ⠿
          </span>
          <div class="grow">{render(it, i)}</div>
          <button
            type="button"
            class="ic"
            disabled={!i}
            aria-label={`${T('Move up', 'Upar karo')}: ${label(it)}`}
            onClick={() => mv(i, i - 1)}
          >
            ↑
          </button>
          <button
            type="button"
            class="ic"
            disabled={i === items.length - 1}
            aria-label={`${T('Move down', 'Neeche karo')}: ${label(it)}`}
            onClick={() => mv(i, i + 1)}
          >
            ↓
          </button>
        </li>
      ))}
    </ol>
  );
}
const asFile = (blob, name) => new File([blob], name, { type: blob.type });
// Hands a finished PDF to WhatsApp, Gmail or any other app on the phone
export const canShare =
  PHONE &&
  (() => {
    try {
      return !!navigator.canShare?.({ files: [new File(['x'], 'cv.pdf', { type: 'application/pdf' })] });
    } catch {
      return false;
    }
  })();
export async function share(files, more = {}) {
  try {
    await navigator.share({ ...(files.length ? { files: files.map(f => asFile(f.blob, f.name)) } : {}), ...more });
    return true;
  } catch (e) {
    if (e.name === 'AbortError') return false;
    // The phone allows this only right after a tap, and making the files took too long
    throw e.name === 'NotAllowedError' ? Object.assign(new Error('tap'), { code: 'tapAgain' }) : e;
  }
}
export const saveBlob = (blob, name) => {
  // An iPhone home-screen app cannot download, its share sheet has "Save to Files"
  if (PHONE && navigator.standalone === true && navigator.canShare?.({ files: [asFile(blob, name)] }))
    return void share([{ blob, name }]).catch(() => {});
  const u = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 30000);
};
export const say = (t, x = {}) => chrome.runtime.sendMessage({ t, ...x });
// Looks at every chosen company now. Without internet it says so instead of "nothing new".
export const lookNow = async () => {
  const r = await say('watchNow');
  if (r?.offline || r?.error) throw Object.assign(new Error('look'), { code: r.offline ? 'offline' : r.error });
  return r;
};
export const when = ms => {
  const d = new Date(ms),
    n = new Date();
  const hm = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true });
  const day = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(n).setHours(0, 0, 0, 0)) / 864e5);
  return day === 0
    ? T(`today ${hm}`, `aaj ${hm}`)
    : day === 1
      ? T(`tomorrow ${hm}`, `kal ${hm}`)
      : `${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} ${hm}`;
};
export const since = iso => {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return isNaN(d)
    ? ''
    : d <= 0
      ? T('today', 'aaj')
      : d === 1
        ? T('yesterday', 'kal')
        : d < 45
          ? T(`${d} days ago`, `${d} din pehle`)
          : d < 365
            ? T(`${Math.round(d / 30)} months ago`, `${Math.round(d / 30)} mahine pehle`)
            : T('over a year ago', 'ek saal se purani');
};
export const askWeb = () => chrome.permissions.request({ origins: ['https://*/*', 'http://*/*'] });
export const hasWeb = async () => PHONE || chrome.permissions.contains({ origins: ['https://*/*'] });
