// On a phone this app is an ordinary web page. The few Chrome extension calls the shared code makes are answered here.
import { isKnownHost } from '../platform/hosts.js';
export const hooks = { message: async () => ({}), tell: () => {} };
const home = typeof location === 'undefined' ? '' : new URL('./', location.href.replace(/[?#].*$/, '')).href;
const memory = new Map();
// Lives as long as this tab does, and never goes into the saved data
const session = {
  async get(k) {
    let v = memory.get(k);
    try {
      v ??= JSON.parse(sessionStorage.getItem(`as-${k}`) ?? 'null') ?? undefined;
    } catch {
      /* this browser keeps nothing between pages */
    }
    return v === undefined ? {} : { [k]: v };
  },
  async set(o) {
    for (const k in o) {
      memory.set(k, o[k]);
      try {
        sessionStorage.setItem(`as-${k}`, JSON.stringify(o[k]));
      } catch {
        /* memory is enough for this page */
      }
    }
  },
  async remove(k) {
    memory.delete(k);
    try {
      sessionStorage.removeItem(`as-${k}`);
    } catch {
      /* nothing was kept */
    }
  }
};
const silent = { addListener() {}, removeListener() {} };
const hostOf = o => o.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
export const chrome = {
  runtime: {
    id: 'phone',
    getURL: p => new URL(p, home).href,
    getManifest: () => ({ version: __VERSION__ }),
    sendMessage: m => hooks.message(m)
  },
  storage: { session },
  // A web page can read only services that allow it. Company websites do not, so those stay with the computer.
  permissions: {
    contains: async ({ origins }) => origins.every(o => isKnownHost(hostOf(o))),
    request: async () => false,
    onAdded: silent,
    onRemoved: silent
  },
  identity: { getRedirectURL: () => home },
  notifications: {
    create: async (id, o) => {
      hooks.tell(o);
      return id;
    }
  }
};
