// The extension is installed from a folder, so Chrome cannot renew it. Once a day it asks the app's own page whether there is a
// newer version and says so on the first screen. Nothing about the person is sent.
import { bundled, setKv } from '../platform/state.js';
import { kv } from '../platform/db.js';
const parts = v => String(v).split('.').map(Number);
export const newer = (a, b) => {
  const x = parts(a),
    y = parts(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
export async function lookForUpdate(now = Date.now()) {
  const { phone } = await bundled(),
    last = await kv('update', {});
  if (!/^https:\/\//.test(phone || '') || now - (last.at || 0) < 20 * 36e5) return;
  try {
    const r = await fetch(new URL('version.json', phone), {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(15000)
    });
    const d = r.ok ? await r.json() : {};
    await setKv('update', { at: now, version: /^\d+\.\d+\.\d+$/.test(d.version) ? d.version : '' });
  } catch {
    /* no internet or the page is away: tomorrow again */
  }
}
