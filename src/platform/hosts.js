// The services the app talks to directly. The build puts this list into the extension's permissions and into the phone page's security rules.
export const HOSTS = [
  'boards-api.greenhouse.io',
  'api.lever.co',
  'api.eu.lever.co',
  'api.ashbyhq.com',
  'api.smartrecruiters.com',
  '*.recruitee.com',
  'api.adzuna.com',
  'api.hunter.io',
  'www.wikidata.org',
  'docs.google.com',
  '*.googleusercontent.com',
  'www.googleapis.com',
  'gmail.googleapis.com',
  'oauth2.googleapis.com',
  'generativelanguage.googleapis.com'
];
export const isKnownHost = h => HOSTS.some(x => (x.startsWith('*.') ? h.endsWith(x.slice(1)) : h === x));
