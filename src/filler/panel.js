// The small window in the corner of a form: what was filled, what is left, and what happened after Submit. Only in the top page.
import { T } from '../core/i18n.js';
import { unb64 } from '../core/util.js';
import { CSS } from './panel.css.js';

// on: { top, say, data(), goto(id), refill(), allowed(), resume() }
export function makePanel(on) {
  let panel = null;
  const reports = new Map();
  const keep = f => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([unb64(f.data)], { type: f.type }));
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  };
  const W = {
    question: ['Your answer', 'Aapka jawab'],
    sensitive: ['Private question, only you answer', 'Niji sawaal, sirf aap bharo'],
    missing: ['Not in your profile', 'Profile mein nahi hai'],
    file: ['Choose a file', 'File aap lagao'],
    terms: ['Read and tick yourself', 'Padh kar khud tick karo'],
    pick: ['Choose from the list', 'List mein se chuno'],
    login: ['Sign in yourself', 'Login aap karo']
  };
  function build() {
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647';
    const root = host.attachShadow({ mode: __TEST__ ? 'open' : 'closed' });
    const st = document.createElement('style');
    st.textContent = CSS;
    root.append(st);
    const box = document.createElement('section');
    box.setAttribute('aria-label', 'Apply Saathi');
    root.append(box);
    document.documentElement.append(host);
    return { host, box, root };
  }
  const el = (t, a = {}, ...c) => {
    const n = document.createElement(t);
    for (const k in a)
      k.startsWith('on') ? n.addEventListener(k.slice(2), a[k]) : a[k] !== false && a[k] != null && n.setAttribute(k, a[k]);
    n.append(...c.filter(x => x != null && x !== false));
    return n;
  };
  let small = false,
    mode = 'fill',
    rem = true,
    remS = false;
  function draw() {
    const data = on.data();
    if (!on.top || !data) return;
    panel ||= build();
    const all = [...reports.values()],
      items = all.flatMap(r => (r.items || []).map(i => ({ ...i, frame: r.frame })));
    const done = items.filter(i => i.s === 'done').length,
      you = items.filter(
        i =>
          i.s === 'you' &&
          (i.need || ['sensitive', 'file', 'login', 'missing', 'pick'].includes(i.why) || (!i.need && i.why === 'question'))
      );
    const first = i => i.need || (i.why === 'file' && i.own && data.docs?.length > 0),
      must = you.filter(first),
      opt = you.filter(i => !first(i));
    const form = all.some(r => r.form),
      cap = all.some(r => r.captcha),
      log = all.some(r => r.login);
    const b = panel.box;
    b.className = small ? 'small' : '';
    const kids = [];
    kids.push(
      el(
        'header',
        {},
        el(
          'strong',
          {},
          data.app ? `${data.app.title || 'Form'}${data.app.company ? `, ${data.app.company}` : ''}` : 'Apply Saathi'
        ),
        el(
          'button',
          {
            class: 'x',
            'aria-label': small ? T('Open', 'Kholo') : T('Shrink', 'Chhota karo'),
            onclick: () => {
              small = !small;
              draw();
            }
          },
          small ? '+' : '\u2013'
        )
      )
    );
    if (!small && mode === 'fill' && data.ask) {
      kids.push(
        el(
          'p',
          { class: 'warn' },
          T(
            `This page is on ${data.ask}, not on the site you chose. Fill your name, phone and CV here?`,
            `Yeh page ${data.ask} par hai, us site par nahi jo aapne chuni thi. Yahan naam, phone aur CV bharun?`
          )
        ),
        el(
          'div',
          { class: 'acts' },
          el(
            'button',
            {
              class: 'pri',
              onclick: async () => {
                await on.say('form:allow');
                on.allowed();
              }
            },
            T('Yes, fill here', 'Haan, yahan bharo')
          ),
          el('button', { onclick: () => finish(false) }, T('No, leave it', 'Nahi, chhodo'))
        )
      );
      b.replaceChildren(...kids);
      return;
    }
    if (!small && mode === 'fill') {
      if (log)
        kids.push(
          el(
            'p',
            { class: 'warn' },
            T(
              'This site wants an account. Sign in or sign up yourself; I never touch passwords. I fill the form after that.',
              'Yeh site account maangti hai. Login ya sign-up aap karo, main password ko haath nahi lagata. Uske baad form main bharunga.'
            )
          )
        );
      else if (!form)
        kids.push(
          el(
            'p',
            {},
            T(
              'No form here yet. Press Apply on the page and I will fill what opens.',
              'Abhi yahan form nahi hai. Page par Apply dabao, jo form khulega main bhar dunga.'
            )
          )
        );
      else
        kids.push(
          el(
            'p',
            { class: 'sum' },
            T(
              `${done} filled. ${must.length ? `${must.length} left for you.` : 'Read it once, then press Next or Submit on the page.'}`,
              `${done} bhar diye. ${must.length ? `${must.length} aapke liye bache.` : 'Ek baar padh lo, phir page ka Next ya Submit dabao.'}`
            )
          )
        );
      if (cap)
        kids.push(
          el(
            'p',
            { class: 'warn' },
            T('There is an "I am not a robot" check. That one is yours.', '"I am not a robot" wala check aapko karna hai.')
          )
        );
      if (must.length) {
        kids.push(el('ul', {}, ...must.slice(0, 12).map(row)));
        if (must.length > 12)
          kids.push(
            el('p', { class: 'soft' }, T(`and ${must.length - 12} more on the page`, `aur ${must.length - 12} page par hain`))
          );
      }
      if (opt.length)
        kids.push(
          el(
            'details',
            {},
            el('summary', {}, T(`${opt.length} optional`, `${opt.length} zaroori nahi`)),
            el('ul', {}, ...opt.slice(0, 14).map(row))
          )
        );
      if (form && you.length)
        kids.push(
          el(
            'label',
            { class: 'chk' },
            el('input', {
              type: 'checkbox',
              ...(rem ? { checked: '' } : {}),
              onchange: e => {
                rem = e.target.checked;
                on.say('form:pref', { rem, remS });
              }
            }),
            T('Remember my answers for next time', 'Mere jawab agli baar ke liye yaad rakho')
          )
        );
      if (items.some(i => i.why === 'sensitive'))
        kids.push(
          el(
            'label',
            { class: 'chk' },
            el('input', {
              type: 'checkbox',
              ...(remS ? { checked: '' } : {}),
              onchange: e => {
                remS = e.target.checked;
                on.say('form:pref', { rem, remS });
              }
            }),
            T('Remember private ones too (pay, visa)', 'Niji jawab bhi yaad rakho (salary, visa)')
          )
        );
      const acts = el('div', { class: 'acts' });
      if (data.app)
        acts.append(
          el('button', { class: 'pri', onclick: () => finish(true) }, T('I submitted it', 'Maine submit kar diya')),
          el('button', { onclick: () => finish(false) }, T('Leave this one', 'Ise chhodo'))
        );
      acts.append(
        el(
          'button',
          {
            onclick: () => {
              reports.clear();
              on.refill();
            }
          },
          T('Fill again', 'Dobara bharo')
        )
      );
      if (data.app?.letter)
        acts.append(
          el(
            'button',
            {
              onclick: async e => {
                await navigator.clipboard.writeText(data.app.letter).catch(() => {});
                e.target.textContent = T('Copied', 'Copy ho gaya');
              }
            },
            T('Copy letter', 'Letter copy karo')
          )
        );
      if (data.cv && you.some(i => i.why === 'file'))
        acts.append(
          el('button', { onclick: () => keep(data.cv) }, T('Save my CV to Downloads', 'Mera CV Downloads mein save karo'))
        );
      kids.push(acts);
    }
    if (!small && mode === 'ask')
      kids.push(
        el('p', {}, T('Did the site accept it?', 'Site ne form le liya?')),
        el(
          'div',
          { class: 'acts' },
          el('button', { class: 'pri', onclick: () => finish(true) }, T('Yes, submitted', 'Haan, ho gaya')),
          el(
            'button',
            {
              onclick: () => {
                mode = 'fill';
                draw();
                on.resume();
              }
            },
            T('No, still filling', 'Nahi, abhi baaki hai')
          )
        )
      );
    if (!small && mode === 'done')
      kids.push(
        el(
          'p',
          { class: 'ok' },
          T('The site confirmed your application. Saved in the tracker.', 'Site ne confirm kar diya. Tracker mein likh diya.')
        ),
        next()
      );
    if (!small && mode === 'marked') kids.push(el('p', {}, T('Noted in the tracker.', 'Tracker mein likh diya.')), next());
    b.replaceChildren(...kids);
  }
  const row = i => {
    const data = on.data();
    return el(
      'li',
      {},
      el(
        'button',
        { onclick: () => (i.frame === 0 ? on.goto(i.id) : on.say('form:focus', { frame: i.frame, id: i.id })) },
        el('b', {}, i.label.length > 64 ? `${i.label.slice(0, 62)}\u2026` : i.label),
        el('small', {}, T(...(W[i.why] || W.question)))
      ),
      i.why === 'file' && data.docs?.length
        ? el(
            'select',
            {
              'aria-label': T('My documents', 'Mere documents'),
              onchange: e => e.target.value && on.say('form:attach', { frame: i.frame, id: i.id, doc: e.target.value })
            },
            el('option', { value: '' }, T('From my documents', 'Mere documents se lagao')),
            ...data.docs.map(d => el('option', { value: d.id }, d.name))
          )
        : null
    );
  };
  const next = () => {
    const data = on.data();
    return el(
      'div',
      { class: 'acts' },
      data.left > 0
        ? el(
            'button',
            { class: 'pri', onclick: () => on.say('form:next') },
            T(`Next form (${data.left} left)`, `Agla form (${data.left} baaki)`)
          )
        : el('button', { class: 'pri', onclick: () => on.say('form:next') }, T('Done', 'Ho gaya'))
    );
  };
  async function finish(ok) {
    await on.say('form:mark', { ok });
    mode = 'marked';
    draw();
  }
  const turn = m => {
    mode = m;
    small = false;
    draw();
  };
  return {
    host: () => panel?.host,
    draw,
    clear() {
      reports.clear();
      mode = 'fill';
    },
    ask: () => mode === 'fill' && turn('ask'),
    done: () => turn('done'),
    show(frame, r) {
      if (r.ask) return mode === 'fill' && turn('ask');
      if (r.done) return turn('done');
      reports.set(frame, { ...r, frame });
      draw();
    }
  };
}
