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
    signal: AbortSignal.timeout(60000),
  }).catch((e) => {
    const err = new Error(`Gemini ag/zaman asimi: ${e.message}`);
    err.status = 503;
    throw err;
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`Gemini ${path.split('?')[0]} -> ${res.status}: ${text.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return JSON.parse(text);
}

export async function pickModels() {
  if (process.env.GEMINI_MODEL) return [process.env.GEMINI_MODEL];
  const data = await call('/models?pageSize=200');
  const names = (data.models ?? [])
    .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''));
  const list = PREFERRED.filter((p) => names.includes(p));
  const flash = names.filter((n) => /^gemini-[\d.]+-flash(-lite)?$/.test(n)).sort().reverse();
  for (const f of flash) if (!list.includes(f)) list.push(f);
  if (!list.length) throw new Error('Uygun Gemini modeli bulunamadi. Mevcut: ' + names.slice(0, 15).join(', '));
  return list;
}

// JSON dondurmesi istenen uretim. Kota (429) veya sunucu hatasinda bekler, sonra siradaki modele gecer.
export async function generateJson(models, prompt) {
  const body = {
    contents: [{role: 'user', parts: [{text: prompt}]}],
    generationConfig: {responseMimeType: 'application/json', temperature: 0.8},
  };
  const waits = [5000, 15000, 30000];
  let lastErr;
  for (const model of models) {
    for (let attempt = 0; attempt <= waits.length; attempt++) {
      try {
        const data = await call(`/models/${model}:generateContent`, body);
        const parts = data.candidates?.[0]?.content?.parts ?? [];
        const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('');
        if (!text) throw new Error('Gemini bos yanit dondurdu: ' + JSON.stringify(data).slice(0, 300));
        return {json: JSON.parse(text.replace(/^```json\s*|\s*```$/g, '')), model};
      } catch (e) {
        lastErr = e;
        const retryable = e.status === 429 || e.status === 503 || e.status === 500;
        if (!retryable) throw e;
        if (attempt < waits.length) {
          console.log(`Gemini ${model} ${e.status}; ${waits[attempt] / 1000} sn bekleniyor...`);
          await new Promise((r) => setTimeout(r, waits[attempt]));
        } else {
          console.log(`Gemini ${model} ${e.status}; siradaki modele geciliyor.`);
        }
      }
    }
  }
  throw lastErr;
}

// Google Arama destekli (grounding) sorgu: guncel kaynak URL'lerini bulmak icin. JSON zorlanmaz.
export async function searchGrounded(models, prompt) {
  const body = {
    contents: [{role: 'user', parts: [{text: prompt}]}],
    tools: [{google_search: {}}],
    generationConfig: {temperature: 0.2},
  };
  let lastErr;
  for (const model of models) {
    for (const wait of [0, 20000]) {
      try {
        if (wait) await new Promise((r) => setTimeout(r, wait));
        const data = await call(`/models/${model}:generateContent`, body);
        const cand = data.candidates?.[0];
        const text = (cand?.content?.parts ?? []).filter((p) => p.text && !p.thought).map((p) => p.text).join('');
        const sources = (cand?.groundingMetadata?.groundingChunks ?? [])
          .map((c) => ({uri: c.web?.uri, title: c.web?.title ?? ''}))
          .filter((c) => c.uri);
        if (sources.length) return {text, sources, model};
        lastErr = new Error(`${model}: arama kaynagi donmedi`);
        break;
      } catch (e) {
        lastErr = e;
        console.log(`Gemini arama ${model}: ${String(e.message).slice(0, 120)}`);
        if (e.status === 429 || e.status === 503 || e.status === 500) continue;
        break;
      }
    }
  }
  throw lastErr ?? new Error('Arama yapilamadi');
}
