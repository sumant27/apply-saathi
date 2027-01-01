import { render } from 'preact';
import { App } from '../ui/app.jsx';
import { note } from '../platform/db.js';
import { phone } from '../ui/phone.js';
import { boot } from './worker.js';
import { FormHelp } from './formhelp.jsx';
import { install, isApp, isIphone } from './install.js';
Object.assign(phone, { FormHelp, install, isApp, isIphone });
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('sw.js').catch(e => note('error', { where: 'offline copy', msg: String(e) }));
const el = document.getElementById('app');
boot().then(
  start => render(<App start={start} />, el),
  e => {
    el.textContent = 'Apply Saathi could not open its storage. Close private mode and open this page in Chrome again.';
    console.warn(e);
  }
);
