// Makes everything that is handed out: the laptop ZIP and the phone page that also offers that ZIP
import { execFileSync } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import JSZip from 'jszip';
const run = (...a) => execFileSync('node', ['build.mjs', ...a], { stdio: 'inherit' });
run();
run('--phone');
const walk = async d =>
  (
    await Promise.all(
      (await readdir(d, { withFileTypes: true })).map(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))
    )
  ).flat();
const z = new JSZip(),
  box = z.folder('Apply Saathi');
for (const f of (await walk('dist')).sort()) box.file(relative('dist', f).replace(/\\/g, '/'), await readFile(f));
const zip = await z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } });
await writeFile('dist-phone/Apply-Saathi-laptop.zip', zip);
console.log('Apply-Saathi-laptop.zip', Math.round(zip.length / 1024), 'KB');
