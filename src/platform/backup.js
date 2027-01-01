// One locked file with everything in it. Without the password nobody can open it, and nobody can recover the password.
import { all, putMany, put, del, wipe, kv, STORE_NAMES } from './db.js';
import { b64, unb64, uniq, norm } from '../core/util.js';
import { joinEmails } from '../core/emails.js';
import { isDone } from '../core/rules.js';
import { settings, saveSettings, profile } from './state.js';
import { NetError } from './net.js';
const key = async (pw, salt) =>
  crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
export async function exportAll(pw) {
  const out = { app: 'apply-saathi', v: 1, at: new Date().toISOString(), stores: {} };
  for (const s of STORE_NAMES) {
    const rows = await all(s);
    out.stores[s] =
      s === 'files'
        ? await Promise.all(rows.map(async f => ({ ...f, blob: b64(await f.blob.arrayBuffer()) })))
        : s === 'kv'
          ? rows
              .map(r =>
                r.k === 'settings' ? { ...r, v: { ...r.v, keys: {}, google: { ...r.v.google, email: '', connectedAt: '' } } } : r
              )
              .filter(r => r.k !== 'inbox' && r.k !== 'formQueue')
          : rows;
  }
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pw, salt), new TextEncoder().encode(JSON.stringify(out)))
  );
  return new Blob([new TextEncoder().encode('ASBK1'), salt, iv, data], { type: 'application/octet-stream' });
}
export async function importAll(file, pw, { join = false, takeCv = false } = {}) {
  const u = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(u.slice(0, 5)) !== 'ASBK1') throw new NetError('badBackup');
  let d;
  try {
    d = JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(21, 33) }, await key(pw, u.slice(5, 21)), u.slice(33))
      )
    );
  } catch {
    throw new NetError('badPassword');
  }
  if (d.app !== 'apply-saathi') throw new NetError('badBackup');
  // Everything is unpacked before anything is replaced. Autopilot has to be switched on again on this computer.
  const row = (s, r) =>
    s === 'files'
      ? { ...r, blob: new Blob([unb64(r.blob)], { type: r.type }) }
      : s === 'apps' && ['queued', 'sending'].includes(r.state)
        ? { ...r, state: r.state === 'sending' ? 'unknown' : 'needOk' }
        : s === 'kv' && r.k === 'settings'
          ? { ...r, v: { ...r.v, rules: { ...r.v.rules, auto: false, autoConsentAt: '' } } }
          : r;
  const ready = STORE_NAMES.map(s => [s, (d.stores[s] || []).map(r => row(s, r))]);
  const here = await settings(),
    empty = !(await profile()).name && !(await all('apps')).length && !(await all('jobs')).some(j => j.saved);
  if (join && !empty) return joinAll(Object.fromEntries(ready), takeCv);
  await wipe();
  for (const [s, rows] of ready) await putMany(s, rows);
  // A new device may already have its group's settings from the friends' link or ZIP
  if (join)
    await saveSettings(s => ({
      ...s,
      sheet: s.sheet || here.sheet,
      google: { ...s.google, clientId: s.google.clientId || here.google.clientId },
      watch: uniq([...s.watch, ...here.watch], w => `${w.ats}:${w.token}`)
    }));
  return { jobs: d.stores.jobs?.length || 0, apps: d.stores.apps?.length || 0 };
}
const lastStep = a => a.hist?.[a.hist.length - 1]?.at || a.at || '';
const waiting = a => ['needOk', 'action', 'draft', 'failed'].includes(a.state);
// Phone and computer each keep their own copy. Joining brings in what the other one has and never forgets an application,
// so the same job is not applied to from both.
async function joinAll(inn, takeCv) {
  const [jobs, apps, files, versions, log, me] = await Promise.all([
    ...['jobs', 'apps', 'files', 'versions', 'log'].map(all),
    profile()
  ]);
  const map = rows => new Map(rows.map(r => [r.id, r])),
    J = map(jobs),
    A = map(apps),
    out = { jobs: 0, apps: 0 };
  const newJobs = inn.jobs.map(j => {
    const o = J.get(j.id);
    if (!o) {
      out.jobs++;
      return j;
    }
    return {
      ...j,
      ...o,
      emails: joinEmails(o.emails || [], j.emails || []),
      saved: !!(o.saved || j.saved),
      hidden: !!(o.hidden && j.hidden),
      isNew: !!(o.isNew && j.isNew)
    };
  });
  const keep = [],
    drop = [];
  for (const a of inn.apps) {
    const o = A.get(a.id);
    if (o) {
      // The same application on both: the copy that got further is the true one
      if ((isDone(a) && !isDone(o)) || (isDone(a) === isDone(o) && lastStep(a) > lastStep(o))) keep.push(a);
      continue;
    }
    const twin = a.kind !== 'follow' && apps.find(x => x.jobId === a.jobId && x.kind !== 'follow' && x.state !== 'cancelled');
    if (twin && waiting(a)) continue;
    if (twin && waiting(twin) && a.state !== 'cancelled') drop.push(twin);
    out.apps++;
    keep.push(a);
  }
  const owned = new Set([...keep.flatMap(a => a.files || []), ...drop.flatMap(a => a.files || [])]),
    F = map(files),
    useCv = takeCv || !me.name;
  const incoming = Object.fromEntries(inn.kv.map(r => [r.k, r.v]));
  await putMany('jobs', newJobs);
  await putMany(
    'files',
    inn.files.filter(f => (f.id === 'mainCv' ? useCv : !F.has(f.id)) && (!f.appId || owned.has(f.id)))
  );
  await putMany('apps', keep);
  for (const a of drop) {
    await del('apps', a.id);
    for (const f of a.files || []) await del('files', f);
  }
  for (const [s, mine, theirs] of [
    ['versions', versions, inn.versions],
    ['log', log, inn.log]
  ]) {
    const M = map(mine);
    await putMany(
      s,
      theirs.filter(r => !M.has(r.id))
    );
  }
  const setKv = (k, v) => put('kv', { k, v });
  if (useCv) {
    if (incoming.profile) await setKv('profile', incoming.profile);
    if (incoming.cvs) await setKv('cvs', incoming.cvs);
  }
  const answers = { ...incoming.answers };
  for (const [k, v] of Object.entries(await kv('answers', {})))
    if (!answers[k] || (v.at || '') >= (answers[k].at || '')) answers[k] = v;
  await setKv('answers', answers);
  await setKv('reviewed', Math.max(await kv('reviewed', 0), incoming.reviewed || 0));
  if (!(await kv('friends', [])).length && incoming.friends?.length) await setKv('friends', incoming.friends);
  const t = incoming.settings || {},
    key = w => `${w.ats}:${w.token}`;
  await saveSettings(s => ({
    ...s,
    sheet: s.sheet || t.sheet || '',
    google: { ...s.google, clientId: s.google.clientId || t.google?.clientId || '' },
    watch: uniq([...s.watch, ...(t.watch || [])], key),
    seeded: uniq([...(s.seeded || []), ...(t.seeded || [])]),
    rules: { ...s.rules, blocked: uniq([...s.rules.blocked, ...(t.rules?.blocked || [])], norm) },
    pattern: !s.pattern.approvedAt && t.pattern?.approvedAt ? t.pattern : s.pattern
  }));
  return out;
}
