import test from 'node:test';
import assert from 'node:assert/strict';
import { plainLetters, clean } from '../../src/core/util.js';
import { jobFromText, splitAds } from '../../src/core/parse-job.js';
import { emailsInText } from '../../src/core/emails.js';
import { parseCv } from '../../src/core/parse-cv.js';
import { printable, scriptRuns, FONTS } from '../../src/docs/styles.js';
import { rtfText, fileText } from '../../src/core/rtf.js';

const bold = s =>
  [...s]
    .map(c =>
      /[A-Z]/.test(c)
        ? String.fromCodePoint(0x1d5d4 + c.charCodeAt(0) - 65)
        : /[a-z]/.test(c)
          ? String.fromCodePoint(0x1d5ee + c.charCodeAt(0) - 97)
          : /\d/.test(c)
            ? String.fromCodePoint(0x1d7ec + +c)
            : c
    )
    .join('');

test('decorative letters in a post are read as ordinary letters', () => {
  assert.equal(plainLetters(bold('We are Hiring 2027')), 'We are Hiring 2027');
  assert.equal(plainLetters('\u{1d4d7}\u{1d4f2} \u210b\u212f'), 'Hi He'); // script letters, some live in another block
  assert.equal(plainLetters('\uff28\uff32 \u24bd\u24e1 \u{1f177}\u{1f181}'), 'HR Hr HR');
  assert.equal(plainLetters('\u029c\u026a\u0280\u026a\u0274\u0262'), 'hiring');
  assert.equal(plainLetters('H\u0332i\u0332r\u0336i\u0336ng'), 'Hiring');
  assert.equal(
    plainLetters('Tally\u2122, \u20b915,000, \u00bd day, \u2116 5'),
    'Tally\u2122, \u20b915,000, \u00bd day, \u2116 5'
  );
  const j = jobFromText(
    `${bold('We are Hiring')}!\n${bold('Role')}: ${bold('Accounts Executive')}\n${bold('Location')}: ${bold('Mohali')}\nCompany: Sharma Foods Pvt Ltd\nSend CV at ${bold('hr@sharmafoods.in')}`
  );
  assert.equal(j.title, 'Accounts Executive');
  assert.equal(j.city, 'Mohali');
  assert.equal(j.country, 'IN');
  assert.deepEqual(
    j.emails.map(e => e.email),
    ['hr@sharmafoods.in']
  );
  assert.match(j.text, /We are Hiring/);
  assert.deepEqual(emailsInText(`Mail: ${bold('careers@abc.in')}`), ['careers@abc.in']);
  assert.equal(splitAds(`${bold('Required')} Clerk\na@abc.in\n${bold('Required')} Driver\nb@xyz.in`).length, 2);
});

test('joined letters copied from a PDF keep every letter of the CV', () => {
  const p = parseCv(
    'Amit Kumar\nOf\ufb01ce Manager\namit@x.com  98140 12345\nExperience\nOf\ufb01ce Manager, ABC Pvt Ltd  Jan 2020 - Present\n\u2022 Certi\ufb01ed 20 of\ufb01cers, cut \ufb02oor costs and sta\ufb00 tra\ufb03c'
  );
  assert.equal(p.experience[0].title, 'Office Manager');
  assert.equal(p.experience[0].bullets[0], 'Certified 20 officers, cut floor costs and staff traffic');
  assert.equal(printable('Certi\ufb01ed sta\ufb00', FONTS.calibri), 'Certified staff'); // typed or pasted straight into the editor
  assert.equal(printable('co\u00adoperate', FONTS.calibri), 'cooperate');
});

test('Hindi and Punjabi words keep their joining marks', () => {
  const hi = '\u0915\u094d\u200d\u092f\u093e';
  assert.equal(printable(hi, FONTS.calibri), hi);
  assert.equal(clean(hi), hi);
  assert.equal(scriptRuns(printable(hi, FONTS.calibri)).length, 1);
  assert.equal(printable('a\u200db', FONTS.calibri), 'ab');
  assert.equal(clean('a\u200b\u200db'), 'ab');
});

test('rich text and older text files give only the words', () => {
  const mac =
    "{\\rtf1\\ansi\\ansicpg1252\\cocoartf2709\n\\cocoatextscaling0{\\fonttbl\\f0\\fswiss\\fcharset0 Helvetica-Bold;\\f1\\fswiss Helvetica;}\n{\\colortbl;\\red255\\green255\\blue255;}\n{\\*\\expandedcolortbl;;}\n\\paperw11900\\paperh16840\\pard\\tx720\\pardirnatural\n\n\\f0\\b\\fs48 \\cf0 Amit Kumar\\\n\\f1\\b0\\fs24 Of\\uc0\\u64257 ce Manager\\\nS\\'e3o \\{A\\}\\tab caf\\'e9\\\n{\\listtext\\uc0\\u8226 \\tab}Built 2 apps}";
  assert.equal(rtfText(mac).trim(), 'Amit Kumar\nOf\ufb01ce Manager\nS\u00e3o {A}\tcaf\u00e9\n\u2022\tBuilt 2 apps');
  const win =
    '{\\rtf1\\ansi{\\fonttbl{\\f0\\fnil\\fcharset0 Calibri;}}{\\*\\generator Riched20}\\viewkind4\\uc1\\pard\\sa200\\f0\\fs22 Neha Sharma\\par Didn\\u8217?t stop \\ldblquote ok\\rdblquote\\par}';
  assert.equal(rtfText(win).trim(), 'Neha Sharma\nDidn\u2019t stop \u201cok\u201d');
  const u16 = new Uint8Array([0xff, 0xfe, 0x41, 0, 0x6d, 0]);
  assert.equal(fileText(u16), 'Am');
  assert.equal(fileText(new TextEncoder().encode('\ufeffCaf\u00e9')), 'Caf\u00e9');
  assert.equal(fileText(new Uint8Array([0x43, 0x61, 0x66, 0xe9])), 'Caf\u00e9'); // saved by an old Windows program
});
