// Brawl Stars API baglanti testi. Anahtari ASLA yazdirmaz.
const KEY = process.env.BRAWL_API_KEY;
if (!KEY) {
  console.error('HATA: BRAWL_API_KEY tanimli degil (GitHub Secrets).');
  process.exit(1);
}

const BASES = [
  'https://bsproxy.royaleapi.dev/v1', // RoyaleAPI proxy (sabit IP: 45.79.218.79)
];

async function get(base, path) {
  const res = await fetch(base + path, {
    headers: {Authorization: `Bearer ${KEY}`, Accept: 'application/json'},
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return {status: res.status, json, text: text.slice(0, 300)};
}

let ok = false;
for (const base of BASES) {
  console.log(`\n== Deneniyor: ${base}`);
  const brawlers = await get(base, '/brawlers');
  console.log('GET /brawlers ->', brawlers.status);
  if (brawlers.status !== 200) {
    console.log('Yanit:', brawlers.text);
    continue;
  }
  const list = brawlers.json.items ?? [];
  console.log(`Karakter sayisi: ${list.length}`);
  console.log('Ornek:', list.slice(0, 5).map((b) => b.name).join(', '));

  const rank = await get(base, '/rankings/global/players?limit=3');
  console.log('GET /rankings/global/players ->', rank.status);
  if (rank.status !== 200) {
    console.log('Yanit:', rank.text);
    continue;
  }
  for (const p of rank.json.items ?? []) {
    console.log(`#${p.rank} ${p.name} (${p.tag}) - ${p.trophies} kupa`);
  }

  const top = rank.json.items?.[0];
  if (top) {
    const prof = await get(base, `/players/${encodeURIComponent(top.tag)}`);
    console.log('GET /players/{tag} ->', prof.status);
    if (prof.status === 200) {
      const p = prof.json;
      console.log(`Profil: ${p.name}, kupa=${p.trophies}, en yuksek=${p.highestTrophies}, 3v3=${p['3vs3Victories']}, karakter=${p.brawlers?.length}`);
      ok = true;
    } else {
      console.log('Yanit:', prof.text);
    }
  }
  if (ok) break;
}

if (!ok) {
  console.error('\nSONUC: API testi BASARISIZ.');
  process.exit(1);
}
console.log('\nSONUC: API testi BASARILI.');
