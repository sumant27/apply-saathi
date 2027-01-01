// A pretend internet on this machine: Google sign-in, Gmail, job boards, company sites, forms. Nothing leaves the computer.
import https from 'node:https';
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium, devices } from 'playwright';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const D = new URL('.', import.meta.url).pathname;
// A throw-away certificate for the pretend internet, made on first use and never stored in the repository
if (!existsSync(`${D}key.pem`))
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '30',
      '-subj',
      '/CN=test.local',
      '-keyout',
      `${D}key.pem`,
      '-out',
      `${D}cert.pem`
    ],
    { stdio: 'ignore' }
  );
export const W = {
  mails: [],
  hits: [],
  gmail: 'ok',
  auth: 'ok',
  posts: [],
  gemini: 'Maths teacher with eleven years in CBSE schools.'
};
const body = q =>
  new Promise(r => {
    const c = [];
    q.on('data', x => c.push(x));
    q.on('end', () => r(Buffer.concat(c)));
  });
const J = (r, d, s = 200) => {
  r.writeHead(s, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  r.end(JSON.stringify(d));
};
const H = (r, h, s = 200) => {
  r.writeHead(s, { 'content-type': 'text/html; charset=utf-8' });
  r.end(h);
};
const page = (t, b) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${t}</title><style>body{font:16px sans-serif;max-width:760px;margin:30px auto}label{display:block;margin-top:12px}</style></head><body>${b}</body></html>`;
export const JOBS = [
  {
    id: 101,
    title: 'PGT Mathematics',
    location: { name: 'Mohali, Punjab, India' },
    text: 'Example Heights CBSE school needs a Mathematics teacher for Classes 11 and 12. 5+ years of experience. Assessment and grading, mentoring, lesson planning.'
  },
  {
    id: 102,
    title: 'Data Engineer',
    location: { name: 'Toronto, ON' },
    text: 'Python, SQL, Airflow, Snowflake and AWS. 3+ years experience building data pipelines.'
  },
  {
    id: 103,
    title: 'Front Office Assistant',
    location: { name: 'Remote - India' },
    text: 'Reception, MS Office, scheduling and filing. Freshers welcome.'
  }
];
async function handle(q, r) {
  const host = (q.headers.host || '').split(':')[0],
    u = new URL(q.url, `https://${host}`);
  W.hits.push(`${q.method} ${host}${u.pathname}`);
  // Services that answer web pages from other sites, as the real ones do
  if (q.method === 'OPTIONS' && /googleapis\.com$/.test(host)) {
    r.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization,content-type',
      'access-control-allow-methods': 'GET,POST'
    });
    return r.end();
  }
  if (host === 'sumant27.github.io') return phoneFile(u, r);
  if (host === 'accounts.google.com' && !u.pathname.startsWith('/o/oauth2')) {
    r.writeHead(204);
    return r.end();
  }
  if (host === 'accounts.google.com') {
    const back = u.searchParams.get('redirect_uri'),
      st = u.searchParams.get('state'),
      silent = u.searchParams.get('prompt') === 'none';
    W.lastAuth = Object.fromEntries(u.searchParams);
    if (W.auth === 'hang') return H(r, page('Sign in', '<h1>Sign in</h1>'));
    const err = W.auth === 'denied' ? 'access_denied' : silent && W.auth === 'expired' ? 'interaction_required' : '';
    r.writeHead(302, {
      location: err
        ? `${back}#error=${err}&state=${st}`
        : `${back}#state=${st}&access_token=tok${Date.now()}&token_type=Bearer&expires_in=3599&scope=${encodeURIComponent(W.auth === 'noscope' ? 'https://www.googleapis.com/auth/userinfo.email' : u.searchParams.get('scope'))}`
    });
    return r.end();
  }
  if (host === 'www.googleapis.com') return J(r, { email: 'me.test@gmail.com', email_verified: true });
  if (host === 'oauth2.googleapis.com') return J(r, {});
  if (host === 'gmail.googleapis.com') {
    const raw = (await body(q)).toString();
    if (W.gmail === '401once') {
      W.gmail = 'ok';
      return J(r, { error: { code: 401, status: 'UNAUTHENTICATED' } }, 401);
    }
    if (W.gmail === '500') return J(r, { error: { code: 500, status: 'INTERNAL' } }, 500);
    if (W.gmail === '429') return J(r, { error: { code: 429, errors: [{ reason: 'rateLimitExceeded' }] } }, 429);
    if (W.gmail === '400') return J(r, { error: { code: 400, message: 'Invalid To header' } }, 400);
    if (W.gmail === 'drop') {
      W.mails.push(raw);
      return q.socket.destroy();
    }
    W.mails.push(raw);
    return J(r, { id: `m${W.mails.length}`, threadId: `t${W.mails.length}`, labelIds: ['SENT'] });
  }
  if (host === 'boards-api.greenhouse.io') {
    const m = /boards\/([\w-]+)\/jobs(?:\/(\d+))?/.exec(u.pathname);
    if (m?.[1] !== 'exampleheights') return J(r, { status: 404 }, 404);
    const f = j => ({
      id: j.id,
      title: j.title,
      location: j.location,
      absolute_url: `https://job-boards.greenhouse.io/exampleheights/jobs/${j.id}`,
      content: `&lt;p&gt;${j.text}&lt;/p&gt;`,
      updated_at: new Date().toISOString(),
      company_name: 'Example Heights'
    });
    return m[2] ? J(r, f(JOBS.find(j => j.id === +m[2]))) : J(r, { jobs: JOBS.map(f) });
  }
  if (host === 'job-boards.greenhouse.io') {
    if (q.method === 'POST') {
      W.posts.push((await body(q)).toString('latin1'));
      return H(r, page('Thanks', '<h1>Thank you for applying.</h1><p>Your application has been received.</p>'));
    }
    return H(r, readFileSync(`${D}site/greenhouse.html`, 'utf8'));
  }
  if (host === 'www.abcschool.in' || host === 'abcschool.in') {
    if (u.pathname === '/robots.txt') {
      r.writeHead(200, { 'content-type': 'text/plain' });
      return r.end('User-agent: *\nDisallow: /private\n');
    }
    if (u.pathname === '/')
      return H(
        r,
        page(
          'ABC School',
          '<h1>ABC School, Zirakpur</h1><a href="/about-us">About us</a> <a href="/careers">Careers</a> <a href="/contact">Contact</a> <a href="/private/hr">HR</a> <p>admissions@abcschool.in</p>'
        )
      );
    if (u.pathname === '/careers')
      return H(r, page('Careers', '<h1>Work with us</h1><p>Send your CV to careers [at] abcschool [dot] in</p>'));
    if (u.pathname === '/contact') return H(r, page('Contact', '<a href="mailto:info@abcschool.in">info@abcschool.in</a>'));
    return H(r, page('About', '<p>About</p>'));
  }
  if (host === 'www.goodfirm.ca')
    return H(
      r,
      `<!doctype html><title>Office Administrator | Good Firm</title><script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Office Administrator', hiringOrganization: { '@type': 'Organization', name: 'Good Firm Inc.', sameAs: 'https://www.goodfirm.ca' }, jobLocation: { '@type': 'Place', address: { addressLocality: 'Brampton', addressRegion: 'ON', addressCountry: 'CA' } }, description: '<p>Front desk, MS Office, scheduling and filing. Minimum 2 years experience. Email your resume to jobs@goodfirm.ca with the job title in the subject line. We answer every application within ten days.</p>' })}</script><body><h1>Office Administrator</h1><p>Email your resume to <a href="mailto:jobs@goodfirm.ca">jobs@goodfirm.ca</a></p></body>`
    );
  if (host === 'www.wikidata.org')
    return J(
      r,
      u.searchParams.get('action') === 'wbsearchentities'
        ? { search: [{ id: 'Q1', label: 'ABC School' }] }
        : {
            entities: {
              Q1: {
                claims: { P856: [{ mainsnak: { datavalue: { value: 'https://www.abcschool.in/' } } }] },
                descriptions: { en: { value: 'school in Zirakpur' } }
              }
            }
          }
    );
  if (host === 'api.hunter.io')
    return q.headers['x-api-key'] === 'good'
      ? J(r, {
          data: {
            emails: [
              { value: 'guess@abcschool.in', provenance: 'inferred', sources: [] },
              {
                value: 'hr@abcschool.in',
                provenance: 'found',
                position: 'HR Manager',
                first_name: 'Asha',
                last_name: 'Example',
                sources: [{ uri: 'https://www.abcschool.in/team', last_seen_on: '2026-12-01', still_on_page: true }]
              }
            ]
          }
        })
      : J(r, { errors: [{ code: 401 }] }, 401);
  if (host === 'docs.google.com' && u.pathname.startsWith('/forms')) {
    if (q.method === 'POST') {
      W.posts.push('google form');
      return H(r, page('Teacher application', '<h1>Teacher application</h1><p>Your response has been recorded.</p>'));
    }
    return H(r, readFileSync(`${D}site/googleform.html`, 'utf8'));
  }
  if (host === 'docs.google.com') {
    r.writeHead(200, { 'content-type': 'text/csv', 'access-control-allow-origin': '*' });
    return r.end(
      'Type,Job title,Company,City,Email,Link,Notes,Your name\nJob,Mathematics Teacher,Tricity Public School,Mohali,hr@tricityschool.in,,"CBSE, mentoring, lesson planning, 3 years experience",Aman\nReferral,,Example Heights,,,,works in admin,Neha\n'
    );
  }
  if (host === 'generativelanguage.googleapis.com') {
    if (q.headers['x-goog-api-key'] !== 'gkey') return J(r, { error: { code: 400, message: 'API key not valid' } }, 400);
    if (q.method === 'GET')
      return J(r, {
        models: [
          { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.8-flash-lite', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['embedContent'] }
        ]
      });
    W.aiAsked = (await body(q)).toString();
    return J(r, { candidates: [{ content: { parts: [{ text: W.gemini }] } }] });
  }
  if (host === 'jobs.redirector.in') {
    r.writeHead(302, { location: 'https://forms.unknownsite.com/apply' });
    return r.end();
  }
  const f = `${D}site/${host}.html`;
  if (existsSync(f)) {
    if (q.method === 'POST') {
      W.posts.push((await body(q)).toString('latin1'));
      return H(r, page('Done', '<h1>Application submitted</h1><p>Thank you for applying.</p>'));
    }
    return H(r, readFileSync(f, 'utf8'));
  }
  H(r, page('Nothing', '<h1>Not here</h1>'), 404);
}
const MIME = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  mjs: 'text/javascript',
  css: 'text/css',
  json: 'application/json',
  webmanifest: 'application/manifest+json',
  png: 'image/png',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  txt: 'text/plain',
  gz: 'application/gzip'
};
// GitHub Pages for the phone page: a folder of files and nothing else
function phoneFile(u, r) {
  if (W.pagesDown) return r.destroy();
  const rel = decodeURIComponent(u.pathname).replace(/^\/apply-saathi\/?/, '') || 'index.html',
    f = `${D}../../${W.phoneDir || 'dist-phone'}/${rel}`;
  if (rel.includes('..') || !existsSync(f) || !statSync(f).isFile()) return H(r, 'Not found', 404);
  r.writeHead(200, {
    'content-type': MIME[f.split('.').pop()] || 'application/octet-stream',
    'cache-control': 'max-age=600',
    'access-control-allow-origin': '*'
  });
  r.end(readFileSync(f));
}
const serve = () =>
  https
    .createServer({ key: readFileSync(`${D}key.pem`), cert: readFileSync(`${D}cert.pem`) }, (q, r) =>
      handle(q, r).catch(e => {
        console.log('mock', e.message);
        r.writeHead(500);
        r.end();
      })
    )
    .listen(8443);
export const PAGE = 'https://sumant27.github.io/apply-saathi/';
// A phone: small touch screen, ordinary web page, no extension
export async function startPhone({ shots = '/tmp/shots', device = 'Pixel 7', size } = {}) {
  const s = serve(),
    prof = mkdtempSync(join(tmpdir(), 'asp-')),
    { defaultBrowserType: _, ...dev } = devices[device];
  const ctx = await chromium.launchPersistentContext(prof, {
    ...dev,
    ...(size ? { viewport: size, screen: size } : {}),
    executablePath: '/usr/bin/google-chrome',
    headless: false,
    acceptDownloads: true,
    permissions: ['clipboard-read', 'clipboard-write'],
    args: [
      '--no-proxy-server',
      '--ignore-certificate-errors',
      '--host-resolver-rules=MAP *:443 127.0.0.1:8443, EXCLUDE localhost',
      '--no-first-run'
    ]
  });
  const errs = [],
    app = ctx.pages()[0] || (await ctx.newPage());
  const watch = p => {
    p.on('pageerror', e => errs.push(`${p.url().slice(0, 60)}: ${e.message}`));
    p.on(
      'console',
      m => m.type() === 'error' && !/ERR_|404|Failed to load resource/.test(m.text()) && errs.push(m.text().slice(0, 300))
    );
  };
  watch(app);
  const go = async h => {
    await app.evaluate(x => {
      location.hash = x;
    }, h);
    await app.waitForTimeout(150);
  };
  return {
    ctx,
    app,
    go,
    errs,
    db: (f, ...a) => app.evaluate(DB(f, a)),
    shot: (n, o = {}) => app.screenshot({ path: `${shots}/${n}.png`, ...o }),
    stop: async () => {
      await ctx.close();
      s.close();
      s.closeAllConnections?.();
    }
  };
}
const DB = (f, a) =>
  `(async()=>{const d=await new Promise(r=>{const q=indexedDB.open('apply-saathi',1);q.onsuccess=()=>r(q.result)});const all=s=>new Promise(r=>{const q=d.transaction(s).objectStore(s).getAll();q.onsuccess=()=>r(q.result)});const put=(s,v)=>new Promise(r=>{const t=d.transaction(s,'readwrite');t.objectStore(s).put(v);t.oncomplete=()=>{const b=new BroadcastChannel('as-db');b.postMessage({s,id:'*'});b.close();r()}});const out=await (${f})({all,put},...${JSON.stringify(a)});d.close();return out})()`;
export async function start({ dir = 'dist-test', shots = '/tmp/shots' } = {}) {
  const s = serve();
  const ext = decodeURIComponent(new URL(`../../${dir}`, import.meta.url).pathname);
  const prof = mkdtempSync(join(tmpdir(), 'as-'));
  const ctx = await chromium.launchPersistentContext(prof, {
    executablePath: '/usr/bin/google-chrome',
    headless: false,
    viewport: { width: 1360, height: 860 },
    acceptDownloads: true,
    args: [
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      '--no-proxy-server',
      '--ignore-certificate-errors',
      '--host-resolver-rules=MAP *:443 127.0.0.1:8443, EXCLUDE localhost',
      '--no-first-run'
    ]
  });
  let sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker', { timeout: 20000 }));
  const id = new URL(sw.url()).host;
  const errs = [];
  const watch = p => {
    p.on('pageerror', e => errs.push(`${p.url().slice(0, 60)}: ${e.message}`));
    p.on(
      'console',
      m => m.type() === 'error' && !/ERR_|404|Failed to load resource/.test(m.text()) && errs.push(m.text().slice(0, 300))
    );
  };
  ctx.pages().forEach(watch);
  ctx.on('page', watch);
  let app = ctx.pages().find(p => p.url().includes('app.html'));
  for (let i = 0; i < 40 && !app; i++) {
    await new Promise(r => setTimeout(r, 150));
    app = ctx.pages().find(p => p.url().includes('app.html'));
  }
  const openedItself = !!app;
  app ||= await ctx.newPage();
  if (!openedItself) await app.goto(`chrome-extension://${id}/app.html`);
  await app.waitForSelector('nav');
  const go = async h => {
    await app.evaluate(x => {
      location.hash = x;
    }, h);
    await app.waitForTimeout(150);
  };
  const db = (f, ...a) => app.evaluate(DB(f, a));
  return {
    ctx,
    app,
    sw,
    id,
    go,
    db,
    errs,
    openedItself,
    shot: n => app.screenshot({ path: `${shots}/${n}.png` }),
    swRun: f => (ctx.serviceWorkers()[0] || sw).evaluate(f),
    stop: async () => {
      await ctx.close();
      s.close();
      s.closeAllConnections?.();
    }
  };
}
let n = 0,
  bad = 0;
export const ok = (c, name, extra = '') => {
  n++;
  if (!c) bad++;
  console.log(
    `${c ? 'ok  ' : 'FAIL'} ${name}${!c && extra ? `\n       ${typeof extra === 'string' ? extra : JSON.stringify(extra)}` : ''}`
  );
  return c;
};
export const done = () => {
  console.log(`${n} checks, ${bad} failed`);
  process.exitCode = bad ? 1 : 0;
};
export const until = async (f, ms = 15000, step = 150) => {
  const t = Date.now();
  let v;
  while (Date.now() - t < ms) {
    try {
      v = await f();
    } catch {
      v = undefined;
    }
    if (v) return v;
    await new Promise(r => setTimeout(r, step));
  }
  return v;
};
