// Packs this same app again with the shared settings inside, for friends who should not have to set anything up
import JSZip from 'jszip';
import { bundled } from './state.js';
export async function friendsZip({ clientId, sheet, watch }) {
  const u = p => chrome.runtime.getURL(p);
  const list = await (await fetch(u('files.json'))).json();
  const z = new JSZip(),
    dir = z.folder('Apply Saathi');
  for (const f of list) dir.file(f, await (await fetch(u(f))).arrayBuffer());
  dir.file(
    'config.json',
    JSON.stringify(
      {
        phone: (await bundled()).phone,
        clientId,
        sheet,
        watch: (watch || []).map(({ ats, token, eu, company, site }) => ({ ats, token, eu, company, site }))
      },
      null,
      1
    )
  );
  return z.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}
