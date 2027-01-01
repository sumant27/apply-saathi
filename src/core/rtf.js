// Text files as people really save them: rich text from TextEdit or WordPad, and older encodings
const SKIP =
  /^(fonttbl|colortbl|stylesheet|info|pict|object|objdata|header[lrf]?|footer[lrf]?|listtable|listoverridetable|revtbl|rsidtbl|themedata|datastore|latentstyles|generator|xmlnstbl|fldinst|bkmkstart|bkmkend)$/;
const WORD = {
  par: '\n',
  line: '\n',
  row: '\n',
  sect: '\n',
  page: '\n',
  tab: '\t',
  cell: '\t',
  bullet: '\u2022',
  emdash: '\u2014',
  endash: '\u2013',
  lquote: '\u2018',
  rquote: '\u2019',
  ldblquote: '\u201c',
  rdblquote: '\u201d'
};
export function rtfText(s) {
  const out = [],
    stack = [],
    cp = new TextDecoder('windows-1252');
  let skip = false,
    uc = 1, // how many stand-in characters follow a \u letter
    drop = 0;
  const put = t => skip || out.push(t);
  for (const m of String(s).matchAll(
    /\\([a-zA-Z]+)(-?\d+)? ?|\\'([0-9a-fA-F]{2})|\\([^a-zA-Z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/g
  )) {
    const [, word, num, hex, sign, brace, text] = m;
    if (brace === '{') stack.push([skip, uc]);
    else if (brace) [skip, uc] = stack.pop() || [false, 1];
    else if (word) {
      if (SKIP.test(word)) skip = true;
      else if (word === 'uc') uc = +num;
      else if (word === 'u') {
        put(String.fromCharCode((+num + 65536) % 65536));
        drop = uc;
        continue;
      } else if (WORD[word]) put(WORD[word]);
    } else if (hex) {
      if (drop) {
        drop--;
        continue;
      }
      put(cp.decode(new Uint8Array([parseInt(hex, 16)])));
    } else if (sign) {
      if (sign === '*') skip = true;
      else put({ '~': ' ', _: '-', '-': '', '\n': '\n', '\r': '\n' }[sign] ?? sign);
    } else if (text) put(text.slice(drop));
    drop = 0;
  }
  return out.join('');
}
export function fileText(b) {
  const as = (code, fatal = false) => new TextDecoder(code, { fatal }).decode(b);
  if (b[0] === 0xff && b[1] === 0xfe) return as('utf-16le');
  if (b[0] === 0xfe && b[1] === 0xff) return as('utf-16be');
  try {
    return as('utf-8', true);
  } catch {
    return as('windows-1252');
  }
}
