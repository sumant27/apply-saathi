// Work shared by the computer's background worker and the phone page: adding jobs and the daily look at companies and the group sheet
import { all, patch, putMany, del, note, kv, setKv } from '../platform/db.js';
import { settings, saveSettings, context, bundled } from '../platform/state.js';
import { makeFollowUps, tellUser } from './queue.js';
import { boardList, homeJobs, sheetRows, jobId } from '../platform/sources.js';
import { matchJob } from '../core/match.js';
import { T, setLang } from '../core/i18n.js';
const iso = () => new Date().toISOString();

// A copy made for friends carries a company list. Each company is added once; removing it later is respected.
export async function seedCompanies() {
  const list = ((await bundled()).watch || []).filter(w => w.ats && w.token),
    key = w => `${w.ats}:${w.token}`;
  if (!list.length) return;
  await saveSettings(v => {
    const known = new Set([...(v.seeded || []), ...v.watch.map(key)]);
    return {
      ...v,
      watch: [...v.watch, ...list.filter(w => !known.has(key(w))).map(w => ({ ...w, addedAt: iso() }))],
      seeded: [...new Set([...(v.seeded || []), ...list.map(key)])]
    };
  });
}

export async function addJobs(list, { quiet = false } = {}) {
  const have = new Map((await all('jobs')).map(j => [j.id, j]));
  const fresh = [],
    now = iso();
  for (const j of list) {
    const id = await jobId(j);
    const o = have.get(id);
    if (o) {
      if (!o.emails?.length && j.emails?.length) await patch('jobs', id, { emails: j.emails });
      continue;
    }
    const row = { ...j, id, addedAt: now, isNew: true };
    have.set(id, row);
    fresh.push(row);
  }
  await putMany('jobs', fresh);
  if (!quiet && fresh.length) await note('jobs', { n: fresh.length });
  return fresh;
}

let working = null;
// 'autopilot' is handed in by the computer's background worker. A phone page has none.
export const daily = (force = false, { autopilot } = {}) =>
  (working ||= (async () => {
    const s = await settings();
    setLang(s.lang);
    const out = { added: 0, failed: [] };
    if (s.rules.paused && !force) return out;
    // Each company has its own clock, so a day without internet or a closed laptop only postpones what was missed
    const old = at => force || Date.now() - new Date(at || 0).getTime() > 20 * 36e5;
    const due = s.watch.filter(w => old(w.lookedAt)),
      sheetDue = s.sheet && old(s.lastSheet);
    if (due.length || sheetDue) {
      const fresh = [];
      for (const w of due) {
        const mine = x => x.ats === w.ats && x.token === w.token;
        try {
          const jobs = homeJobs(await boardList(w, w.company));
          const add = await addJobs(
            jobs.map(j => ({ ...j, site: w.site || '', watch: true })),
            { quiet: true }
          );
          fresh.push(...add);
          const open = new Set(await Promise.all(jobs.map(jobId)));
          for (const j of await all('jobs'))
            if (j.board === `${w.ats}:${w.token}` && !open.has(j.id) && !j.gone) await patch('jobs', j.id, { gone: iso() });
          await saveSettings(v => ({
            ...v,
            lastWatch: Date.now(),
            watch: v.watch.map(x => (mine(x) ? { ...x, lastAt: iso(), lookedAt: iso(), count: jobs.length, error: '' } : x))
          }));
        } catch (e) {
          if (e.code === 'offline') {
            out.offline = true;
            break;
          }
          // tried again after four hours
          out.failed.push(w.company || w.token);
          await saveSettings(v => ({
            ...v,
            watch: v.watch.map(x =>
              mine(x)
                ? { ...x, error: e.code || 'error', errorAt: iso(), lookedAt: new Date(Date.now() - 16 * 36e5).toISOString() }
                : x
            )
          }));
        }
      }
      if (sheetDue && !out.offline)
        try {
          const r = await sheetRows(s.sheet);
          fresh.push(...(await addJobs(r.jobs, { quiet: true })));
          await setKv('friends', r.friends);
          await saveSettings(v => ({ ...v, lastSheet: Date.now(), sheetError: '' }));
        } catch (e) {
          if (e.code !== 'offline') await saveSettings(v => ({ ...v, lastSheet: Date.now(), sheetError: e.code || 'error' }));
        }
      out.added = fresh.length;
      if (fresh.length) {
        const ctx = await context();
        const good = fresh
          .map(j => [j, matchJob(ctx.profile, j).score])
          .filter(([j, n]) => n >= 60)
          .sort((a, b) => b[1] - a[1]);
        await note('jobs', { n: fresh.length, good: good.length });
        if (good.length && !force)
          tellUser(
            'new-jobs',
            T(`${good.length} new matching jobs`, `${good.length} nayi jobs aapke laayak`),
            good
              .slice(0, 3)
              .map(([j]) => `${j.title}, ${j.company}`)
              .join('\n')
          );
        if (autopilot && ctx.rules.auto && ctx.rules.autoConsentAt)
          await autopilot(
            good
              .filter(([j, n]) => n >= ctx.rules.autoScore && j.emails?.some(e => e.fit > 0 && !e.side))
              .slice(0, ctx.rules.perDay)
              .map(([j]) => j.id)
          );
      }
      await prune();
    }
    const f = await makeFollowUps();
    if (f)
      tellUser(
        'follow',
        T('Follow-up ready', 'Yaad dilane wala email taiyaar'),
        T(`${f} waiting for your OK`, `${f} aapki OK ka wait`)
      );
    await weekly();
    return out;
  })().finally(() => {
    working = null;
  }));
// Old openings nobody used are cleared, so the list stays quick
async function prune() {
  const used = new Set((await all('apps')).map(a => a.jobId)),
    now = Date.now();
  for (const j of await all('jobs')) {
    if (used.has(j.id) || j.saved) continue;
    const age = now - new Date(j.gone || j.addedAt).getTime();
    if (age > (j.gone ? 14 : 90) * 864e5) await del('jobs', j.id);
  }
  const log = (await all('log')).sort((a, b) => (a.at < b.at ? 1 : -1));
  for (const l of log.slice(1500)) await del('log', l.id);
}
async function weekly() {
  const w = await kv('weeklyAt', 0),
    d = new Date();
  if (d.getDay() !== 0 || d.getHours() < 10 || Date.now() - w < 6 * 864e5) return;
  const apps = (await all('apps')).filter(a => a.kind !== 'follow'),
    wk = Date.now() - 7 * 864e5;
  const sent = apps.filter(a => new Date(a.sentAt || a.submittedAt || 0) > wk).length,
    wait = apps.filter(a => ['needOk', 'action', 'unknown'].includes(a.state)).length;
  await setKv('weeklyAt', Date.now());
  if (sent || wait)
    tellUser(
      'weekly',
      T('Your week', 'Aapka hafta'),
      T(`${sent} applied, ${wait} waiting for you`, `${sent} jagah apply kiya, ${wait} aapka wait kar rahe hain`)
    );
}
