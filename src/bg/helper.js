import { prepare } from '../platform/apply.js';
import { get } from '../platform/db.js';
chrome.runtime.onMessage.addListener((m, s, reply) => {
  if (m?.t !== 'helper:prepare' || s.id !== chrome.runtime.id || s.tab) return false;
  (async () => {
    const out = { queued: [], ready: [] };
    for (const id of m.ids) {
      const j = await get('jobs', id);
      if (!j) continue;
      const a = await prepare(j, { auto: true });
      out[a.state === 'queued' ? 'queued' : 'ready'].push(a.id);
    }
    return out;
  })().then(reply, e => reply({ error: String(e) }));
  return true;
});
