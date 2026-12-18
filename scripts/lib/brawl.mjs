// Resmi Brawl Stars API istemcisi (RoyaleAPI proxy uzerinden). Anahtari ASLA yazdirmaz.
const BASE = process.env.BRAWL_API_BASE || 'https://bsproxy.royaleapi.dev/v1';

export async function brawlGet(path) {
  const key = process.env.BRAWL_API_KEY;
  if (!key) throw new Error('BRAWL_API_KEY tanimli degil');
  const res = await fetch(BASE + path, {
    headers: {Authorization: `Bearer ${key}`, Accept: 'application/json'},
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Brawl API ${path} -> ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}
