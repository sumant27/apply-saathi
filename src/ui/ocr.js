// Reads text from screenshots on this computer. The picture is never uploaded.
import { createWorker } from 'tesseract.js';
import { emailsInText } from '../core/emails.js';
let w;
const U = p => chrome.runtime.getURL(p);
const get = () =>
  (w ||= createWorker('eng', 1, {
    workerPath: U('ocr/worker.min.js'),
    corePath: U('ocr/core'),
    langPath: U('ocr'),
    workerBlobURL: false,
    gzip: true,
    cacheMethod: 'none'
  }).catch(e => {
    w = null;
    throw e;
  }));
const scaled = bmp => {
  const k = Math.min(3, Math.max(0.5, 1700 / bmp.width));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  if (c.height > 5200) {
    const s = 5200 / c.height;
    c.width = Math.round(c.width * s);
    c.height = 5200;
  }
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
};
// Every pixel is compared with its own neighbourhood, so white text on a photo, dark text on paper and uneven light all become black on white
function local(src) {
  const W = src.width,
    H = src.height,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  x.filter = 'blur(1.3px)';
  x.drawImage(src, 0, 0);
  x.filter = 'none';
  const d = x.getImageData(0, 0, W, H),
    p = d.data,
    n = (W + 1) * (H + 1),
    S = new Float64Array(n),
    Q = new Float64Array(n),
    g = new Float32Array(W * H);
  for (let y = 0, i = 0; y < H; y++) {
    let s = 0,
      q = 0;
    for (let z = 0; z < W; z++, i++) {
      const v = (g[i] = p[i * 4] * 0.3 + p[i * 4 + 1] * 0.59 + p[i * 4 + 2] * 0.11);
      s += v;
      q += v * v;
      const k = (y + 1) * (W + 1) + z + 1;
      S[k] = S[k - W - 1] + s;
      Q[k] = Q[k - W - 1] + q;
    }
  }
  const r = Math.round(W / 34);
  for (let y = 0, i = 0; y < H; y++) {
    const a = Math.max(0, y - r),
      b = Math.min(H, y + r + 1);
    for (let z = 0; z < W; z++, i++) {
      const l = Math.max(0, z - r),
        e = Math.min(W, z + r + 1),
        m = (b - a) * (e - l),
        f = T => T[b * (W + 1) + e] - T[a * (W + 1) + e] - T[b * (W + 1) + l] + T[a * (W + 1) + l];
      const mean = f(S) / m,
        sd = Math.sqrt(Math.max(0, f(Q) / m - mean * mean)),
        t = Math.abs(g[i] - mean);
      p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = t > 0.95 * sd && t > 16 ? 0 : 255;
      p[i * 4 + 3] = 255;
    }
  }
  x.putImageData(d, 0, 0);
  return c;
}
const tidy = t =>
  t
    .replace(/[|]{2,}/g, ' ')
    .replace(/([\w.-])\s?@\s?([\w-])/g, '$1@$2')
    .replace(/(@[\w-]+)\s?[.,]\s?(com|in|ca|org|net|edu|co|ac)\b/gi, '$1.$2')
    .replace(/(@[\w-]+\.(?:co|ac|edu|org))\s?\.\s?(in|uk|ca)\b/gi, '$1.$2')
    .trim();
export async function readImage(src) {
  const wk = await get(),
    base = scaled(src instanceof HTMLCanvasElement ? src : await createImageBitmap(src));
  const go = async c => {
    const { data } = await wk.recognize(c);
    return { t: tidy(data.text), c: data.confidence };
  };
  const a = await go(base);
  if (a.c > 88 && emailsInText(a.t).length) return a.t;
  const b = await go(local(base));
  const E = x => emailsInText(x.t).length,
    [best, rest] = E(a) !== E(b) ? (E(a) > E(b) ? [a, b] : [b, a]) : a.c >= b.c ? [a, b] : [b, a];
  const have = emailsInText(best.t);
  const extra = rest.t.split('\n').filter(l => emailsInText(l).some(e => !have.includes(e)));
  return [best.t, ...extra].join('\n');
}
