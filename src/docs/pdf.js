// CV and letter -> PDF with selectable text and real fonts
import pdfMake from 'pdfmake/build/pdfmake.js';
import { b64 } from '../core/util.js';
import { tokens, printable, scriptRuns } from './styles.js';

const FILES = {
  Carlito: 'Carlito',
  Caladea: 'Caladea',
  LiberationSans: 'LiberationSans',
  LiberationSerif: 'LiberationSerif',
  Gelasio: 'Gelasio'
};
const loaded = new Map();
let base = 'fonts/';
export const setFontBase = b => {
  base = b;
};
async function need(name) {
  if (!loaded.has(name))
    loaded.set(
      name,
      (async () => {
        const r = await fetch(`${base}${name}.ttf`);
        if (!r.ok) throw new Error(`font ${name}`);
        pdfMake.addVirtualFileSystem({ [`${name}.ttf`]: b64(await r.arrayBuffer()) });
      })()
    );
  return loaded.get(name);
}
async function fonts(fam, text) {
  const f = FILES[fam];
  await Promise.all(['Regular', 'Bold', 'Italic', 'BoldItalic'].map(w => need(`${f}-${w}`)));
  const map = {
    [fam]: { normal: `${f}-Regular.ttf`, bold: `${f}-Bold.ttf`, italics: `${f}-Italic.ttf`, bolditalics: `${f}-BoldItalic.ttf` }
  };
  for (const [rx, id, file] of [
    [/[\u0900-\u097f]/, 'deva', 'NotoDeva'],
    [/[\u0a00-\u0a7f]/, 'guru', 'NotoGuru']
  ])
    if (rx.test(text)) {
      await Promise.all([need(`${file}-Regular`), need(`${file}-Bold`)]);
      map[id] = {
        normal: `${file}-Regular.ttf`,
        bold: `${file}-Bold.ttf`,
        italics: `${file}-Regular.ttf`,
        bolditalics: `${file}-Bold.ttf`
      };
    }
  return map;
}
const maker = k => {
  const run = (s, o = {}) => {
    const r = scriptRuns(printable(s, k.font));
    return r.length === 1 && !r[0].s
      ? { text: r[0].t, ...o }
      : { text: r.map(x => (x.s ? { text: x.t, font: x.s } : { text: x.t })), ...o };
  };
  return {
    run,
    inline: (s, o = {}) => scriptRuns(printable(s, k.font)).map(x => ({ text: x.t, ...(x.s ? { font: x.s } : {}), ...o }))
  };
};

export function cvDef(doc, cv, photo) {
  const k = tokens(cv),
    { run, inline } = maker(k),
    g = k.gap;
  const sideKeys = new Set(k.side || []);
  const title = (s, w) => {
    const t = k.upper ? s.toUpperCase() : s;
    const o = { bold: true, fontSize: k.titleSize, color: k.accent };
    if (k.title === 'tint')
      return {
        table: { widths: ['*'], body: [[{ ...run(t, o), fillColor: k.tint, margin: [4, 1.5, 4, 1] }]] },
        layout: 'noBorders',
        margin: [0, 0, 0, g.head]
      };
    if (k.title === 'rule')
      return {
        table: { widths: ['*'], body: [[{ ...run(t, o), border: [false, false, false, true], margin: [0, 0, 0, 0.5] }]] },
        layout: {
          hLineWidth: i => (i ? 0.8 : 0),
          vLineWidth: () => 0,
          hLineColor: () => k.accent,
          paddingLeft: () => 0,
          paddingRight: () => 0,
          paddingTop: () => 0,
          paddingBottom: () => 1
        },
        margin: [0, 0, 0, g.head]
      };
    return { ...run(t, o), margin: [0, 0, 0, g.head] };
  };
  const bullet = b => ({ ul: [run(b)], margin: [0, 0, 0, g.bullet] });
  const sub = e => [e.sub, e.place].filter(Boolean).join(', ');
  const head = e =>
    k.layout === 'dates'
      ? {
          stack: [
            run(e.title, { bold: true }),
            sub(e) && run(sub(e), { color: k.soft }),
            e.note && run(e.note, { color: k.soft })
          ].filter(Boolean),
          margin: [0, 0, 0, e.bullets.length ? 2 : 0]
        }
      : {
          stack: [
            {
              columns: [
                { width: '*', ...run(e.title || e.sub, { bold: true }) },
                e.right && { width: 'auto', ...run(e.right, { color: k.soft, alignment: 'right' }) }
              ].filter(Boolean),
              columnGap: 10
            },
            e.title &&
              sub(e) &&
              run([sub(e), e.note].filter(Boolean).join(', '), { color: k.soft, italics: k.font.pdf !== 'LiberationSans' })
          ].filter(Boolean),
          margin: [0, 0, 0, e.bullets.length ? 2 : 0]
        };
  const entry = (e, last, lead) => {
    const m = [0, 0, 0, last ? 0 : g.entry];
    const inner = [
      {
        unbreakable: true,
        stack: [...(lead && k.layout !== 'dates' ? [lead] : []), head(e), ...(e.bullets.length ? [bullet(e.bullets[0])] : [])]
      },
      ...e.bullets.slice(1).map(bullet)
    ];
    return k.layout === 'dates'
      ? {
          columns: [
            { width: k.dateCol, ...run(e.right, { color: k.soft }) },
            { width: '*', stack: inner }
          ],
          columnGap: 12,
          margin: m
        }
      : { stack: inner, margin: m };
  };
  const section = (s, narrow) => {
    const h = title(s.title),
      brk = s.breakBefore ? { pageBreak: 'before' } : {};
    let body;
    if (s.kind === 'entries') {
      const L = s.items.map((e, i) => entry(e, i === s.items.length - 1, i === 0 ? h : null));
      body = k.layout === 'dates' ? [{ unbreakable: true, stack: [h, L[0]] }, ...L.slice(1)] : L;
      return { stack: body, margin: [0, 0, 0, g.section], ...brk };
    }
    const ind = k.layout === 'dates' ? { margin: [k.dateCol + 12, 0, 0, 0] } : {};
    if (s.kind === 'text') body = [run(s.text)];
    else if (s.kind === 'tags') body = narrow ? s.items.map(x => run(x, { margin: [0, 0, 0, 1.5] })) : [run(s.items.join(', '))];
    else if (s.kind === 'rows')
      body = s.items.map(([a, b]) => ({
        text: [...inline(`${a}: `, { bold: true }), ...inline(b)],
        margin: [0, 0, 0, narrow ? 3 : 1.5]
      }));
    else body = narrow ? s.items.map(x => run(x, { margin: [0, 0, 0, 2.5] })) : s.items.map(bullet);
    return {
      stack: [
        {
          unbreakable: true,
          stack: [
            h,
            { ...body[0], ...(ind.margin ? { margin: [ind.margin[0], ...(body[0].margin || [0, 0, 0, 0]).slice(1)] } : {}) }
          ]
        },
        ...body.slice(1).map(b => (ind.margin ? { ...b, margin: [ind.margin[0], ...(b.margin || [0, 0, 0, 0]).slice(1)] } : b))
      ],
      margin: [0, 0, 0, g.section],
      ...brk
    };
  };
  const contact = (o = {}) => ({
    text: doc.contacts.flatMap((c, i) => [
      ...(i ? [{ text: '  |  ', color: k.head === 'band' ? '#ffffff' : k.soft }] : []),
      ...inline(c.t, c.link ? { link: c.link } : {})
    ]),
    ...o
  });
  const band = k.head === 'band',
    white = band ? '#ffffff' : k.accent;
  const align = k.head === 'center' ? { alignment: 'center' } : {};
  const sideLayout = k.layout === 'left' || k.layout === 'right';
  const headStack = [
    run(doc.name, { bold: true, fontSize: k.nameSize, color: white, lineHeight: 1, ...align }),
    doc.headline && run(doc.headline, { fontSize: k.size + 2, color: band ? '#ffffff' : k.ink, margin: [0, 1, 0, 0], ...align }),
    !sideLayout && doc.contacts.length && contact({ margin: [0, 4, 0, 0], color: band ? '#ffffff' : k.ink, ...align })
  ].filter(Boolean);
  const pic = photo ? { image: photo, width: 62, height: 79.7 } : null;
  let top = pic
    ? {
        columns:
          k.head === 'center'
            ? [{ width: 62, text: '' }, { width: '*', stack: headStack }, { ...pic }]
            : [{ width: '*', stack: headStack }, { ...pic }],
        columnGap: 12
      }
    : { stack: headStack };
  if (band)
    top = { table: { widths: ['*'], body: [[{ ...top, fillColor: k.accent, margin: [12, 10, 12, 10] }]] }, layout: 'noBorders' };
  top.margin = [0, 0, 0, g.top];
  let content;
  if (sideLayout) {
    const S = doc.sections.filter(s => sideKeys.has(s.key)),
      M = doc.sections.filter(s => !sideKeys.has(s.key));
    const con = {
      stack: [
        title('Contact'),
        ...doc.contacts.map(c => ({ text: inline(c.t, c.link ? { link: c.link } : {}), margin: [0, 0, 0, 2] }))
      ],
      margin: [0, 0, 0, g.section]
    };
    const pad = k.layout === 'left' ? 10 : 0;
    const side = {
        width: k.sideCol + 2 * pad,
        stack: [con, ...S.map(s => section({ ...s, breakBefore: false }, true))],
        margin: [pad, pad, pad, 0]
      },
      main = { width: '*', stack: M.map(s => section(s)), margin: [0, pad, 0, 0] };
    content = [top, { columns: k.layout === 'left' ? [side, main] : [main, side], columnGap: k.gutter }];
  } else content = [top, ...doc.sections.map(s => section(s))];
  return {
    k,
    def: {
      pageSize: cv.paper === 'LETTER' ? 'LETTER' : 'A4',
      pageMargins: [k.mx, k.my, k.mx, k.my],
      content,
      defaultStyle: { font: k.font.pdf, fontSize: k.size, lineHeight: k.line, color: k.ink },
      info: { title: `${doc.name} CV`, author: doc.name, subject: doc.headline },
      footer: (n, t) =>
        t > 1
          ? {
              text: inline(`${doc.name}, page ${n} of ${t}`),
              alignment: 'right',
              fontSize: 8,
              color: '#777777',
              margin: [k.mx, 12, k.mx, 0]
            }
          : '',
      language: 'en'
    }
  };
}
// The tinted panel of the Sidebar style sits behind the side column on every page
function panel(def, k, topH) {
  if (k.layout === 'left')
    def.background = (page, size) => ({
      canvas: [
        {
          type: 'rect',
          x: k.mx,
          y: page === 1 ? topH : k.my,
          w: k.sideCol + 20,
          h: size.height - k.my - (page === 1 ? topH : k.my),
          color: k.tint
        }
      ]
    });
  return def;
}

async function render(def, fam, text) {
  const f = await fonts(fam, text);
  pdfMake.addFonts(f);
  return new Uint8Array(await pdfMake.createPdf(def).getBuffer());
}
const textOf = x => JSON.stringify(x);
export async function cvPdf(doc, cv, photo) {
  const { k, def } = cvDef(doc, cv, photo);
  if (k.layout === 'left') {
    const h = k.my + k.nameSize * 1.25 + (doc.headline ? (k.size + 2) * 1.35 : 0) + k.gap.top;
    panel(def, k, photo ? Math.max(h, k.my + 80 + k.gap.top) : h);
  }
  return render(def, k.font.pdf, textOf(doc));
}
export function letterDef(l, head, cv) {
  const k = tokens({ ...cv, size: 11 }),
    { run, inline } = maker(k);
  const content = [
    run(head.name, { bold: true, fontSize: 18, color: k.accent, lineHeight: 1 }),
    {
      text: head.contacts.flatMap((c, i) => [
        ...(i ? [{ text: '  |  ', color: k.soft }] : []),
        ...inline(c.t, c.link ? { link: c.link } : {})
      ]),
      margin: [0, 4, 0, 18]
    },
    run(head.date, { margin: [0, 0, 0, 10] }),
    ...(head.to ? [run(head.to, { margin: [0, 0, 0, 10] })] : []),
    ...(head.subject ? [run(head.subject, { bold: true, margin: [0, 0, 0, 10] })] : [])
  ];
  l.paras.forEach(x =>
    content.push(
      typeof x === 'string'
        ? run(x, { margin: [0, 0, 0, 9] })
        : {
            stack: [
              x.lead && run(x.lead, { margin: [0, 0, 0, 4] }),
              ...x.items.map(i => ({ ul: [run(i)], margin: [0, 0, 0, 3] }))
            ].filter(Boolean),
            margin: [0, 0, 0, 7]
          }
    )
  );
  content.push({
    unbreakable: true,
    stack: l.sign.map((s, i) => run(s, { margin: [0, i === 1 ? 12 : 0, 0, 2], bold: i === 1 }))
  });
  return {
    k,
    def: {
      pageSize: cv.paper === 'LETTER' ? 'LETTER' : 'A4',
      pageMargins: [64, 58, 64, 54],
      content,
      defaultStyle: { font: k.font.pdf, fontSize: 11, lineHeight: 1.15, color: k.ink },
      info: { title: `${head.name} cover letter`, author: head.name }
    }
  };
}
export async function letterPdf(l, head, cv) {
  const { k, def } = letterDef(l, head, cv);
  return render(def, k.font.pdf, textOf([l, head]));
}
