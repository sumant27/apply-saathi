// Runs only in a tab this app opened, or where the person pressed "Fill this form". It fills, marks and waits. It never presses Submit.
import { classify, savedAnswer, pickOption, askKey, THANKS } from '../core/form.js';
import { setLang } from '../core/i18n.js';
import { clean, sleep } from '../core/util.js';
import {
  walk,
  near,
  up,
  text,
  shown,
  ghost,
  labelOf,
  fileLabel,
  questionOf,
  optText,
  buttonSets,
  isOn,
  onlyOne,
  setVal,
  press,
  combo,
  chosen,
  giveFile,
  wrongType,
  mark
} from './page.js';
import { makePanel } from './panel.js';

(() => {
  if (window.__applySaathi) return window.__applySaathi.again();
  const say = (t, x = {}) => chrome.runtime.sendMessage({ t, ...x }).catch(() => null);
  const top = window === window.top;
  const OK = '#2c6e49',
    TODO = '#c77700',
    GROUP = '[role=group],fieldset';
  let data = null,
    timer = 0,
    busy = false,
    lastId = 0,
    pressed = false,
    hadThanks = false,
    codes = [];
  const seen = new Map(); // element -> what it asks and how far it is
  const panel = makePanel({
    top,
    say,
    data: () => data,
    goto: id => goto(id),
    refill: () => {
      forget();
      scan();
    },
    allowed: () => window.__applySaathi.again(),
    resume: () => {
      pressed = false;
      scan();
    }
  });
  const forget = () => {
    seen.clear();
    codes = [];
  };

  // --- what each field is and what goes into it ---
  const item = (el, type, label, c, need) => ({
    id: ++lastId,
    el,
    type,
    state: 'you',
    why: c.why || '',
    sensitive: !!c.sensitive,
    need: !!need,
    label: (clean(label) || clean(el.name) || '?')
      .replace(/\s*[*✱]\s*/g, ' ')
      .trim()
      .slice(0, 120)
  });
  const required = (el, label) => el.required || el.getAttribute('aria-required') === 'true' || /[*✱]/.test(label);
  const settle = (it, ok, why = 'pick', at = it.el) => {
    it.state = ok ? 'done' : 'you';
    it.why = ok ? '' : why;
    if (ok) mark(at, OK);
  };
  // Is this number box next to a country code we have already chosen?
  const together = (a, b) => {
    if (near(a, GROUP) && near(a, GROUP) === near(b, GROUP)) return true;
    for (let n = up(a), i = 0; n && i < 4; i++, n = up(n))
      if (n.contains(b)) return n.querySelectorAll('input,select,textarea').length <= 4;
    return false;
  };
  const phoneFor = (el, type) => {
    const ten = el.maxLength === 10 || /\{10\}/.test(el.pattern || '') || type === 'number';
    return ten || codes.some(c => together(c, el)) ? data.facts.phoneLocal : data.facts.phone;
  };

  async function field(el, type) {
    const list = el.getAttribute('role') === 'combobox' || el.getAttribute('role') === 'listbox',
      isCombo = list && el.tagName !== 'SELECT';
    const label = labelOf(el);
    const c = classify({
      label,
      name: el.name,
      id: el.id,
      type,
      auto: (el.getAttribute('autocomplete') || '').split(' ').pop(),
      placeholder: el.placeholder,
      long: el.tagName === 'TEXTAREA'
    });
    if (c.kind === 'skip') return;
    const it = item(el, type, label, c, required(el, label));
    seen.set(el, it);
    if (c.kind === 'login') return void (it.why = 'login');
    if (type === 'checkbox') {
      if (c.why !== 'terms') it.why = 'question';
      it.done = () => el.checked;
      return;
    }
    const now = () => {
      if (el.tagName === 'SELECT')
        return el.selectedIndex > 0 || (el.value && !/select|choose|--/i.test(el.options[0]?.text || ''))
          ? el.selectedOptions[0]?.text || el.value
          : '';
      return isCombo ? chosen(el) : el.isContentEditable ? text(el) : el.value;
    };
    it.value = now;
    it.done = () => !!clean(now());
    const inPhone = near(el, GROUP),
      code = c.key === 'phoneCode' || (c.key === 'country' && inPhone && /phone|mobile|tel/i.test(questionOf(inPhone)));
    // A country code box usually shows a default that is not the person's
    if (it.done() && !(code && isCombo)) return void (it.state = 'had');
    let v = c.kind === 'fact' ? (c.key === 'phone' ? phoneFor(el, type) : data.facts[c.key]) : '';
    if (!v) {
      const s = savedAnswer(label, data.answers, c.sensitive);
      if (s) [v, it.saved] = [s.a, true];
    }
    if (!v) return void (it.why ||= c.kind === 'fact' ? 'missing' : 'question');
    const tries = code ? [data.facts.phoneCountry, data.facts.phoneCode] : c.key === 'place' ? [data.facts.city || v] : [v];
    let ok = false;
    if (el.tagName === 'SELECT') {
      const names = [...el.options].map(o => o.text),
        k = tries.map(t => pickOption(names, t)).find(n => n >= 0) ?? -1;
      if (k >= 0) {
        el.selectedIndex = k;
        el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        ok = true;
      }
    } else if (isCombo) ok = await combo(el, tries);
    else if (el.isContentEditable) {
      el.focus();
      document.execCommand('insertText', false, v);
      ok = !!text(el);
    } else if (type !== 'date' && !(el.maxLength > 0 && v.length > el.maxLength)) {
      setVal(el, type === 'number' ? v.replace(/[^\d.]/g, '') : v);
      ok = !!el.value;
    }
    if (ok && code) codes.push(el);
    settle(it, ok);
  }
  function file(el) {
    const label = fileLabel(el),
      c = classify({ label, name: el.name, id: el.id, type: 'file' });
    if (c.kind === 'skip') return;
    const it = item(el, 'file', label, c, required(el, label));
    it.done = () => el.files.length > 0;
    seen.set(el, it);
    if (el.files.length) return void (it.state = 'had');
    const f = c.kind === 'file' && data[c.key];
    if (c.kind !== 'file') return;
    if (!f || wrongType(el, f)) return void (it.why = 'file');
    it.file = f.name;
    settle(it, giveFile(el, f), 'file');
  }
  // One question with several answers to choose from: radios, tick boxes, or Yes and No as buttons
  function choices(box, list, { many = false, buttons = false } = {}) {
    const label = questionOf(box),
      c = classify({ label, type: many ? 'set' : 'radio' });
    const it = item(list[0], many ? 'set' : 'radio', label, c, required(box, label) || list.some(x => required(x, '')));
    list.forEach(x => seen.set(x, it));
    // Yes/No buttons keep their value in a hidden box; it is the same question
    if (buttons) box.querySelectorAll('input').forEach(x => seen.set(x, it));
    it.list = list;
    const on = () => (buttons ? (onlyOne(list) ? list.filter(isOn) : []) : list.filter(isOn));
    it.done = () => !!it.choice || on().length > 0;
    it.value = () => it.choice || on().map(optText).join(' | ');
    if (c.kind === 'skip') return void seen.forEach((v, k) => v === it && seen.delete(k));
    if (it.done()) return void (it.state = 'had');
    const s = savedAnswer(it.label, data.answers, c.sensitive),
      v = s?.a || (c.kind === 'fact' && !many ? data.facts[c.key] : '');
    const names = list.map(optText),
      want = (many ? String(v || '').split(' | ') : [v]).map(x => pickOption(names, x)).filter(n => n >= 0);
    if (!want.length) return void (it.why ||= 'question');
    for (const n of want) {
      if (list[n] instanceof HTMLInputElement) list[n].click();
      else press(list[n]);
      if (buttons) it.choice = names[n];
    }
    it.saved = !!s;
    settle(it, it.done(), 'question', list[want[0]]);
  }
  const holds = (box, list) =>
    list.every(x => {
      for (let n = x; n; n = up(n)) if (n === box) return true;
      return false;
    });
  const boxOf = list => {
    let n = up(list[0]);
    while (n && !holds(n, list)) n = up(n);
    return n || up(list[0]);
  };

  async function scan() {
    if (busy || !data?.facts || pressed) return;
    busy = true;
    let captcha = false;
    try {
      const els = [...walk(document, panel.host())],
        fresh = f => els.filter(e => !seen.has(e) && f(e));
      for (const e of els)
        if (
          e.tagName === 'IFRAME' &&
          /recaptcha|hcaptcha|turnstile|arkoselabs|funcaptcha/i.test(e.src || '') &&
          !/size=invisible/.test(e.src) &&
          shown(e)
        )
          captcha = true;
      // questions answered by pressing one of several things
      for (const [box, list] of buttonSets(fresh(e => e.matches('button,[role=button]')))) choices(box, list, { buttons: true });
      const groups = new Map(),
        put = (k, e) => groups.set(k, [...(groups.get(k) || []), e]);
      for (const e of fresh(e => e.matches('[role=radio]:not(input)') && shown(e)))
        put(near(e, '[role=radiogroup]') || up(up(e)), e);
      for (const [box, list] of groups) choices(box, list);
      const named = new Map(),
        add = (k, e) => named.set(k, [...(named.get(k) || []), e]);
      const visible = e => shown(e) || shown(up(e) || e);
      for (const e of fresh(e => e.matches('input[type=radio]') && !e.disabled && visible(e))) add(`r:${e.name || e.id}`, e);
      for (const list of named.values()) choices(near(list[0], '[role=radiogroup]') || boxOf(list), list);
      const ticks = new Map();
      for (const e of fresh(
        e =>
          (e.matches('input[type=checkbox]') && !e.disabled && visible(e)) ||
          (e.matches('[role=checkbox]:not(input)') && shown(e))
      )) {
        const k = near(e, `${GROUP},[role=list]`) || (e.name ? `n:${e.name}` : e);
        ticks.set(k, [...(ticks.get(k) || []), e]);
      }
      for (const list of ticks.values()) {
        const own = classify({ label: labelOf(list[0]), type: 'checkbox' }).why === 'terms';
        if (list.length > 1 && !own) choices(boxOf(list), list, { many: true });
        else for (const e of list) if (e instanceof HTMLInputElement) await field(e, 'checkbox');
      }
      // everything that is typed, chosen from a list or attached
      for (const el of els) {
        if (seen.has(el) || !el.isConnected || el.disabled || el.readOnly) continue;
        const role = el.getAttribute('role'),
          input = el instanceof HTMLInputElement;
        const type = input ? el.type : el.tagName.toLowerCase();
        if (type === 'file') {
          file(el);
          continue;
        }
        if (role === 'button' && /^(add file|फ़ाइल जोड़ें)$/i.test(text(el)) && shown(el)) {
          addFile(el);
          continue;
        }
        const typed =
          input ||
          type === 'textarea' ||
          type === 'select' ||
          role === 'combobox' ||
          (role === 'listbox' && el.hasAttribute('aria-expanded')) ||
          (el.isContentEditable && el.getAttribute('contenteditable') === 'true');
        if (
          !typed ||
          ['hidden', 'submit', 'button', 'reset', 'image', 'search', 'range', 'color', 'radio', 'checkbox'].includes(type)
        )
          continue;
        if (role === 'combobox' && !input && el.querySelector('input')) continue;
        if (!shown(el) || (input && ghost(el))) continue;
        await field(el, type);
      }
    } finally {
      busy = false;
    }
    report(captcha);
  }
  // Google Forms opens its own window for files, so the person adds the CV there
  function addFile(el) {
    const it = item(el, 'button', questionOf(up(el)), { why: 'file' }, /[*✱]/.test(text(near(el, '[role=listitem]'))));
    it.done = () => /\.(pdf|docx?|jpe?g|png)\b/i.test(text(near(el, '[role=listitem]')));
    seen.set(el, it);
  }

  // --- telling the panel ---
  const live = it => (it.state === 'you' && it.done?.() ? 'byYou' : it.state);
  const items = () => [...new Set(seen.values())];
  function report(captcha = false) {
    const l = items()
      .filter(i => i.el.isConnected)
      .sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1));
    for (const i of l) {
      if (live(i) === 'you' && (i.need || i.why === 'sensitive')) mark(i.el, TODO);
      else if (live(i) === 'byYou') mark(i.el, '');
    }
    const r = {
      n: l.length,
      captcha,
      login: l.some(i => i.why === 'login'),
      items: l.map(i => ({
        id: i.id,
        label: i.label,
        s: live(i),
        why: i.why,
        need: i.need,
        saved: !!i.saved,
        file: i.file || '',
        own: i.type === 'file'
      })),
      form: l.some(i => i.type === 'file') || l.filter(i => i.type !== 'checkbox').length >= 2
    };
    if (r.n || top) say('form:report', { r });
  }
  const later = (ms = 500) => {
    clearTimeout(timer);
    timer = setTimeout(scan, ms);
  };
  const goto = id => {
    const it = items().find(x => x.id === id);
    if (!it) return;
    it.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setTimeout(() => it.el.focus?.({ preventScroll: true }), 350);
  };

  // --- the person presses a button on the page ---
  const SUBMIT =
    /^(submit|send)( (my |your )?application| now| form)?$|submit application|^apply( now)?$|send application|complete application|^finish|जमा|सबमिट/i;
  const STEP =
    /^(next|continue|save|proceed|review|back|previous|upload|attach|add|remove|edit|close|cancel|start over|आगे|अगला|suivant)\b/i;
  const answers = () =>
    items()
      .filter(
        i => live(i) === 'byYou' && i.why !== 'terms' && !['file', 'button', 'checkbox'].includes(i.type) && i.label.length > 3
      )
      .map(i => ({
        k: askKey(i.label),
        q: i.label,
        a: String(i.value?.() ?? i.el.value ?? '').slice(0, 1200),
        sensitive: i.sensitive
      }))
      .filter(x => x.a && x.k);
  function onPress(e) {
    if (!e.isTrusted) return;
    const b =
      e.type === 'submit'
        ? e.submitter || e.target
        : e.composedPath().find(x => x instanceof Element && x.matches?.('button,input[type=submit],[role=button]'));
    if (!b) return;
    const set = seen.get(b);
    if (set?.list) {
      set.choice = optText(b);
      return later(300);
    }
    const t = text(b) || b.value || '',
      form = seen.size > 1;
    if (!form) return;
    // A step of a longer form is not a submission, but its answers are worth keeping
    if (STEP.test(t)) {
      const list = answers();
      if (list.length) say('form:keep', { list });
      return later(900);
    }
    if (e.type !== 'submit' && !SUBMIT.test(t) && !(b.type === 'submit' && /submit|apply|send/i.test(t))) return;
    if (pressed) return;
    pressed = true;
    hadThanks = THANKS.test(pageText());
    say('form:pressed', { list: answers() });
    watchThanks();
  }
  const pageText = () => {
    let s = document.body?.innerText || '';
    for (const e of walk(document, panel.host()))
      if (e.shadowRoot) for (const c of e.shadowRoot.children) s += ` ${c.innerText || ''}`;
    return s;
  };
  const thanks = async (t, m) => {
    await say('form:thanks', { text: clean(t.slice(Math.max(0, m.index - 20), m.index + 200)) });
    panel.done();
    if (!top) say('form:report', { r: { done: true } });
  };
  async function watchThanks() {
    for (let i = 0; i < 60 && pressed; i++) {
      await sleep(700);
      const t = pageText(),
        m = THANKS.exec(t),
        gone = ![...seen.keys()].some(e => e.isConnected && shown(e));
      if (m && (!hadThanks || gone)) return thanks(t, m);
      if (i === 11) top ? panel.ask() : say('form:report', { r: { ask: true } });
    }
    pressed = false;
  }

  chrome.runtime.onMessage.addListener(m => {
    if (m.t === 'form:show' && top) panel.show(m.frame, m.r);
    if (m.t === 'form:goto') goto(m.id);
    if (m.t === 'form:attach') {
      const it = items().find(x => x.id === m.id);
      if (it?.type !== 'file') return;
      it.file = m.file.name;
      settle(it, giveFile(it.el, m.file), 'file');
      report();
    }
  });
  let watching = false;
  const watchPage = () => {
    if (watching) return;
    watching = true;
    new MutationObserver(ms => {
      if (ms.some(x => [...x.addedNodes].some(n => n.nodeType === 1 && n !== panel.host()))) later(600);
    }).observe(document.documentElement, { childList: true, subtree: true });
  };
  async function begin() {
    const d = await say('form:data');
    if (!d || d.error) return false;
    data = d;
    setLang(d.lang);
    return true;
  }
  async function start() {
    if (!(await begin())) return;
    if (data.phase === 'done') return;
    if (data.phase === 'pressed') {
      pressed = true;
      const t = pageText(),
        m = THANKS.exec(t);
      if (m) return thanks(t, m);
      if (top) panel.ask();
      return watchThanks();
    }
    document.addEventListener('click', onPress, true);
    document.addEventListener('submit', onPress, true);
    document.addEventListener(
      'input',
      e => {
        if (!e.isTrusted) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          report();
          scan();
        }, 700);
      },
      true
    );
    document.addEventListener('change', e => e.isTrusted && later(400), true);
    panel.draw();
    if (data.ask) return;
    await scan();
    watchPage();
  }
  window.__applySaathi = {
    again: async () => {
      if (!(await begin())) return;
      if (pressed && data.phase !== 'open') return;
      pressed = false;
      forget();
      panel.clear();
      panel.draw();
      if (data.phase === 'open' && data.facts) {
        await scan();
        watchPage();
      }
    }
  };
  start();
})();
