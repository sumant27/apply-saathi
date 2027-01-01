// Putting the page on the home screen. Chrome offers it once the page qualifies; an iPhone has it in the share menu.
import { setKv } from '../platform/db.js';
let offer = null;
export const isIphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
export const isApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  offer = e;
});
addEventListener('appinstalled', () => setKv('installed', true));
// true when Chrome showed its own question, false when the person has to use the menu
export async function install() {
  if (!offer) return false;
  const e = offer;
  offer = null;
  await e.prompt();
  return true;
}
