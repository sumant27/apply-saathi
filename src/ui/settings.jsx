import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { Ctx, Btn, Field, Text, useAsync, Err, Check, Dialog, askWeb, saveBlob, go, say } from './bits.jsx';
import { T } from '../core/i18n.js';
import { PHONE } from '../core/where.js';
import { DEV } from './words.js';
import { saveSettings, setKv } from '../platform/state.js';
import { groupLink, readGroupLink, useGroup } from '../platform/group.js';
import { connect, disconnect, validClient, token } from '../platform/google.js';
import { models } from '../platform/gemini.js';
import { exportAll, importAll } from '../platform/backup.js';
import { friendsZip } from '../platform/friends.js';
import { wipe } from '../platform/db.js';
import { HARD_DAILY_MAX } from '../core/rules.js';
import { sheetRows } from '../platform/sources.js';
import { clean, uniq } from '../core/util.js';
const set = f => saveSettings(s => ({ ...s, ...f(s) })),
  rule = x => set(s => ({ rules: { ...s.rules, ...x } })),
  keyOf = x => set(s => ({ keys: { ...s.keys, ...x } }));
export function Settings() {
  const d = useContext(Ctx),
    { s } = d,
    r = s.rules,
    g = useAsync(),
    ai = useAsync(),
    sh = useAsync(),
    [auto, setAuto] = useState(false),
    [adm, setAdm] = useState(false),
    [cid, setCid] = useState(s.google.clientId),
    [bad, setBad] = useState(false);
  const box = useRef();
  useEffect(() => {
    if (d.sub) document.getElementById(`set-${d.sub.split('/')[0]}`)?.scrollIntoView({ block: 'start' });
  }, [d.sub]);
  const page = d.page;
  const redirect = chrome.identity.getRedirectURL();
  const copy = text => e => {
    const b = e.currentTarget;
    navigator.clipboard.writeText(text).then(() => {
      b.textContent = T('Copied', 'Copy ho gaya');
    });
  };
  const Sec = ({ id, t, children }) => (
    <section id={`set-${id}`} class="set">
      <h2>{t}</h2>
      {children}
    </section>
  );
  return (
    <div ref={box}>
      <header class="top">
        <h1>{T('Settings', 'Settings')}</h1>
        <div class="tabs">
          {[
            ['hi', 'Hinglish'],
            ['en', 'English']
          ].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={s.lang === k} onClick={() => set(() => ({ lang: k }))}>
              {l}
            </button>
          ))}
        </div>
      </header>
      {Sec({
        id: 'gmail',
        t: 'Gmail',
        children: (
          <>
            {s.google.email ? (
              <>
                <p class="note ok">
                  {T(
                    `Connected: ${s.google.email}. The app can only send from it. It cannot read your mail.`,
                    `Juda hai: ${s.google.email}. App isse sirf email bhej sakta hai, aapke email padh nahi sakta.`
                  )}
                </p>
                <div class="acts">
                  <Btn
                    busy={g.busy}
                    onClick={() =>
                      g.run(async () => {
                        await token({ fresh: true, interactive: true });
                        d.tell(T('Gmail is working', 'Gmail theek chal raha hai'));
                        say('tick');
                      })
                    }
                  >
                    {T('Check the connection', 'Connection check karo')}
                  </Btn>
                  <Btn kind="quiet" onClick={() => g.run(disconnect)}>
                    {T('Disconnect', 'Alag karo')}
                  </Btn>
                </div>
              </>
            ) : validClient(s.google.clientId) ? (
              <>
                <p>
                  {T(
                    'Google opens its own sign-in page. It may say "Google hasn\u2019t verified this app", because this is a private app for friends: press Advanced, then Go to the app. Tick the box that lets it send email.',
                    'Google ka apna login page khulega. Wahan "Google hasn\u2019t verified this app" likha aa sakta hai, kyunki yeh doston ki private app hai: Advanced dabao, phir Go to app. Email bhejne wale box par tick karna.'
                  )}
                </p>
                <Btn
                  kind="pri"
                  busy={g.busy}
                  onClick={() =>
                    g.run(async () => {
                      const e = await connect();
                      d.tell(T(`${e} connected`, `${e} jud gaya`));
                    })
                  }
                >
                  {T('Connect Gmail', 'Gmail jodo')}
                </Btn>
              </>
            ) : (
              <p>
                {PHONE
                  ? T(
                      'Emails open in your Gmail app with the files and text ready, and you press send. To send from here with one press, open the phone link of the friend who shares this app.',
                      'Email aapke Gmail app mein files aur text ke saath khulega, send aap dabaoge. Yahin se ek tap mein bhejne ke liye, app dene wale dost ka phone wala link kholo.'
                    )
                  : T(
                      'Emails open in your Gmail with the text ready, and you attach the files and press send. For automatic sending, the person who shares this app sets it up once (below).',
                      'Email aapke Gmail mein text ke saath khulega, files laga kar aap bhejoge. Apne aap bhejne ke liye, jo yeh app share karta hai woh ek baar setup kare (neeche).'
                    )}
              </p>
            )}
            {!validClient(s.google.clientId) && (
              <Field
                label={T('Link from the friend who shares this app', 'App dene wale dost ka link')}
                hint={T(
                  'Paste it here once. It brings the Gmail setup of your group.',
                  'Ek baar yahan paste karo. Isse group ka Gmail setup aa jata hai.'
                )}
                error={bad ? T('This link is not complete. Ask for it again.', 'Yeh link poora nahi hai. Dobara mangwao.') : ''}
              >
                <Text
                  type="url"
                  wait={150}
                  value=""
                  placeholder="https://"
                  onChange={v => {
                    const x = readGroupLink(v.trim().split('#setup/')[1] || '');
                    setBad(!!v.trim() && !x);
                    if (x) useGroup(x).then(() => d.tell(T('Your group\u2019s settings are in.', 'Group ki settings lag gayi.')));
                  }}
                />
              </Field>
            )}
            <Err e={g.err} />
          </>
        )
      })}
      {!PHONE &&
        Sec({
          id: 'web',
          t: T('Websites', 'Websites'),
          children: d.web ? (
            <p class="note ok">
              {T(
                'The app may open company websites. It never reads LinkedIn, Naukri, Indeed, Instagram, Facebook, Apollo or RocketReach pages by itself.',
                'App company ki websites khol sakta hai. LinkedIn, Naukri, Indeed, Instagram, Facebook, Apollo aur RocketReach ke page yeh khud kabhi nahi padhta.'
              )}
            </p>
          ) : (
            <Btn kind="pri" onClick={askWeb}>
              {T('Allow company websites', 'Company websites allow karo')}
            </Btn>
          )
        })}
      {Sec({
        id: 'rules',
        t: T('Sending rules', 'Bhejne ke niyam'),
        children: (
          <>
            <Check
              label={T(
                'Practice mode: every email comes to me, not to companies',
                'Practice mode: har email mere paas aaye, company ke paas nahi'
              )}
              checked={r.practice}
              onChange={e => rule({ practice: e.currentTarget.checked })}
            />
            <div class="grid">
              <Field
                label={T('Most emails in a day', 'Ek din mein zyada se zyada')}
                hint={T(`Never more than ${HARD_DAILY_MAX}`, `${HARD_DAILY_MAX} se zyada kabhi nahi`)}
              >
                <input
                  type="number"
                  min="1"
                  max={HARD_DAILY_MAX}
                  value={r.perDay}
                  onChange={e => rule({ perDay: Math.min(HARD_DAILY_MAX, Math.max(1, +e.currentTarget.value || 5)) })}
                />
              </Field>
              <Field label={T('Follow up after', 'Yaad dilana kitne din baad')}>
                <select
                  value={r.followUp ? r.followDays : 0}
                  onChange={e => rule({ followUp: +e.currentTarget.value > 0, followDays: +e.currentTarget.value || 7 })}
                >
                  <option value="0">{T('Never', 'Kabhi nahi')}</option>
                  {[5, 7, 10, 14].map(n => (
                    <option key={n} value={n}>
                      {T(`${n} days`, `${n} din`)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            {!PHONE && (
              <>
                <Check
                  label={T(
                    'Send only in the company\u2019s office hours (9 am to 5 pm, their time)',
                    'Sirf company ke office time mein bhejo (subah 9 se shaam 5, unka time)'
                  )}
                  checked={r.hours}
                  onChange={e => rule({ hours: e.currentTarget.checked })}
                />
                <Check
                  label={T('In India, Saturday too', 'India mein Saturday ko bhi')}
                  checked={r.sat}
                  onChange={e => rule({ sat: e.currentTarget.checked })}
                />
              </>
            )}
            <Check
              label={T('Attach the Word file as well', 'Word file bhi saath lagao')}
              checked={s.word}
              onChange={e => set(() => ({ word: e.currentTarget.checked }))}
            />
            {!PHONE && (
              <Check
                label={T(
                  'Autopilot: apply by email to new matching jobs without asking me',
                  'Autopilot: nayi matching jobs par bina poochhe email se apply karo'
                )}
                hint={T(
                  'Only when the address comes from the advert or the company\u2019s own site. 15 minutes to undo.',
                  'Sirf jab address ad ya company ki apni site se mila ho. Wapas lene ke liye 15 minute.'
                )}
                checked={r.auto}
                onChange={e =>
                  e.currentTarget.checked
                    ? ((e.currentTarget.checked = false), setAuto(true))
                    : rule({ auto: false, autoConsentAt: '' })
                }
              />
            )}
            {!PHONE && r.auto && (
              <Field label={T('Autopilot only for a match of', 'Autopilot sirf itne match par')}>
                <select value={r.autoScore} onChange={e => rule({ autoScore: +e.currentTarget.value })}>
                  {[60, 70, 80, 90].map(n => (
                    <option key={n} value={n}>
                      {n}+
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field
              label={T('Never send to these (one on each line)', 'Inhe kabhi mat bhejo (har line par ek)')}
              hint={T('Start with your present employer', 'Apni abhi wali company se shuru karo')}
            >
              <Text
                area
                rows={3}
                value={r.blocked.join('\n')}
                onChange={v => rule({ blocked: uniq(v.split('\n').map(clean).filter(Boolean)) })}
              />
            </Field>
          </>
        )
      })}
      {Sec({
        id: 'ai',
        t: T('Writing help (optional)', 'Likhne mein madad (optional)'),
        children: (
          <>
            <p>
              {T(
                'Everything works without this. With a free Gemini key, the app can suggest better wording inside the page. Google may use text sent on the free plan to improve its products, so your name, contacts, employers and colleges are hidden first.',
                'Iske bina bhi sab chalta hai. Free Gemini key se app yahin behtar shabd suggest karega. Free plan par Google bheje gaye text se apne products sudhaar sakta hai, isliye naam, contact, company aur college pehle chhupa diye jaate hain.'
              )}
            </p>
            <Field
              label="Gemini API key"
              hint={
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                  {T('Get a free key (sign in with Google)', 'Free key lo (Google se login)')}
                </a>
              }
            >
              <Text type="password" autocomplete="off" value={s.keys.gemini} onChange={v => keyOf({ gemini: clean(v) })} />
            </Field>
            {s.keys.gemini && (
              <Btn
                busy={ai.busy}
                onClick={() =>
                  ai.run(async () => {
                    const m = await models(s.keys.gemini);
                    d.tell(
                      m.length
                        ? T('The key works', 'Key sahi hai')
                        : T('No suitable model on this key', 'Is key par sahi model nahi mila')
                    );
                  })
                }
              >
                {T('Check the key', 'Key check karo')}
              </Btn>
            )}
            <Err e={ai.err} />
          </>
        )
      })}
      {Sec({
        id: 'hunter',
        t: T('Hunter (optional)', 'Hunter (optional)'),
        children: (
          <>
            <p>
              {T(
                'Hunter lists email addresses companies have published. You do not need it. Two easy ways:',
                'Hunter companies ke publish kiye hue email addresses dikhata hai. Zaroori nahi hai. Do aasaan tareeke:'
              )}
            </p>
            <ol class="how">
              {PHONE ? (
                <li>
                  <b>{T('No key:', 'Bina key:')}</b>{' '}
                  {T(
                    'make a free account on their site, search the company there, and paste the address into the job here.',
                    'unki site par free account banao, wahan company dhoondho, aur address yahan job mein paste karo.'
                  )}{' '}
                  <a href="https://hunter.io/search" target="_blank" rel="noreferrer">
                    {T('Open it', 'Kholo')}
                  </a>
                </li>
              ) : (
                <li>
                  <b>{T('No key:', 'Bina key:')}</b>{' '}
                  {T(
                    'install Hunter\u2019s own Chrome extension, open the company\u2019s website, press its icon, and paste the address into the job here.',
                    'Hunter ka apna Chrome extension lagao, company ki website kholo, uska icon dabao, aur address yahan job mein paste karo.'
                  )}{' '}
                  <a
                    href="https://chromewebstore.google.com/detail/hgmhmanijnjhaffoampdlllchpolkdnj"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {T('Open it', 'Kholo')}
                  </a>
                </li>
              )}
              <li>
                <b>{T('With a free key:', 'Free key se:')}</b>{' '}
                {T(
                  'make a free account, copy the key, paste it here once.',
                  'free account banao, key copy karo, yahan ek baar paste karo.'
                )}{' '}
                <a href="https://hunter.io/api-keys" target="_blank" rel="noreferrer">
                  {T('Open the key page', 'Key wala page kholo')}
                </a>
              </li>
            </ol>
            <Field label="Hunter API key">
              <Text type="password" autocomplete="off" value={s.keys.hunter} onChange={v => keyOf({ hunter: clean(v) })} />
            </Field>
            <p class="soft">
              {T(
                'Addresses from Hunter always wait for your OK. The app uses only those Hunter has seen on a public page, never guessed ones.',
                'Hunter wale address hamesha aapki OK ka wait karte hain. App sirf wahi leta hai jo Hunter ne kisi public page par dekhe hon, andaaze wale nahi.'
              )}
            </p>
          </>
        )
      })}
      {Sec({
        id: 'adzuna',
        t: T('Adzuna job search (optional)', 'Adzuna job search (optional)'),
        children: (
          <>
            <p>
              {T(
                'A free key brings Adzuna\u2019s India and Canada listings into your openings.',
                'Free key se Adzuna ki India aur Canada ki jobs aapki openings mein aa jayengi.'
              )}{' '}
              <a href="https://developer.adzuna.com/signup" target="_blank" rel="noreferrer">
                {T('Get one', 'Key lo')}
              </a>
            </p>
            <div class="grid">
              <Field label="App ID">
                <Text value={s.keys.adzunaId} onChange={v => keyOf({ adzunaId: clean(v) })} />
              </Field>
              <Field label="App key">
                <Text
                  type="password"
                  autocomplete="off"
                  value={s.keys.adzunaKey}
                  onChange={v => keyOf({ adzunaKey: clean(v) })}
                />
              </Field>
            </div>
          </>
        )
      })}
      {Sec({
        id: 'sheet',
        t: T('Group sheet', 'Group ki sheet'),
        children: (
          <>
            <p>
              {T(
                'One shared Google Sheet where friends add jobs and referrals from any phone. The app reads it every day.',
                'Ek shared Google Sheet jisme dost phone se bhi jobs aur referral daal sakte hain. App ise roz padhta hai.'
              )}
            </p>
            <Field
              label={T('Published link of the sheet', 'Sheet ka published link')}
              hint={T(
                'In Google Sheets: File, Share, Publish to web, choose CSV. Anyone with this link can read the sheet, so keep private things out of it.',
                'Google Sheets mein: File, Share, Publish to web, CSV chuno. Yeh link jiske paas ho woh sheet padh sakta hai, isliye niji baatein mat likho.'
              )}
            >
              <Text type="url" value={s.sheet} onChange={v => set(() => ({ sheet: clean(v), sheetError: '' }))} />
            </Field>
            {s.sheet && (
              <Btn
                busy={sh.busy}
                onClick={() =>
                  sh.run(async () => {
                    const r = await sheetRows(s.sheet);
                    await say('addJobs', { jobs: r.jobs });
                    await setKv('friends', r.friends);
                    d.tell(
                      T(
                        `${r.jobs.length} jobs and ${r.friends.length} referrals read`,
                        `${r.jobs.length} jobs aur ${r.friends.length} referral padhe`
                      )
                    );
                  })
                }
              >
                {T('Read it now', 'Abhi padho')}
              </Btn>
            )}
            <Err e={sh.err} />
          </>
        )
      })}
      {Sec({
        id: 'answers',
        t: T('Saved form answers', 'Form ke saved jawab'),
        children: Object.keys(d.answers).length ? (
          <div>
            {Object.entries(d.answers).map(([k, v]) => (
              <div class="line" key={k}>
                <div class="grow">
                  <b>{v.q}</b>
                  <Text value={v.a} aria-label={v.q} onChange={a => setKv('answers', { ...d.answers, [k]: { ...v, a } })} />
                </div>
                <Btn
                  kind="quiet"
                  onClick={() => {
                    const a = { ...d.answers };
                    delete a[k];
                    setKv('answers', a);
                  }}
                >
                  {T('Remove', 'Hatao')}
                </Btn>
              </div>
            ))}
          </div>
        ) : (
          <p class="soft">
            {T(
              'When you answer a question on a form, the app can remember it for the next form.',
              'Jab aap form mein koi jawab doge, app use agle form ke liye yaad rakh sakta hai.'
            )}
          </p>
        )
      })}
      {Sec({ id: 'data', t: T('Your data', 'Aapka data'), children: <Data /> })}
      {!PHONE && (
        <section class="set">
          <h2>{T('For the person who shares this app', 'Jo yeh app doston ko deta hai, uske liye')}</h2>
          {!adm && !(d.sub || '').startsWith('admin') ? (
            <Btn onClick={() => setAdm(true)}>{T('Open', 'Kholo')}</Btn>
          ) : (
            <>
              <p>
                {T(
                  'Do this once. Friends then only press "Connect Gmail".',
                  'Yeh ek baar karna hai. Phir doston ko sirf "Gmail jodo" dabana hoga.'
                )}
              </p>
              <ol class="how">
                <li>
                  {T(
                    'Make a free Google Cloud project and turn on the Gmail API. The guide that came with the app shows each step.',
                    'Free Google Cloud project banao aur Gmail API chalu karo. App ke saath aayi guide mein har step hai.'
                  )}{' '}
                  <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">
                    {T('Open Google Cloud', 'Google Cloud kholo')}
                  </a>
                </li>
                <li>
                  {page
                    ? T(
                        'Create an OAuth client of type Web application and add these two redirect addresses, the first for computers and the second for phones:',
                        'OAuth client banao, type Web application, aur yeh do redirect address daalo, pehla computer ka aur doosra phone ka:'
                      )
                    : T(
                        'Create an OAuth client of type Web application and add this redirect address:',
                        'OAuth client banao, type Web application, aur yeh redirect address daalo:'
                      )}
                  {[redirect, page].filter(Boolean).map(u => (
                    <div class="addr" key={u}>
                      <code>{u}</code> <Btn onClick={copy(u)}>{T('Copy', 'Copy karo')}</Btn>
                    </div>
                  ))}
                </li>
                <li>
                  <Field
                    label={T('Paste the Client ID', 'Client ID paste karo')}
                    error={
                      cid && !validClient(cid)
                        ? T(
                            'It should end in .apps.googleusercontent.com',
                            'Iske ant mein .apps.googleusercontent.com hona chahiye'
                          )
                        : ''
                    }
                  >
                    <Text
                      wait={80}
                      value={cid}
                      onChange={v => {
                        const x = clean(v);
                        setCid(x);
                        if (validClient(x) || !x) set(q => ({ google: { ...q.google, clientId: x } }));
                      }}
                    />
                  </Field>
                </li>
                <li>
                  {T(
                    'Make the copy for your friends. It carries the Client ID, the group sheet link and your company list. None of your own details go in it.',
                    'Doston ke liye copy banao. Isme Client ID, group sheet ka link aur aapki company list jaati hai. Aapki apni details isme nahi jaati.'
                  )}{' '}
                  <Btn
                    kind="pri"
                    disabled={!validClient(s.google.clientId)}
                    onClick={async () => {
                      saveBlob(
                        await friendsZip({ clientId: s.google.clientId, sheet: s.sheet, watch: s.watch }),
                        'Apply Saathi for friends.zip'
                      );
                    }}
                  >
                    {T('Make ZIP for friends', 'Doston ke liye ZIP banao')}
                  </Btn>
                </li>
                {page && (
                  <li>
                    {T(
                      'For their phones, copy this link and send it on WhatsApp. It carries the same settings, and none of your own details.',
                      'Unke phone ke liye yeh link copy karke WhatsApp par bhejo. Isme wahi settings jaati hain, aapki apni details nahi.'
                    )}{' '}
                    <Btn
                      kind="pri"
                      disabled={!validClient(s.google.clientId)}
                      onClick={copy(groupLink(page, { clientId: s.google.clientId, sheet: s.sheet, watch: s.watch }))}
                    >
                      {T('Copy phone link', 'Phone wala link copy karo')}
                    </Btn>
                  </li>
                )}
              </ol>
            </>
          )}
        </section>
      )}
      <p class="soft">Apply Saathi {chrome.runtime.getManifest().version}</p>
      {auto && (
        <Dialog
          title={T('Turn on autopilot?', 'Autopilot chalu karein?')}
          onClose={() => setAuto(false)}
          actions={
            <>
              <Btn onClick={() => setAuto(false)}>{T('No', 'Nahi')}</Btn>
              <Btn
                kind="pri"
                disabled={!d.letterOk || !d.s.google.email || d.p.unchecked.length > 0}
                onClick={() => {
                  rule({ auto: true, autoConsentAt: new Date().toISOString() });
                  setAuto(false);
                }}
              >
                {T('Yes, apply for me', 'Haan, mere liye apply karo')}
              </Btn>
            </>
          }
        >
          <ul>
            <li>
              {T(
                'It emails your CV and letter in your name to new jobs that match, without asking each time.',
                'Yeh nayi matching jobs par aapke naam se CV aur letter email karega, har baar poochhe bina.'
              )}
            </li>
            <li>
              {T(
                `At most ${r.perDay} a day, in office hours, never to a blocked company and never twice for the same job.`,
                `Din mein zyada se zyada ${r.perDay}, office time mein, blocked company ko kabhi nahi, ek job par do baar nahi.`
              )}
            </li>
            <li>
              {T(
                'You get a message first and have 15 minutes to stop it. "Stop everything" ends it at once.',
                'Pehle message aayega aur rokne ke liye 15 minute milenge. "Sab roko" se turant band.'
              )}
            </li>
            <li>
              {T(
                'It never submits forms. You always press Submit there.',
                'Form yeh kabhi submit nahi karta. Wahan Submit hamesha aap dabate ho.'
              )}
            </li>
          </ul>
          {(!d.letterOk || !d.s.google.email || d.p.unchecked.length > 0) && (
            <p class="note">
              {T(
                'First: confirm your CV details, approve the letter pattern and connect Gmail.',
                'Pehle: CV ki details confirm karo, letter pattern OK karo aur Gmail jodo.'
              )}
            </p>
          )}
        </Dialog>
      )}
    </div>
  );
}
function Data() {
  const d = useContext(Ctx),
    a = useAsync(),
    [ask, setAsk] = useState(''),
    [pw, setPw] = useState(''),
    f = useRef(),
    [file, setFile] = useState(null),
    [how, setHow] = useState('join'),
    [cv, setCv] = useState(false);
  const other = PHONE ? 'laptop' : 'phone';
  return (
    <>
      <p>
        {T(
          `Everything is stored in Chrome on this ${DEV}. If the ${DEV} is lost or Chrome is removed, it is gone. Keep a backup.`,
          `Sab kuch isi ${DEV} ke Chrome mein rehta hai. ${PHONE ? 'Phone' : 'Computer'} kho gaya ya Chrome hata diya to data gaya. Backup rakho.`
        )}
      </p>
      <p>
        {T(
          `Using it on a ${other} too? Save a backup here, send the file to yourself, and bring it back there with "Join both". Then the same job is not applied to twice.`,
          `${other} par bhi use karte ho? Yahan backup save karo, file khud ko bhejo, aur wahan "Dono jodo" se wapas lao. Phir ek job par do baar apply nahi hoga.`
        )}
      </p>
      <div class="acts">
        <Btn onClick={() => setAsk('save')}>{T('Save a backup', 'Backup save karo')}</Btn>
        <Btn onClick={() => f.current.click()}>{T('Bring back a backup', 'Backup wapas lao')}</Btn>
        <Btn kind="quiet" onClick={() => setAsk('wipe')}>
          {T('Delete everything', 'Sab mita do')}
        </Btn>
      </div>
      {d.s.lastBackup && (
        <p class="soft">
          {T('Last backup:', 'Pichla backup:')} {new Date(d.s.lastBackup).toLocaleDateString('en-GB')}
        </p>
      )}
      <input
        ref={f}
        type="file"
        hidden
        accept={PHONE ? undefined : '.asbackup'}
        data-t="backup"
        onChange={e => {
          setFile(e.currentTarget.files[0]);
          setAsk('load');
          e.currentTarget.value = '';
        }}
      />
      {ask && ask !== 'wipe' && (
        <Dialog
          title={
            ask === 'save'
              ? T('Choose a password for the backup', 'Backup ke liye password chuno')
              : T('Password of this backup', 'Is backup ka password')
          }
          onClose={() => {
            setAsk('');
            setPw('');
          }}
          actions={
            <Btn
              kind="pri"
              busy={a.busy}
              disabled={pw.length < 8}
              onClick={() =>
                a.run(async () => {
                  if (ask === 'save') {
                    saveBlob(await exportAll(pw), `apply-saathi-${new Date().toISOString().slice(0, 10)}.asbackup`);
                    await saveSettings(s => ({ ...s, lastBackup: new Date().toISOString() }));
                    d.tell(T('Backup saved in Downloads', 'Backup Downloads mein save ho gaya'));
                  } else {
                    const join = how === 'join',
                      r = await importAll(file, pw, { join, takeCv: cv });
                    d.tell(
                      join
                        ? T(
                            `Joined: ${r.jobs} openings and ${r.apps} applications came in.`,
                            `Jud gaya: ${r.jobs} openings aur ${r.apps} applications aayi.`
                          )
                        : T(
                            'Backup is back. Connect Gmail again. Autopilot is off.',
                            'Backup wapas aa gaya. Gmail dobara jodo. Autopilot band hai.'
                          )
                    );
                  }
                  setAsk('');
                  setPw('');
                })
              }
            >
              {ask === 'save' ? T('Save', 'Save karo') : T('Bring back', 'Wapas lao')}
            </Btn>
          }
        >
          <Field
            label={T('Password, at least 8 letters', 'Password, kam se kam 8 akshar')}
            hint={T(
              'Write it down. Without it the backup cannot be opened by anyone.',
              'Kahin likh lo. Iske bina backup koi nahi khol sakta.'
            )}
          >
            <input type="password" value={pw} autocomplete="new-password" onInput={e => setPw(e.currentTarget.value)} />
          </Field>
          {ask === 'load' && (
            <div class="choice" role="radiogroup" aria-label={T('How to bring it back', 'Kaise wapas laana hai')}>
              {[
                [
                  'join',
                  T('Join both', 'Dono jodo'),
                  T(
                    'Keeps what is here and adds what is in the file. Nothing is lost.',
                    'Yahan ka data rahega aur file wala bhi jud jayega. Kuch khoyega nahi.'
                  )
                ],
                [
                  'swap',
                  T('Only the backup', 'Sirf backup wala rakho'),
                  T('Everything that is in the app now goes away.', 'Abhi app mein jo hai woh sab hat jayega.')
                ]
              ].map(([k, t, h]) => (
                <label class="check" key={k}>
                  <input type="radio" name="how" checked={how === k} onChange={() => setHow(k)} />
                  <span>
                    {t}
                    <em>{h}</em>
                  </span>
                </label>
              ))}
              {how === 'join' && d.p.name && (
                <Check
                  label={T('Take the CV and details from the file too', 'CV aur details bhi file wali lo')}
                  checked={cv}
                  onChange={e => setCv(e.currentTarget.checked)}
                />
              )}
            </div>
          )}
          {a.err && (
            <p class="note bad">
              {a.err.code === 'badPassword'
                ? T('Wrong password.', 'Password galat hai.')
                : T('This is not a backup file of this app.', 'Yeh is app ki backup file nahi hai.')}
            </p>
          )}
        </Dialog>
      )}
      {ask === 'wipe' && (
        <Dialog
          title={T('Delete everything?', 'Sab mita dein?')}
          onClose={() => setAsk('')}
          actions={
            <>
              <Btn onClick={() => setAsk('')}>{T('Keep it', 'Rehne do')}</Btn>
              <Btn
                kind="red"
                onClick={async () => {
                  await disconnect().catch(() => {});
                  await wipe();
                  setAsk('');
                  go('today');
                }}
              >
                {T('Delete everything', 'Sab mita do')}
              </Btn>
            </>
          }
        >
          <p>
            {T(
              `Your CV, openings, applications and settings on this ${DEV} will be removed. This cannot be undone. Emails already sent are not affected.`,
              `Is ${DEV} se aapka CV, openings, applications aur settings hat jayengi. Yeh wapas nahi aayega. Jo email ja chuke hain un par asar nahi.`
            )}
          </p>
        </Dialog>
      )}
    </>
  );
}
