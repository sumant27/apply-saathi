import { useContext, useState } from 'preact/hooks';
import { Ctx, Btn, Dialog, Err, useAsync, go } from './bits.jsx';
import { T } from '../core/i18n.js';
import { W } from './words.js';
import { aiPrompt, cleanAi, factCheck, masker } from '../core/tailor.js';
import { ask } from '../platform/gemini.js';
import { saveSettings } from '../platform/state.js';
// Two ways: the person's own free Gemini key, or copy and paste with any chat app they already use
export function AiHelp({ kind, job, extra = '', label, onUse, onClose }) {
  const d = useContext(Ctx),
    key = d.s.keys.gemini,
    [text, setText] = useState(''),
    a = useAsync();
  const prompt = aiPrompt(kind, d.p, job, extra, true),
    m = masker(d.p);
  const show = t => m.show(cleanAi(t));
  const bad = text ? factCheck(d.p, text, job || undefined) : [];
  const nums = kind === 'bullets' && text ? (extra.match(/\d+/g) || []).filter(n => !text.includes(n)) : [];
  return (
    <Dialog
      title={label}
      onClose={onClose}
      wide
      actions={
        <Btn
          kind="pri"
          disabled={!text.trim() || bad.length > 0}
          onClick={() => {
            onUse(text.trim());
            onClose();
          }}
        >
          {T('Use this', 'Yeh use karo')}
        </Btn>
      }
    >
      {key ? (
        <div class="acts">
          <Btn
            kind="pri"
            busy={a.busy}
            onClick={() =>
              a.run(async () => {
                if (!d.s.aiConsent) await saveSettings(s => ({ ...s, aiConsent: new Date().toISOString() }));
                setText(show(await ask(key, prompt)));
              })
            }
          >
            {T('Write with Gemini', 'Gemini se likhwao')}
          </Btn>
          <span class="soft">
            {T(
              'Your name, phone, email, employers and colleges are hidden before sending.',
              'Naam, phone, email, company aur college bhejne se pehle chhupa diye jaate hain.'
            )}
          </span>
        </div>
      ) : (
        <>
          <ol class="how">
            <li>
              {T('Copy this request.', 'Yeh request copy karo.')}{' '}
              <Btn
                onClick={e => {
                  navigator.clipboard.writeText(prompt);
                  e.currentTarget.textContent = T('Copied', 'Copy ho gaya');
                }}
              >
                {T('Copy', 'Copy karo')}
              </Btn>
            </li>
            <li>
              {T(
                'Paste it in any chat app you use, such as Claude or ChatGPT.',
                'Apne kisi bhi chat app mein paste karo, jaise Claude ya ChatGPT.'
              )}
            </li>
            <li>{T('Paste the answer below.', 'Uska jawab neeche paste karo.')}</li>
          </ol>
          <p class="soft">
            {T(
              'Your name, phone, email, employers and colleges are already hidden in the request.',
              'Request mein naam, phone, email, company aur college pehle se chhupe hue hain.'
            )}{' '}
            <button type="button" class="link" onClick={() => go('settings/ai')}>
              {T('Or add a free Gemini key', 'Ya free Gemini key daalo')}
            </button>
          </p>
        </>
      )}
      <Err e={a.err} />
      <textarea
        rows={kind === 'letter' ? 13 : 7}
        value={text}
        aria-label={T('Answer', 'Jawab')}
        placeholder={T('The answer comes here. You can change it.', 'Jawab yahan aayega. Aap ise badal sakte ho.')}
        onInput={e => setText(e.currentTarget.value)}
        onPaste={e => {
          const t = e.clipboardData.getData('text');
          if (/\[(NAME|EMAIL|PHONE|EMPLOYER_|COLLEGE_|LINK_)/.test(t)) {
            e.preventDefault();
            setText(show(t));
          }
        }}
      />
      {bad.length > 0 && (
        <div class="note bad">
          <b>{T('Not in your profile, so this cannot be used:', 'Yeh aapke profile mein nahi hai, isliye use nahi hoga:')}</b>
          <ul>
            {bad.map(b => (
              <li key={b.what}>
                {b.what} ({W.fact(b.kind)})
              </li>
            ))}
          </ul>
          {T('Remove it here, or add it to your profile if it is true.', 'Yahan se hatao, ya sach ho to profile mein jodo.')}
        </div>
      )}
      {nums.length > 0 && (
        <p class="note">{T(`These numbers went missing: ${nums.join(', ')}`, `Yeh number gayab ho gaye: ${nums.join(', ')}`)}</p>
      )}
    </Dialog>
  );
}
