// Builds one standards-shaped email. Text is base64 so Hindi, Punjabi, rupee signs and long lines all survive.
import { b64 } from './util.js';
const enc = new TextEncoder();
const fold = s => s.replace(/.{76}/g, '$&\r\n');
const ascii = s => /^[\x20-\x7e]*$/.test(s);
const noBreak = s =>
  String(s ?? '')
    .replace(/[\r\n\0]+/g, ' ')
    .trim();
export function word(s) {
  s = noBreak(s);
  if (ascii(s)) return s;
  const out = [];
  let cur = '';
  for (const ch of s) {
    if (enc.encode(cur + ch).length > 42) {
      out.push(cur);
      cur = '';
    }
    cur += ch;
  }
  out.push(cur);
  return out.map(x => `=?UTF-8?B?${b64(enc.encode(x))}?=`).join('\r\n ');
}
export const addr = (name, email) => {
  const n = noBreak(name);
  return n ? `${ascii(n) ? `"${n.replace(/["\\]/g, '')}"` : word(n)} <${noBreak(email)}>` : noBreak(email);
};
const EMAIL = /^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[a-z]{2,}$/i;
const fileName = n => {
  const s = noBreak(n).replace(/["\\/]/g, '_');
  return ascii(s) ? `filename="${s}"` : `filename*=UTF-8''${encodeURIComponent(s)}`;
};
// files: [{name, type, bytes: Uint8Array}]
export function buildMime({
  from,
  fromName,
  to,
  subject,
  text,
  files = [],
  inReplyTo = '',
  boundary = `=_as_${crypto.randomUUID().replace(/-/g, '')}`
}) {
  if (!EMAIL.test(to || '')) throw new Error('bad-address');
  if (!EMAIL.test(from || '')) throw new Error('bad-from');
  const head = [`From: ${addr(fromName, from)}`, `To: ${to}`, `Subject: ${word(subject)}`, 'MIME-Version: 1.0'];
  if (inReplyTo) head.push(`In-Reply-To: ${noBreak(inReplyTo)}`, `References: ${noBreak(inReplyTo)}`);
  const body = [
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    fold(b64(enc.encode(String(text ?? '').replace(/\r?\n/g, '\r\n'))))
  ].join('\r\n');
  if (!files.length) return [...head, body].join('\r\n') + '\r\n';
  const parts = files.map(f =>
    [
      `Content-Type: ${f.type}${ascii(noBreak(f.name)) ? `; name="${noBreak(f.name).replace(/["\\/]/g, '_')}"` : ''}`,
      `Content-Disposition: attachment; ${fileName(f.name)}`,
      'Content-Transfer-Encoding: base64',
      '',
      fold(b64(f.bytes))
    ].join('\r\n')
  );
  return [
    ...head,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    ...[body, ...parts].map(x => `--${boundary}\r\n${x}`),
    `--${boundary}--`,
    ''
  ].join('\r\n');
}
export const b64url = s => b64(enc.encode(s)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
