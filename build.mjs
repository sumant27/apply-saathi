import { build } from 'esbuild';
import { cp, mkdir, rm, writeFile, readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, relative, basename } from 'node:path';
import { HOSTS } from './src/platform/hosts.js';
const has = f => process.argv.includes(f),
  lab = has('--lab'),
  phone = has('--phone'),
  out = `dist${phone ? '-phone' : ''}${has('--test') ? '-test' : ''}`;
const common = {
  bundle: true,
  minify: !lab && !has('--dev'),
  target: 'chrome116',
  legalComments: 'none',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  logLevel: 'warning',
  define: { 'process.env.NODE_ENV': '"production"', __TEST__: String(has('--test')), __PHONE__: String(phone) }
};
await mkdir('static/lib', { recursive: true });
await cp('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'static/lib/pdf.worker.min.mjs');
if (lab) {
  await build({ ...common, entryPoints: ['tests/lab.js'], outfile: '.lab/lab.js', format: 'iife' });
  process.exit(0);
}
if (phone) {
  await phonePage();
  process.exit(0);
}
await rm(out, { recursive: true, force: true });
await cp('static', out, { recursive: true });
await rm(`${out}/icons/icon.svg`);
await build({
  ...common,
  entryPoints: { app: 'src/ui/main.jsx', popup: 'src/ui/popup.jsx', helper: 'src/bg/helper.js' },
  outdir: out,
  format: 'esm',
  splitting: true,
  chunkNames: 'parts/[name]-[hash]'
});
await build({ ...common, entryPoints: { sw: 'src/bg/sw.js' }, outdir: out, format: 'esm' });
await build({ ...common, entryPoints: { filler: 'src/filler/filler.js' }, outdir: out, format: 'iife' });
await build({ ...common, entryPoints: { app: 'src/ui/app.css' }, outdir: out, external: ['ui/*'] });
await mkdir(`${out}/ui`, { recursive: true });
for (const [w, n] of [
  ['400Regular', 400],
  ['500Medium', 500],
  ['600SemiBold', 600],
  ['700Bold', 700]
])
  await cp(`node_modules/@expo-google-fonts/anek-latin/${w}/AnekLatin_${w}.ttf`, `${out}/ui/Anek-${n}.ttf`);
await reading();
const pkg = JSON.parse(await readFile('package.json')),
  { key } = JSON.parse(await readFile('extension-key.json'));
const api = HOSTS.map(h => `https://${h}/*`);
await writeFile(
  `${out}/manifest.json`,
  JSON.stringify(
    {
      manifest_version: 3,
      name: 'Apply Saathi',
      version: pkg.version,
      description:
        'Make your CV, find openings, and apply by email or form with your own Gmail. Your data stays on this computer.',
      key,
      minimum_chrome_version: '116',
      icons: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
      action: {
        default_popup: 'popup.html',
        default_title: 'Apply Saathi',
        default_icon: { 16: 'icons/16.png', 32: 'icons/32.png' }
      },
      background: { service_worker: 'sw.js', type: 'module' },
      permissions: [
        'storage',
        'unlimitedStorage',
        'alarms',
        'notifications',
        'contextMenus',
        'scripting',
        'activeTab',
        'identity',
        'offscreen',
        'clipboardRead'
      ],
      host_permissions: has('--test') ? ['https://*/*', 'http://*/*'] : api,
      optional_host_permissions: ['https://*/*', 'http://*/*'],
      content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" }
    },
    null,
    2
  )
);
await licences();
const files = (await walk(out)).map(f => relative(out, f).replace(/\\/g, '/'));
await writeFile(`${out}/files.json`, JSON.stringify([...new Set([...files, 'files.json'])].sort()));
console.log(out, files.length, 'files');
async function walk(d) {
  return (
    await Promise.all(
      (await readdir(d, { withFileTypes: true })).map(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))
    )
  ).flat();
}
// Text recognition for screenshots, kept inside the app
async function reading() {
  await mkdir(`${out}/ocr/core`, { recursive: true });
  await cp('node_modules/tesseract.js/dist/worker.min.js', `${out}/ocr/worker.min.js`);
  for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'])
    await cp(`node_modules/tesseract.js-core/${f}`, `${out}/ocr/core/${f}`);
  await cp('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', `${out}/ocr/eng.traineddata.gz`);
}
async function licences() {
  const lic = [];
  for (const p of [
    'preact',
    'pdfmake',
    'docx',
    'mammoth',
    'jszip',
    'pdfjs-dist',
    'tesseract.js',
    'tesseract.js-core',
    '@expo-google-fonts/gelasio',
    '@expo-google-fonts/noto-sans-devanagari',
    '@expo-google-fonts/noto-sans-gurmukhi',
    '@expo-google-fonts/anek-latin'
  ]) {
    const d = `node_modules/${p}`,
      j = JSON.parse(await readFile(`${d}/package.json`));
    const fs = (await readdir(d)).filter(f => /^licen[cs]e/i.test(f));
    lic.push(
      `==== ${p} ${j.version} (${j.license || 'see text'}) ====\n`,
      ...(await Promise.all(fs.map(f => readFile(`${d}/${f}`, 'utf8'))))
    );
  }
  lic.push(
    '==== Carlito, Caladea, Liberation Sans, Liberation Serif ====\nCarlito: SIL Open Font License 1.1, (c) tyPoland Lukasz Dziedzic. Caladea: Apache License 2.0, (c) Carolina Giovagnoli and Andres Torresi, Huerta Tipografica. Liberation fonts 2: SIL Open Font License 1.1, (c) Google and Red Hat. https://openfontlicense.org and https://www.apache.org/licenses/LICENSE-2.0\nTesseract English data: Apache License 2.0.\n'
  );
  await writeFile(`${out}/licences.txt`, lic.join('\n'));
}
// The same app as a web page for phones: no extension parts, files named after their content, and a copy kept for working offline
async function phonePage() {
  const { version } = JSON.parse(await readFile('package.json'));
  await rm(out, { recursive: true, force: true });
  await cp('static-phone', out, { recursive: true });
  for (const d of ['fonts', 'lib', 'icons', 'starter.json', 'config.json'])
    await cp(`static/${d}`, `${out}/${d}`, { recursive: true });
  await rm(`${out}/icons/icon.svg`);
  const web = {
    ...common,
    target: ['chrome110', 'safari16.4', 'firefox115'],
    define: { ...common.define, __VERSION__: JSON.stringify(version) },
    inject: ['src/phone/chrome.js'],
    metafile: true
  };
  const js = await build({
    ...web,
    entryPoints: { app: 'src/phone/main.jsx' },
    outdir: out,
    format: 'esm',
    splitting: true,
    entryNames: '[name]-[hash]',
    chunkNames: 'parts/[name]-[hash]'
  });
  const css = await build({
    ...common,
    entryPoints: { app: 'src/ui/app.css' },
    outdir: out,
    external: ['ui/*'],
    entryNames: '[name]-[hash]',
    metafile: true,
    target: web.target
  });
  const at = f => relative(out, f).replace(/\\/g, '/');
  const made = Object.entries(js.metafile.outputs),
    [main, info] = made.find(([, o]) => o.entryPoint === 'src/phone/main.jsx'),
    style = at(Object.keys(css.metafile.outputs)[0]);
  await writeFile(`${out}/${style}`, (await readFile(`${out}/${style}`, 'utf8')).replace(/(Anek-\d+)\.ttf/g, '$1.woff2'));
  const early = info.imports.filter(i => i.kind === 'import-statement').map(i => at(i.path));
  const rules = [
    "default-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' blob: data:",
    "manifest-src 'self'",
    `connect-src 'self' blob: data: ${HOSTS.map(h => `https://${h}`).join(' ')}`,
    "base-uri 'none'",
    "form-action 'none'"
  ].join('; ');
  await writeFile(
    `${out}/index.html`,
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${rules}"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex"><meta name="theme-color" content="#dde9f2"><meta name="description" content="Make your CV, find openings, and apply by email with your own Gmail. Your data stays on this phone."><title>Apply Saathi</title><link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icons/48.png"><link rel="apple-touch-icon" href="icons/apple-180.png"><link rel="stylesheet" href="${style}">${early.map(f => `<link rel="modulepreload" href="${f}">`).join('')}</head><body><div id="app"><main class="boot">Apply Saathi</main></div><noscript>Apply Saathi needs JavaScript.</noscript><script type="module" src="${at(main)}"></script></body></html>`
  );
  await reading();
  await licences();
  await writeFile(`${out}/.nojekyll`, '');
  await writeFile(`${out}/version.json`, JSON.stringify({ version }));
  const first = [
    'index.html',
    style,
    ...made.map(([f]) => at(f)),
    ...[400, 500, 600, 700].map(n => `ui/Anek-${n}.woff2`),
    'icons/48.png',
    'icons/192.png',
    'manifest.webmanifest',
    'config.json',
    'starter.json'
  ];
  const sum = createHash('sha256');
  for (const f of (await walk(out)).sort()) sum.update(f).update(await readFile(f));
  await build({
    ...web,
    define: { ...web.define, __BUILD__: JSON.stringify(sum.digest('hex').slice(0, 12)), __FIRST__: JSON.stringify(first) },
    entryPoints: { sw: 'src/phone/sw.js' },
    outdir: out,
    format: 'iife'
  });
  console.log(out, (await walk(out)).length, 'files, first load', basename(main));
}
