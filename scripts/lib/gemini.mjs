// Gemini API istemcisi. Anahtari ASLA yazdirmaz.
const API = 'https://generativelanguage.googleapis.com/v1beta';
// Model adlari sik degisir: once bu liste, yoksa mevcut flash modellerinden biri.
const PREFERRED = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

function key() {
  const k = process.env.GEMINI_API_KEY;
  if (!k) throw new Error('GEMINI_API_KEY tanimli degil');
  return k;
}

async function call(path, body) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: {'x-goog-api-key': key(), 'Content-Type': 'application/json'},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`Gemini ${path.split('?')[0]} -> ${res.status}: ${text.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return JSON.parse(text);
}

export async function pickModel() {
  if (process.env.GEMINI_MODEL) return process.env.GEMINI_MODEL;
  const data = await call('/models?pageSize=200');
  const names = (data.models ?? [])
    .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''));
  for (const p of PREFERRED) if (names.includes(p)) return p;
  const flash = names.filter((n) => /^gemini-[\d.]+-flash(-lite)?$/.test(n));
  if (flash.length) return flash.sort().reverse()[0];
  throw new Error('Uygun Gemini modeli bulunamadi. Mevcut: ' + names.slice(0, 15).join(', '));
}

// JSON dondurmesi istenen tek seferlik uretim; 429/503'te tekrar dener.
export async function generateJson(model, prompt) {
  const body = {
    contents: [{role: 'user', parts: [{text: prompt}]}],
    generationConfig: {responseMimeType: 'application/json', temperature: 0.8},
  };
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const data = await call(`/models/${model}:generateContent`, body);
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('');
      if (!text) throw new Error('Gemini bos yanit dondurdu: ' + JSON.stringify(data).slice(0, 300));
      return JSON.parse(text.replace(/^```json\s*|\s*```$/g, ''));
    } catch (e) {
      lastErr = e;
      if (e.status === 429 || e.status === 503 || e.status === 500) {
        await new Promise((r) => setTimeout(r, 4000 * attempt));
        continue;
      }
      throw e;
    }
  }
  throw lastErr;
}
