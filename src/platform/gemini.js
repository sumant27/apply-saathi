// Optional writing help with the person's own free key. Names, contacts, employers and colleges are masked before sending.
import { getJson, request, NetError } from './net.js';
const H = 'https://generativelanguage.googleapis.com/v1beta';
let model = '';
export const rankModels = l =>
  l
    .filter(
      m =>
        (m.supportedGenerationMethods || []).includes('generateContent') && /^models\/gemini-[\d.]+-flash(-lite)?$/.test(m.name)
    )
    .map(m => ({ n: m.name, v: parseFloat(/gemini-([\d.]+)/.exec(m.name)[1]), lite: /lite/.test(m.name) }))
    .sort((a, b) => b.v - a.v || a.lite - b.lite)
    .map(m => m.n);
export async function models(key) {
  const d = await getJson(`${H}/models?pageSize=200`, { headers: { 'x-goog-api-key': key }, gap: 0 }).catch(e => {
    if (e.status === 400 || e.status === 403) throw new NetError('key');
    throw e;
  });
  return rankModels(d.models || []);
}
export async function ask(key, prompt) {
  const list = model ? [model] : (await models(key)).slice(0, 3);
  if (!list.length) throw new NetError('key');
  let err;
  for (const m of list) {
    const r = await request(`${H}/${m}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 8192 }
      }),
      timeout: 60000,
      gap: 0
    });
    let d = {};
    try {
      d = JSON.parse(r.text);
    } catch {
      /* not JSON */
    }
    const t = (d.candidates?.[0]?.content?.parts || [])
      .filter(p => !p.thought)
      .map(p => p.text || '')
      .join('')
      .trim();
    if (r.ok && t) {
      model = m;
      return t;
    }
    err = new NetError(r.status === 429 ? 'limit' : r.status === 400 || r.status === 403 ? 'key' : 'siteError', {
      detail: d.error?.message
    });
    if (err.code === 'key') break;
  }
  throw err;
}
