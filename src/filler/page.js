// Reading a page's form the way a person sees it, and typing into it the way a person would.
// Works across open shadow roots, because several application systems build their fields from web components.
import { pickOption } from '../core/form.js';
import { clean, sleep, unb64 } from '../core/util.js';

export const text = n => clean((n?.innerText ?? n?.textContent ?? '').replace(/\s+/g, ' '));
export const up = n => n.parentElement || n.getRootNode?.()?.host || null;
export const near = (el, sel) => {
  for (let n = el; n; n = up(n)) if (n.matches?.(sel)) return n;
  return null;
};
const inside = (box, el) => {
  for (let n = el; n; n = up(n)) if (n === box) return true;
  return false;
};
const byId = (el, id) => el.getRootNode().getElementById?.(id) || document.getElementById(id);
export function* walk(root, skip) {
  for (const el of root.querySelectorAll('*')) {
    if (el === skip) continue;
    yield el;
    if (el.shadowRoot) yield* walk(el.shadowRoot, skip);
  }
}
export const all = (sel, root = document) => [...walk(root)].filter(e => e.matches(sel));
// Visible words of a part of the page, including those inside web components
function words(n, max = 500) {
  let s = '';
  const go = x => {
    if (s.length > max) return;
    if (x.nodeType === 3) s += x.data;
    else if (x.nodeType === 11 || (x.nodeType === 1 && !/^(script|style|noscript|template|svg|option)$/i.test(x.nodeName))) {
      if (x.shadowRoot) go(x.shadowRoot);
      x.childNodes.forEach(go);
      s += ' ';
    }
  };
  go(n);
  return clean(s.replace(/\s+/g, ' '));
}
export const shown = el => {
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  const s = getComputedStyle(el);
  return s.visibility !== 'hidden' && s.display !== 'none' && !near(el, '[aria-hidden=true]');
};
// Some list widgets keep an invisible text box only for their own checks
export const ghost = el => {
  if (el.tabIndex >= 0 || el.getAttribute('role') === 'combobox') return false;
  const s = getComputedStyle(el);
  return s.opacity === '0' || s.pointerEvents === 'none';
};

const GENERIC = /^(attach|upload|browse|choose (a )?files?|select (a )?files?|drop|drag|enter manually|no file|add file)/i;
const idText = (el, ids) =>
  clean(
    ids
      .split(/\s+/)
      .map(i => text(byId(el, i)))
      .join(' ')
  );
export function labelOf(el) {
  const ids = el.getAttribute('aria-labelledby');
  const t0 = ids && idText(el, ids);
  if (t0 && !GENERIC.test(t0)) return t0;
  if (el.labels?.length) {
    const t = text(el.labels[0]);
    if (t && !GENERIC.test(t)) return t;
  }
  const al = clean(el.getAttribute('aria-label'));
  if (al && al.length > 2 && !GENERIC.test(al)) return al;
  let n = el;
  for (let i = 0; i < 6 && up(n); i++) {
    for (let p = n.previousElementSibling; p; p = p.previousElementSibling) {
      const plain = /^(LABEL|LEGEND|SPAN|P|DIV|STRONG|B|H[2-6]|TD|TH|DT)$/.test(p.tagName) || p.tagName.includes('-');
      if (!plain || p.querySelector('input,select,textarea,button')) continue;
      const t = p.tagName.includes('-') ? words(p, 260) : text(p);
      if (t && t.length < 220 && !GENERIC.test(t)) return t;
    }
    n = up(n);
    if (!n.querySelectorAll) break;
    const own = [...n.querySelectorAll('label,legend,[class*=label i]')].find(
      x => !x.contains(el) && text(x) && text(x).length < 220 && !GENERIC.test(text(x))
    );
    if (own && n.querySelectorAll('input:not([type=hidden]),select,textarea').length <= 2) return text(own);
  }
  return clean(el.placeholder) || '';
}
// A file box is often far from its heading. The closest words that say what belongs there decide.
export function fileLabel(el) {
  const own = labelOf(el),
    says =
      /resume|résumé|\bcv\b|curriculum|cover|letter|photo|image|picture|certificate|degree|transcript|portfolio|aadhaar|document/i;
  if (says.test(own)) return own;
  for (let n = up(el), i = 0; n && i < 10; i++, n = up(n)) {
    const t = words(n, 420);
    if (t.length > 400) break;
    if (/auto-? ?(fill|complete)/i.test(t)) return t.slice(0, 200);
    if (says.test(t)) return /cover/i.test(t) && /resume|\bcv\b/i.test(t) ? own : t.slice(0, 200);
  }
  return own;
}
// The question above a set of choices
export function questionOf(box) {
  const own =
    (box.getAttribute('aria-labelledby') && idText(box, box.getAttribute('aria-labelledby'))) ||
    text(box.querySelector?.('legend')) ||
    clean(box.getAttribute('aria-label'));
  if (own) return own;
  for (let n = box, i = 0; n && i < 5; i++, n = up(n)) {
    if (i && n.matches('fieldset,[role=group],[role=radiogroup],[role=listitem]')) {
      const g = n.getAttribute('aria-labelledby'),
        t = (g && idText(n, g)) || text(n.querySelector('legend,[role=heading]')) || clean(n.getAttribute('aria-label'));
      if (t) return t;
    }
    const before = [];
    for (let p = n.previousElementSibling; p; p = p.previousElementSibling) {
      const t = text(p);
      if (t && t.length < 260 && !p.querySelector('input,select,textarea,button')) before.push([p, t]);
    }
    // A hint line can stand between the question and its answers, so the one that reads like a question wins
    const q = before.find(([p, t]) => /^(LABEL|LEGEND|H[2-6])$/.test(p.tagName) || /[?*✱]\s*$/.test(t)) || before[0];
    if (q) return q[1];
    const l =
      up(n) &&
      [...(up(n).querySelectorAll?.('label,legend,[class*=label i],[class*=question i]') || [])].find(
        x => !x.contains(box) && !x.querySelector('input') && !inside(box, x) && text(x).length > 3
      );
    if (l) return text(l);
  }
  return '';
}
export const optText = el =>
  text(el.labels?.[0]) ||
  clean(el.getAttribute?.('aria-label')) ||
  clean(el.getAttribute?.('data-value')) ||
  text(el) ||
  text(el.nextElementSibling) ||
  el.value ||
  '';

// --- sets of choices: radio buttons, custom radios, Yes/No buttons, tick boxes ---
const YESNO =
  /^(yes|no|haan|nahi|n\/?a|not applicable|maybe|prefer not to (say|answer|disclose)|i don.?t (know|wish to answer)|male|female|other|हाँ|हां|नहीं|oui|non)$/i;
const lit = b =>
  ['aria-pressed', 'aria-checked', 'aria-selected'].some(a => b.getAttribute(a) === 'true') ||
  /^(on|checked|active)$/.test(b.dataset?.state || '') ||
  /(^|[\s_-])(active|selected|checked)([\s_-]|$)/i.test(b.getAttribute('class') || '');
// Buttons named Yes and No standing side by side are one question
export function buttonSets(els) {
  const sets = new Map();
  for (const b of els)
    if (b.matches('button,[role=button]') && YESNO.test(text(b)) && shown(b)) sets.set(up(b), [...(sets.get(up(b)) || []), b]);
  return [...sets].filter(([box, l]) => l.length > 1 && l.length <= 6 && !box.matches('[role=dialog] *,dialog *'));
}
export const isOn = el => (el instanceof HTMLInputElement ? el.checked : lit(el));
export const onlyOne = list => list.filter(isOn).length === 1;

// --- typing and choosing ---
export const setVal = (el, v) => {
  const P = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  el.focus?.({ preventScroll: true });
  Object.getOwnPropertyDescriptor(P.prototype, 'value').set.call(el, v);
  el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: v, inputType: 'insertText' }));
  el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
};
export const press = el => {
  for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'])
    el.dispatchEvent(
      new (t.startsWith('p') ? PointerEvent : MouseEvent)(t, {
        bubbles: true,
        composed: true,
        cancelable: true,
        button: 0,
        view: window
      })
    );
};
// A list that opens when pressed. Tries each wording in turn and closes the list again if none fits.
export async function combo(el, tries) {
  const inp = el.matches('input') ? el : el.querySelector('input');
  const had = new Set(all('[role=option]').filter(shown));
  for (const v of tries.filter(Boolean)) {
    press(el);
    el.focus({ preventScroll: true });
    if (inp) setVal(inp, v);
    for (let i = 0; i < (inp ? 14 : 6); i++) {
      await sleep(150);
      const o = all('[role=option]').filter(x => shown(x) && (!had.has(x) || inside(el, x))),
        k = pickOption(o.map(text), v);
      if (k >= 0) {
        press(o[k]);
        await sleep(120);
        return true;
      }
    }
    if (inp) setVal(inp, '');
  }
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
  el.blur?.();
  return false;
}
// What a list currently shows
export const chosen = el => {
  if (el.getAttribute('role') === 'listbox') {
    const o = [...el.querySelectorAll('[role=option][aria-selected=true]')].find(x => x.getAttribute('data-value') !== '');
    return o ? text(o) || o.getAttribute('data-value') : '';
  }
  return (
    clean(el.value) ||
    text(near(el, '[class*=control]')?.querySelector('[class*=singleValue i],[class*=single-value i]')) ||
    (el.dataset?.value ?? '')
  );
};
export function giveFile(el, f) {
  const dt = new DataTransfer();
  dt.items.add(new File([unb64(f.data)], f.name, { type: f.type }));
  el.files = dt.files;
  el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  return el.files.length === 1;
}
export const wrongType = (el, f) => {
  const a = (el.accept || '').toLowerCase();
  return (
    !!a &&
    !a.split(',').some(x => {
      x = x.trim();
      return x && (f.name.toLowerCase().endsWith(x) || x === f.type || x === 'application/*' || x === '*/*');
    })
  );
};
export const mark = (el, c) => {
  const b = /^(file|radio|checkbox)$/.test(el.type || '')
    ? up(el) || el
    : el.getAttribute('role') === 'combobox'
      ? near(el, '[class*=control]') || el
      : el;
  if (!b?.style) return;
  b.style.outline = c ? `2px solid ${c}` : '';
  b.style.outlineOffset = '2px';
};
