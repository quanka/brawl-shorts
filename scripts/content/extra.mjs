// Ek icerik turleri (canli API verisinden): ulke siralamasi, kulup, karakter tanitimi, etkinlik donusumu.
import {brawlGet} from '../lib/brawl.mjs';
import {spokenName, titleCase, formatTR} from '../lib/facts.mjs';
import {usedSet, isoWeek} from '../lib/used.mjs';

// Ad icinde rakam / YT-YouTube gibi seslendirmeyi bozan parcalari at.
const nm = (raw) => spokenName(raw).replace(/\b(yt|youtube|tv)\b/gi, ' ').replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim() || 'Bilinmeyen Oyuncu';

function adder(facts) {
  return (text, numbers = []) => facts.push({id: `f${facts.length + 1}`, text, numbers});
}

const COUNTRIES = [
  ['TR', 'Türkiye'], ['US', 'Amerika'], ['BR', 'Brezilya'], ['KR', 'Güney Kore'], ['DE', 'Almanya'],
  ['FR', 'Fransa'], ['MX', 'Meksika'], ['JP', 'Japonya'], ['SA', 'Suudi Arabistan'], ['GB', 'Birleşik Krallık'],
];

// Bir ulkenin ilk 3 oyuncusu (Turkiye agirlikli donus)
export async function collectCountryTop() {
  const used = usedSet();
  const order = [...COUNTRIES].sort(() => Math.random() - 0.5);
  const tr = COUNTRIES[0];
  const list = Math.random() < 0.4 ? [tr, ...order.filter((c) => c[0] !== 'TR')] : order;
  for (const [cc, name] of list) {
    const key = `country:${cc}:${isoWeek()}`;
    if (used.has(key)) continue;
    const ranking = await brawlGet(`/rankings/${cc}/players?limit=3`);
    const items = ranking.items ?? [];
    if (items.length < 3) continue;
    const [a, b, c] = items.map((p, i) => ({rank: i + 1, name: nm(p.name), trophies: p.trophies, iconId: p.icon?.id}));
    const facts = [];
    const add = adder(facts);
    add(`${name} sıralamasında 1. sıradaki oyuncu ${a.name}, ${formatTR(a.trophies)} kupada.`, [1, a.trophies]);
    add(`${name} sıralamasında 2. sıradaki ${b.name} ${formatTR(b.trophies)} kupada; 1. ile fark ${formatTR(a.trophies - b.trophies)} kupa.`, [2, b.trophies, a.trophies - b.trophies]);
    add(`${name} sıralamasında 3. sıradaki ${c.name} ${formatTR(c.trophies)} kupada.`, [3, c.trophies]);
    add(`${name}'de 1. ile 3. arasındaki fark ${formatTR(a.trophies - c.trophies)} kupa.`, [a.trophies - c.trophies]);
    return {
      facts,
      data: {players: [a, b, c], bestBrawler: null},
      angle: `${name} ülke sıralamasında ilk 3 oyuncu ve aralarındaki kupa farkı. Girişte ülkenin adını söyle (${name}).`,
      usedKeys: [key],
    };
  }
  throw new Error('Ulke siralamasi icin uygun ulke bulunamadi');
}

// Dunya kulup siralamasi ilk 3
export async function collectClubTop() {
  const ranking = await brawlGet('/rankings/global/clubs?limit=3');
  const items = ranking.items ?? [];
  if (items.length < 3) throw new Error('Kulup siralamasi yetersiz');
  const key = `club:${items[0].tag}:${isoWeek()}`;
  if (usedSet().has(key)) throw new Error('Bu hafta bu kulup siralamasi zaten anlatildi');
  const [a, b, c] = items.map((x) => ({name: nm(x.name), trophies: x.trophies, members: x.memberCount}));
  const facts = [];
  const add = adder(facts);
  add(`Dünya kulüp sıralamasında 1. sıradaki kulüp ${a.name}, toplam ${formatTR(a.trophies)} kupaya sahip.`, [1, a.trophies]);
  if (a.members) add(`${a.name} kulübünde ${a.members} üye var.`, [a.members]);
  add(`2. sıradaki ${b.name} kulübü ${formatTR(b.trophies)} kupada; 1. ile fark ${formatTR(a.trophies - b.trophies)} kupa.`, [2, b.trophies, a.trophies - b.trophies]);
  add(`3. sıradaki ${c.name} kulübü ${formatTR(c.trophies)} kupada.`, [3, c.trophies]);
  return {
    facts,
    data: {players: [], bestBrawler: null},
    angle: 'Dünyanın en güçlü 3 kulübü ve toplam kupa farkları.',
    usedKeys: [key],
  };
}

// Rastgele bir karakterin gadget / star power tanitimi
export async function collectBrawlerSpotlight() {
  const brawlers = (await brawlGet('/brawlers')).items ?? [];
  const used = usedSet();
  const month = new Date().toISOString().slice(0, 7);
  const pool = brawlers.filter((b) => (b.gadgets?.length || 0) + (b.starPowers?.length || 0) >= 2 && !used.has(`spot:${b.id}:${month}`));
  if (!pool.length) throw new Error('Tanitilacak karakter kalmadi');
  const b = pool[Math.floor(Math.random() * pool.length)];
  const name = titleCase(b.name);
  const gad = (b.gadgets ?? []).map((g) => titleCase(g.name));
  const sp = (b.starPowers ?? []).map((g) => titleCase(g.name));
  const facts = [];
  const add = adder(facts);
  add(`${name} karakterinin ${gad.length} gadget'ı ve ${sp.length} star power'ı var.`, [gad.length, sp.length]);
  if (gad.length) add(`${name} karakterinin gadget'ları: ${gad.join(' ve ')}.`);
  if (sp.length) add(`${name} karakterinin star power'ları: ${sp.join(' ve ')}.`);
  if (b.gears?.length) add(`${name} için ${b.gears.length} farklı gear seçeneği var.`, [b.gears.length]);
  if (b.hyperCharges?.length) add(`${name} karakterinin hypercharge yeteneği: ${titleCase(b.hyperCharges[0].name)}.`);
  if (facts.length < 3) throw new Error('Karakter icin yeterli bilgi yok');
  return {
    facts,
    data: {players: [], bestBrawler: {name, trophies: 0, id: b.id}},
    angle: `${name} karakterinin gadget ve star power yetenekleri: hangisini seçmeli? Girişte karakterin adını söyle. Kupa/sıralama konusu yok.`,
    usedKeys: [`spot:${b.id}:${month}`],
  };
}

const MODES = {
  gemGrab: 'Elmas Kapmaca', brawlBall: 'Brawl Topu', heist: 'Soygun', bounty: 'Ödül Avı', hotZone: 'Sıcak Bölge',
  knockout: 'Nakavt', wipeout: 'Yok Etme', duels: 'Düello', soloShowdown: 'Solo Hayatta Kalma', duoShowdown: 'Düo Hayatta Kalma',
  basketBrawl: 'Basket Brawl', volleyBrawl: 'Voleybol Brawl', payload: 'Yük Taşıma', trophyEscape: 'Kupa Kaçışı',
};
const modeName = (m) => MODES[m] ?? titleCase(String(m).replace(/([A-Z])/g, ' $1').trim());

// Su an aktif etkinlik donusu
export async function collectEventRotation() {
  const data = await brawlGet('/events/rotation');
  const evs = (Array.isArray(data) ? data : data.items ?? []).filter((e) => e.event?.map && e.event?.mode).slice(0, 5);
  if (evs.length < 3) throw new Error('Etkinlik donusu yetersiz');
  const key = `events:${evs[0].startTime ?? ''}${evs[0].event.id}`;
  if (usedSet().has(key)) throw new Error('Bu etkinlik donusu zaten anlatildi');
  const facts = [];
  const add = adder(facts);
  add(`Şu anda oyunda ${evs.length} etkinlik açık.`, [evs.length]);
  for (const e of evs) add(`${modeName(e.event.mode)} modunda ${titleCase(e.event.map)} haritası oynanıyor.`);
  return {
    facts,
    data: {players: [], bestBrawler: null},
    angle: 'Şu an oyunda hangi modlar ve haritalar açık, kısaca özet.',
    usedKeys: [key],
  };
}
