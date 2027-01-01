// CV and letter -> an ordinary, fully editable Word file: real headings, real bullets, real text
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ExternalHyperlink,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
  TabStopType,
  ShadingType,
  LevelFormat,
  HeadingLevel,
  ImageRun,
  Footer,
  PageNumber,
  HeightRule,
  TableLayoutType,
  VerticalAlign
} from 'docx';
import { tokens, printable, scriptRuns } from './styles.js';
import { unb64 } from '../core/util.js';

const tw = pt => Math.round(pt * 20),
  hp = pt => Math.round(pt * 2),
  hex = c => c.replace('#', '');
const NONE = { style: BorderStyle.NONE, size: 0, color: 'auto' };
const NOB = { top: NONE, bottom: NONE, left: NONE, right: NONE };
const ALLNO = { ...NOB, insideHorizontal: NONE, insideVertical: NONE };
function kit(k) {
  const face = { ascii: k.font.word, hAnsi: k.font.word, cs: 'Nirmala UI', eastAsia: k.font.word };
  const runs = (s, o = {}) =>
    scriptRuns(printable(s, k.font)).map(
      x =>
        new TextRun({
          text: x.t,
          font: x.s ? { ascii: 'Nirmala UI', hAnsi: 'Nirmala UI', cs: 'Nirmala UI', eastAsia: 'Nirmala UI' } : face,
          ...o
        })
    );
  const sp = (after = 0, before = 0) => ({
    after: tw(after),
    before: tw(before),
    line: Math.round(240 * k.line),
    lineRule: 'auto'
  });
  const para = (s, o = {}, run = {}) =>
    new Paragraph({ spacing: sp(o.after, o.before), ...o.p, children: Array.isArray(s) ? s : runs(s, run) });
  const link = (c, o = {}) => (c.link ? new ExternalHyperlink({ link: c.link, children: runs(c.t, o) }) : runs(c.t, o));
  return { runs, para, link, sp, face };
}
const docShell = (k, f, title, author, children, footer, margin) =>
  new Document({
    creator: author,
    title,
    description: '',
    styles: {
      default: {
        document: { run: { font: f.face, size: hp(k.size), color: hex(k.ink) } },
        heading1: {
          run: { font: f.face, size: hp(k.titleSize), bold: true, color: hex(k.accent) },
          paragraph: { spacing: { before: 0, after: tw(k.gap.head) } }
        },
        title: { run: { font: f.face, size: hp(k.nameSize), bold: true, color: hex(k.accent) } }
      }
    },
    numbering: {
      config: [
        {
          reference: 'dots',
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '\u2022',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: tw(k.size * 1.05), hanging: tw(k.size * 1.05) } } }
            }
          ]
        },
        {
          reference: 'dotsIn',
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '\u2022',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: tw(k.dateCol + 12 + k.size * 1.05), hanging: tw(k.size * 1.05) } } }
            }
          ]
        }
      ]
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: tw(k.paper.w), height: tw(k.paper.h) },
            margin: margin || { top: tw(k.my), bottom: tw(k.my), left: tw(k.mx), right: tw(k.mx), header: tw(20), footer: tw(18) }
          }
        },
        footers: footer ? { default: footer } : undefined,
        children
      }
    ]
  });

export function cvDocument(doc, cv, photo, pages = 1) {
  const k = tokens(cv),
    f = kit(k),
    g = k.gap,
    { runs, para, link, sp } = f;
  const dates = k.layout === 'dates',
    inX = tw(k.dateCol + 12),
    side = new Set(k.side || []),
    two = k.layout === 'left' || k.layout === 'right';
  const mainW = two ? k.width - k.sideCol - k.gutter - (k.layout === 'left' ? 20 : 0) : k.width;
  const title = (s, brk) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      keepNext: !two,
      pageBreakBefore: !!brk,
      spacing: { before: 0, after: tw(g.head), line: Math.round(240 * k.line), lineRule: 'auto' },
      ...(k.title === 'rule'
        ? { border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: hex(k.accent), space: 1 } } }
        : {}),
      ...(k.title === 'tint' ? { shading: { type: ShadingType.CLEAR, fill: hex(k.tint), color: 'auto' } } : {}),
      children: runs(k.upper ? s.toUpperCase() : s, { bold: true, size: hp(k.titleSize), color: hex(k.accent) })
    });
  const bullet = (b, after = g.bullet) =>
    new Paragraph({ numbering: { reference: dates ? 'dotsIn' : 'dots', level: 0 }, spacing: sp(after), children: runs(b) });
  const sub = e => [e.sub, e.place].filter(Boolean).join(', ');
  const entry = (e, last, W) => {
    const end = last ? 0 : g.entry,
      out = [],
      more = e.bullets.length > 0;
    const s = [sub(e), e.note].filter(Boolean).join(', ');
    if (dates) {
      out.push(
        new Paragraph({
          keepNext: !!s || more,
          tabStops: [{ type: TabStopType.LEFT, position: inX }],
          indent: { left: inX, hanging: inX },
          spacing: sp(s || more ? 0 : end),
          children: [...runs(e.right, { color: hex(k.soft) }), new TextRun({ text: '\t' }), ...runs(e.title, { bold: true })]
        })
      );
      if (sub(e))
        out.push(
          para(
            sub(e),
            { after: e.note ? 0 : more ? 2 : end, p: { indent: { left: inX }, keepNext: more } },
            { color: hex(k.soft) }
          )
        );
      if (e.note)
        out.push(para(e.note, { after: more ? 2 : end, p: { indent: { left: inX }, keepNext: more } }, { color: hex(k.soft) }));
    } else {
      out.push(
        new Paragraph({
          keepNext: !two && (!!s || more),
          tabStops: [{ type: TabStopType.RIGHT, position: tw(W) }],
          spacing: sp(e.title && s ? 0 : more ? 2 : end),
          children: [
            ...runs(e.title || e.sub, { bold: true }),
            ...(e.right ? [new TextRun({ text: '\t' }), ...runs(e.right, { color: hex(k.soft) })] : [])
          ]
        })
      );
      if (e.title && s)
        out.push(
          para(
            s,
            { after: more ? 2 : end, p: { keepNext: !two && more } },
            { color: hex(k.soft), italics: k.font.word !== 'Arial' }
          )
        );
    }
    e.bullets.forEach((b, i) => out.push(bullet(b, i === e.bullets.length - 1 ? end + g.bullet : g.bullet)));
    return out;
  };
  const section = (s, W, narrow) => {
    const out = [title(s.title, s.breakBefore && !narrow)],
      ind = dates ? { indent: { left: inX } } : {},
      n = s.items?.length || 0,
      end = g.section;
    if (s.kind === 'entries') s.items.forEach((e, i) => out.push(...entry(e, i === n - 1, W)));
    else if (s.kind === 'text') out.push(para(s.text, { p: ind }));
    else if (s.kind === 'tags')
      out.push(...(narrow ? s.items.map(x => para(x, { after: 1.5 })) : [para(s.items.join(', '), { p: ind })]));
    else if (s.kind === 'rows')
      s.items.forEach(([a, b]) =>
        out.push(para([...runs(`${a}: `, { bold: true }), ...runs(b)], { after: narrow ? 3 : 1.5, p: ind }))
      );
    else out.push(...(narrow ? s.items.map(x => para(x, { after: 2.5 })) : s.items.map(x => bullet(x))));
    out.push(
      new Paragraph({
        spacing: { before: 0, after: 0, line: tw(Math.max(end, 1)), lineRule: 'exact' },
        children: [new TextRun({ text: '', size: 2 })]
      })
    );
    return out;
  };
  const band = k.head === 'band',
    al = k.head === 'center' ? { alignment: AlignmentType.CENTER } : {},
    ink = band ? 'FFFFFF' : hex(k.ink);
  const contact = doc.contacts.flatMap((c, i) => [
    ...(i ? [new TextRun({ text: '  |  ', color: band ? 'FFFFFF' : hex(k.soft) })] : []),
    ...[].concat(link(c, { color: ink }))
  ]);
  const headP = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      ...al,
      spacing: { before: 0, after: 0, line: 240, lineRule: 'auto' },
      children: runs(doc.name, { bold: true, size: hp(k.nameSize), color: band ? 'FFFFFF' : hex(k.accent) })
    }),
    doc.headline && para(doc.headline, { before: 1, p: al }, { size: hp(k.size + 2), color: ink }),
    !two && doc.contacts.length && para(contact, { before: 4, p: al })
  ].filter(Boolean);
  const pic = photo
    ? new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [
          new ImageRun({
            type: /png/.test(photo.slice(0, 30)) ? 'png' : 'jpg',
            data: unb64(photo.split(',')[1]),
            transformation: { width: 83, height: 106 },
            altText: { title: 'Photo', description: `Photo of ${doc.name}`, name: 'photo' }
          })
        ]
      })
    : null;
  const cell = (children, w, o = {}) =>
    new TableCell({
      width: { size: tw(w), type: WidthType.DXA },
      borders: NOB,
      margins: { top: 0, bottom: 0, left: 0, right: 0, ...o.margins },
      ...(o.fill ? { shading: { type: ShadingType.CLEAR, fill: hex(o.fill), color: 'auto' } } : {}),
      verticalAlign: VerticalAlign.TOP,
      children
    });
  const grid = (cells, ws, rowO = {}) =>
    new Table({
      width: { size: tw(ws.reduce((a, b) => a + b, 0)), type: WidthType.DXA },
      columnWidths: ws.map(tw),
      layout: TableLayoutType.FIXED,
      borders: ALLNO,
      rows: [new TableRow({ children: cells, ...rowO })]
    });
  const gapP = h =>
    new Paragraph({
      spacing: { before: 0, after: 0, line: tw(Math.max(h, 1)), lineRule: 'exact' },
      children: [new TextRun({ text: '', size: 2 })]
    });
  let top;
  if (band || pic) {
    const fill = band ? k.accent : undefined,
      m = band ? { top: tw(10), bottom: tw(10), left: tw(12), right: tw(12) } : {};
    top = pic
      ? [
          grid(
            k.head === 'center'
              ? [cell([para('')], 74), cell(headP, k.width - 148), cell([pic], 74)]
              : [
                  cell(headP, k.width - (band ? 86 : 74), { fill, margins: m }),
                  cell([pic], band ? 86 : 74, { fill, margins: m })
                ],
            k.head === 'center' ? [74, k.width - 148, 74] : [k.width - (band ? 86 : 74), band ? 86 : 74]
          ),
          gapP(g.top)
        ]
      : [grid([cell(headP, k.width, { fill, margins: m })], [k.width]), gapP(g.top)];
  } else top = [...headP, gapP(g.top)];
  let body;
  if (two) {
    const S = doc.sections.filter(s => side.has(s.key)),
      M = doc.sections.filter(s => !side.has(s.key));
    const con = [title('Contact'), ...doc.contacts.map(c => para([].concat(link(c)), { after: 2 })), gapP(g.section)];
    const pad = k.layout === 'left' ? 10 : 0,
      sw = k.sideCol + 2 * pad;
    const A = cell([...con, ...S.flatMap(s => section(s, k.sideCol, true))], sw, {
        fill: pad ? k.tint : undefined,
        margins: { top: tw(pad), left: tw(pad), right: tw(pad) }
      }),
      G = cell([para('')], k.gutter),
      B = cell(M.flatMap(s => section(s, mainW)).concat(M.length ? [] : [para('')]), mainW, { margins: { top: tw(pad) } });
    const headH = photo ? 90 : k.nameSize * 1.25 + (doc.headline ? (k.size + 2) * 1.35 : 0);
    const fillH = pad && pages === 1 ? Math.min(1500, pages * (k.paper.h - 2 * k.my) - headH - g.top - 26) : 0;
    body = [
      grid(
        k.layout === 'left' ? [A, G, B] : [B, G, A],
        k.layout === 'left' ? [sw, k.gutter, mainW] : [mainW, k.gutter, sw],
        fillH > 0 ? { height: { value: tw(fillH), rule: HeightRule.ATLEAST } } : {}
      ),
      new Paragraph({
        spacing: { before: 0, after: 0, line: 20, lineRule: 'exact' },
        children: [new TextRun({ text: '', size: 2 })]
      })
    ];
  } else body = doc.sections.flatMap(s => section(s, k.width));
  const footer =
    pages > 1
      ? new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({
                  font: f.face,
                  size: 16,
                  color: '777777',
                  children: [`${printable(doc.name, k.font)}, page `, PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES]
                })
              ]
            })
          ]
        })
      : null;
  return docShell(k, f, `${doc.name} CV`, doc.name, [...top, ...body], footer);
}
export const cvWord = async (doc, cv, photo, pages) =>
  new Uint8Array(await (await Packer.toBlob(cvDocument(doc, cv, photo, pages))).arrayBuffer());
export async function letterWord(l, head, cv) {
  const k = { ...tokens({ ...cv, size: 11 }), line: 1.15 };
  k.size = 11;
  const f = kit(k),
    { para, link } = f;
  const out = [
    para(head.name, {}, { bold: true, size: 36, color: hex(k.accent) }),
    para(
      head.contacts.flatMap((c, i) => [
        ...(i ? [new TextRun({ text: '  |  ', color: hex(k.soft) })] : []),
        ...[].concat(link(c))
      ]),
      { before: 4, after: 18 }
    ),
    para(head.date, { after: 10 }),
    ...(head.to ? [para(head.to, { after: 10 })] : []),
    ...(head.subject ? [para(head.subject, { after: 10 }, { bold: true })] : [])
  ];
  l.paras.forEach(x => {
    if (typeof x === 'string') out.push(para(x, { after: 9 }));
    else {
      if (x.lead) out.push(para(x.lead, { after: 4, p: { keepNext: true } }));
      x.items.forEach((i, n) =>
        out.push(
          new Paragraph({
            numbering: { reference: 'dots', level: 0 },
            spacing: f.sp(n === x.items.length - 1 ? 10 : 3),
            children: f.runs(i)
          })
        )
      );
    }
  });
  l.sign.forEach((s, i) =>
    out.push(para(s, { before: i === 1 ? 12 : 0, after: 2, p: { keepNext: i < l.sign.length - 1 } }, { bold: i === 1 }))
  );
  return new Uint8Array(
    await (
      await Packer.toBlob(
        docShell(k, f, `${head.name} cover letter`, head.name, out, null, {
          top: tw(58),
          bottom: tw(54),
          left: tw(64),
          right: tw(64)
        })
      )
    ).arrayBuffer()
  );
}
