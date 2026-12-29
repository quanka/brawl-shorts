// Ek icerik turleri (canli API verisinden): ulke siralamasi, kulup, karakter tanitimi, etkinlik donusumu.
import {brawlGet} from '../lib/brawl.mjs';
import {spokenName, titleCase, formatTR} from '../lib/facts.mjs';
import {usedSet, isoWeek} from '../lib/used.mjs';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';

// Ad icinde rakam / YT-YouTube gibi seslendirmeyi bozan parcalari at.
const nm = (raw) => spokenName(raw).replace(/\b(yt|youtube|tv)\b/gi, ' ').replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim() || 'Gizemli Oyuncu';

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
  const [a, b, c] = items.map((x, i) => ({rank: i + 1, name: nm(x.name), trophies: x.trophies, members: x.memberCount, badgeId: x.badgeId, badge: true}));
  const facts = [];
  const add = adder(facts);
  add(`Dünya kulüp sıralamasında 1. sıradaki kulüp ${a.name}, toplam ${formatTR(a.trophies)} kupaya sahip.`, [1, a.trophies]);
  if (a.members) add(`${a.name} kulübünde ${a.members} üye var.`, [a.members]);
  add(`2. sıradaki ${b.name} kulübü ${formatTR(b.trophies)} kupada; 1. ile fark ${formatTR(a.trophies - b.trophies)} kupa.`, [2, b.trophies, a.trophies - b.trophies]);
  add(`3. sıradaki ${c.name} kulübü ${formatTR(c.trophies)} kupada.`, [3, c.trophies]);
  return {
    facts,
    data: {players: [a, b, c], bestBrawler: null},
    angle: 'Dünyanın en güçlü 3 kulübü (ranking_list sahnesi kulüp rozetlerini gösterir; player_card ve comparison kullanma) ve toplam kupa farkları.',
    usedKeys: [key],
  };
}

const names = (arr) => (arr ?? []).map((g) => titleCase(g.name));

// Bir karakterin dunya 1.sinin profili: prestij, kupa, guc seviyesi, takili yetenekler
export async function collectBrawlerPrestige() {
  const brawlers = (await brawlGet('/brawlers')).items ?? [];
  const used = usedSet();
  const pool = brawlers.filter((b) => !used.has(`prestige:${b.id}:${isoWeek()}`)).sort(() => Math.random() - 0.5);
  for (const b of pool.slice(0, 6)) {
    try {
      const ranking = await brawlGet(`/rankings/global/brawlers/${b.id}?limit=3`);
      const top = ranking.items?.[0];
      if (!top) continue;
      const profile = await brawlGet(`/players/${encodeURIComponent(top.tag)}`);
      const pb = (profile.brawlers ?? []).find((x) => x.id === b.id);
      if (!pb) continue;
      console.log('Profil karakter alanlari:', Object.keys(pb).join(','));
      const bn = titleCase(b.name);
      const pn = nm(top.name);
      const facts = [];
      const add = adder(facts);
      add(`${bn} karakterinde dünya 1. sıradaki oyuncu ${pn}.`, [1]);
      add(`${pn}, ${bn} ile ${formatTR(pb.trophies)} kupada.`, [pb.trophies]);
      const pres = pb.prestige ?? pb.prestigeLevel;
      if (Number.isInteger(pres) && pres > 0) add(`${pn}, ${bn} karakterinde ${pres}. prestij seviyesinde.`, [pres]);
      add(`${pn} oyuncusunun toplam kupası ${formatTR(profile.trophies)}.`, [profile.trophies]);
      const w3 = profile['3vs3Victories'], so = profile.soloVictories, du = profile.duoVictories;
      if (w3) add(`${pn} oyuncusunun ${formatTR(w3)} adet 3v3 galibiyeti var.`, [w3]);
      if (so) add(`${pn} oyuncusunun ${formatTR(so)} solo hayatta kalma galibiyeti var.`, [so]);
      if (du) add(`${pn} oyuncusunun ${formatTR(du)} düo hayatta kalma galibiyeti var.`, [du]);
      if (facts.length < 5) continue;
      return {
        facts,
        data: {
          players: [{rank: 1, name: pn, trophies: pb.trophies, iconId: profile.icon?.id}],
          bestBrawler: {name: bn, trophies: pb.trophies, id: b.id},
        },
        angle: `Bu videonun yapısı ZORUNLU: (1) hook: "Bu oyuncu ${bn} ile ${pb.trophies} kupaya ulaştı!" gibi merak uyandıran tek cümle. (2) İlk sahne şöyle başlasın: "${pn} isimli oyuncu ${bn} ile tam tamına ${pb.trophies} kupaya ulaştı" (karakterdeki kupa ve varsa prestij seviyesi). (3) Sonraki sahnelerde oyuncunun profilini anlat: toplam kupası, 3v3/solo/düo galibiyet sayıları, ${bn} karakterinde prestij seviyesi. Gadget, star power ve hypercharge'dan KESİNLİKLE bahsetme. (4) Son sahne izleyiciye sorsun: "Peki senin ${bn} ile kupan kaç?". Karakter gücü ve rank seviyesinden bahsetme.`,
        usedKeys: [`prestige:${b.id}:${isoWeek()}`],
      };
    } catch (e) {
      console.log(`Karakter ${b.name} atlandi:`, e.message);
    }
  }
  throw new Error('Prestij icin uygun karakter bulunamadi');
}

// Siralamadaki bir oyuncunun en guclu 3 karakteri
export async function collectPlayerTopBrawlers() {
  const ranking = await brawlGet('/rankings/global/players?limit=10');
  const used = usedSet();
  const cands = (ranking.items ?? []).filter((p) => !used.has(`ptb:${p.tag}:${isoWeek()}`)).sort(() => Math.random() - 0.5);
  const p = cands[0];
  if (!p) throw new Error('Bu hafta tum oyuncular anlatildi');
  const profile = await brawlGet(`/players/${encodeURIComponent(p.tag)}`);
  const top3 = [...(profile.brawlers ?? [])].sort((x, y) => y.trophies - x.trophies).slice(0, 3);
  if (top3.length < 3) throw new Error('Karakter verisi yetersiz');
  const pn = nm(p.name);
  const facts = [];
  const add = adder(facts);
  add(`Dünya sıralamasında ${p.rank}. sıradaki ${pn} toplam ${formatTR(profile.trophies)} kupada.`, [p.rank, profile.trophies]);
  top3.forEach((b, i) => add(`${pn} oyuncusunun ${i + 1}. en güçlü karakteri ${titleCase(b.name)}, ${formatTR(b.trophies)} kupa.`, [i + 1, b.trophies]));
  add(`${pn} oyuncusunun en güçlü 1. ve 2. karakteri arasındaki fark ${formatTR(top3[0].trophies - top3[1].trophies)} kupa.`, [top3[0].trophies - top3[1].trophies]);
  return {
    facts,
    data: {
      players: [{rank: p.rank, name: pn, trophies: profile.trophies, iconId: profile.icon?.id}],
      bestBrawler: {name: titleCase(top3[0].name), trophies: top3[0].trophies, id: top3[0].id},
    },
    angle: `Dünya ${p.rank}. oyuncusu ${pn} en çok hangi 3 karakterle kupa basıyor? Girişte oyuncunun adını söyle.`,
    usedKeys: [`ptb:${p.tag}:${isoWeek()}`],
  };
}

// Turkiye 1.si dunya 1.sinin ne kadar gerisinde
export async function collectTrVsWorld() {
  const [w, t] = await Promise.all([brawlGet('/rankings/global/players?limit=3'), brawlGet('/rankings/TR/players?limit=3')]);
  const w1 = w.items?.[0], t1 = t.items?.[0], t2 = t.items?.[1];
  if (!w1 || !t1 || !t2) throw new Error('Siralama verisi eksik');
  const key = `trworld:${t1.tag}:${isoWeek()}`;
  if (usedSet().has(key)) throw new Error('Bu hafta zaten anlatildi');
  const wn = nm(w1.name), tn = nm(t1.name), t2n = nm(t2.name);
  const facts = [];
  const add = adder(facts);
  add(`Türkiye sıralamasında 1. sıradaki oyuncu ${tn}, ${formatTR(t1.trophies)} kupada.`, [1, t1.trophies]);
  add(`Dünya sıralamasında 1. sıradaki ${wn} ${formatTR(w1.trophies)} kupada.`, [1, w1.trophies]);
  add(`Türkiye 1.si ile dünya 1.si arasındaki fark ${formatTR(w1.trophies - t1.trophies)} kupa.`, [w1.trophies - t1.trophies]);
  add(`Türkiye sıralamasında 2. sıradaki ${t2n} ${formatTR(t2.trophies)} kupada; Türkiye 1.si ile fark ${formatTR(t1.trophies - t2.trophies)} kupa.`, [2, t2.trophies, t1.trophies - t2.trophies]);
  return {
    facts,
    data: {players: [{rank: 1, name: wn, trophies: w1.trophies, iconId: w1.icon?.id}, {rank: 1, name: tn, trophies: t1.trophies, iconId: t1.icon?.id}], bestBrawler: null},
    angle: `Türkiye'nin 1 numarası ${tn}, dünya 1.si ${wn}'in ne kadar gerisinde? comparison görselinde 1. oyuncu dünya 1.si, 2. oyuncu Türkiye 1.sidir.`,
    usedKeys: [key],
  };
}

// Sirada yukselmek icin gereken kupa merdiveni
export async function collectRankLadder() {
  const ranking = await brawlGet('/rankings/global/players?limit=100');
  const it = ranking.items ?? [];
  if (it.length < 100) throw new Error('Siralama 100 kisiye ulasmadi');
  const key = `ladder:${isoWeek()}`;
  if (usedSet().has(key)) throw new Error('Bu hafta kupa merdiveni zaten anlatildi');
  const at = (r) => it[r - 1].trophies;
  const facts = [];
  const add = adder(facts);
  add(`Dünya sıralamasında ilk 100'e girmek için en az ${formatTR(at(100))} kupa gerekiyor.`, [100, at(100)]);
  add(`Dünya sıralamasında 50. sıradaki oyuncu ${formatTR(at(50))} kupada.`, [50, at(50)]);
  add(`Dünya sıralamasında 10. sıradaki oyuncu ${formatTR(at(10))} kupada.`, [10, at(10)]);
  add(`Dünya 1.si ${formatTR(at(1))} kupada.`, [1, at(1)]);
  add(`Dünya 1.si ile 100. sıradaki oyuncu arasındaki fark ${formatTR(at(1) - at(100))} kupa.`, [at(1) - at(100)]);
  add(`Dünya 10.su ile 100.sü arasındaki fark ${formatTR(at(10) - at(100))} kupa.`, [at(10) - at(100)]);
  return {
    facts,
    data: {players: [1, 10, 100].map((r) => ({rank: r, name: nm(it[r - 1].name), trophies: at(r), iconId: it[r - 1].icon?.id})), bestBrawler: null},
    angle: 'Dünya sıralamasında 1., 10. ve 100. olmak için kaç kupa gerekiyor? Merdiven gibi anlat.',
    usedKeys: [key],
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

// Saha sohreti (Fame) seviyeleri: sabit, dogrulanmis tablo (Supercell destek sayfasi + Brawl Stars Wiki).
// Her seviye icin gereken kredi, tier icindeki seviye basina adim sayisidir; son sutun Seviye 3'e kadar toplam.
const FAME = [
  {tr: 'Dünya', key: 'global', step: 2000, l3: 4000},
  {tr: 'Ay', key: 'lunar', step: 3200, l3: 12400},
  {tr: 'Mars', key: 'martian', step: 4500, l3: 24600},
  {tr: 'Satürn', key: 'saturnian', step: 8000, l3: 45100},
  {tr: 'Güneş', key: 'solar', step: 12000, l3: 77100},
  {tr: 'Göktaşı', key: 'meteoric', step: 20000, l3: 129100},
  {tr: 'Uzaylı', key: 'alien', step: 50000, l3: 249100},
  {tr: 'Starr Gücü', key: 'starr', step: 75000, l3: 449100},
];

export async function collectFameLevels() {
  const month = new Date().toISOString().slice(0, 7);
  const used = usedSet();
  const pool = FAME.map((f, i) => ({...f, i})).filter((f) => !used.has(`fame:${f.i}:${month}`));
  if (!pool.length) throw new Error('Bu ay tum sohret seviyeleri anlatildi');
  // data/sohret-secim.json: {"key":"solar"} yazilirsa o kademe yapilir
  let want = null;
  try { want = JSON.parse(readFileSync('data/sohret-secim.json', 'utf-8')).key; } catch {}
  const picked = want ? FAME.map((x, i) => ({...x, i})).find((x) => x.key === want) : null;
  const f = picked ?? pool[Math.floor(Math.random() * pool.length)];
  const facts = [];
  const add = adder(facts);
  add('Şöhret, oyundaki tüm karakterleri açtıktan sonra kazandığın kredilerle ilerleyen bir sistem.', []);
  add(`${f.tr} Şöhreti'nin her seviyesi için ${formatTR(f.step)} kredi gerekiyor.`, [f.step]);
  // Odul gorselleri: public/icons/fame/<kademe>_<seviye>.png varsa ilgili sahnede gosterilir.
  const img = (lvl) => { const p = `icons/fame/${f.key}_${lvl}.png`; return existsSync(`public/${p}`) ? p : undefined; };
  const addImg = (text, nums, lvl) => { add(text, nums); const im = img(lvl); if (im) facts[facts.length - 1].image = im; };
  addImg(`${f.tr} Şöhreti 1. seviyede bir savaş kartı arka planı verir.`, [1], 1);
  addImg(`${f.tr} Şöhreti 2. seviyede bir oyuncu ikonu verir.`, [2], 2);
  addImg(`${f.tr} Şöhreti 3. seviyede bir pin verir.`, [3], 3);
  add(`Şöhrette toplam 8 kademe var ve her kademede 3 seviye bulunuyor.`, [8, 3]);
  if (f.i < FAME.length - 1) add(`${f.tr} Şöhreti'nden sonraki kademe ${FAME[f.i + 1].tr} Şöhreti.`);
  else add('Starr Gücü, şöhretin en yüksek kademesi.');
  return {
    facts,
    data: {players: [], bestBrawler: null, icon: 'icons/credits.png'},
    angle: `${f.tr} Şöhreti'ni anlat: her seviye için ${f.step} kredi lazım, 1. seviyede kart arka planı, 2. seviyede ikon, 3. seviyede pin kazanılır. Her ödülü (kart, ikon, pin) AYRI bir sahnede, sadece o ödülün gerçeğini (fact_ids) kullanarak anlat; ödül görseli o sahnede otomatik gösterilir. Son sahne: "Peki senin şöhret seviyen kaç?". Sayıyı büyük göster (big_number).`,
    usedKeys: [`fame:${f.i}:${month}`],
  };
}

// Kayitlar (Records): kayit seviyeleri ve savas kartlari. Esikler: Brawl Stars Wiki + Supercell notlari (8 ve 9. seviye kullanici bildirdi: 75 bin ve 95 bin).
const FRAME_COUNT = {};
const RECORD_LEVELS = {1: 50, 2: 300, 3: 1000, 4: 2000, 5: 7000, 6: 20000, 7: 45000, 8: 75000, 9: 95000, 10: 120000};

export async function collectRecordLevels() {
  const month = new Date().toISOString().slice(0, 7);
  const used = usedSet();
  const pool = Object.keys(RECORD_LEVELS).map(Number).filter((l) => !used.has(`records:${l}:${month}`));
  if (!pool.length) throw new Error('Bu ay tum kayit seviyeleri anlatildi');
  const lvl = pool[Math.floor(Math.random() * pool.length)];
  const pts = RECORD_LEVELS[lvl];
  const facts = [];
  const add = adder(facts);
  add('Kayıtlar, karakterlerle belirli hedefleri tamamladıkça kayıt puanı kazandığın bir sistem.', []);
  add(`Kayıt seviyesi ${lvl}'e ulaşmak için ${formatTR(pts)} kayıt puanı gerekiyor.`, [lvl, pts]);
  const img = `seq:icons/records/level_${lvl}:${FRAME_COUNT[lvl] ?? 50}`;
  add(`Kayıt seviyesi ${lvl}'e ulaşınca özel bir kayıt savaş kartı kazanırsın.`, [lvl]);
  facts[facts.length - 1].image = img;
  add('Her karakter için 5 kayıt hedefi var: 20, 50, 100, 200 ve 300 galibiyet.', [5, 20, 50, 100, 200, 300]);
  add('Bu 5 hedef toplamda her karakter için 920 kayıt puanı veriyor.', [5, 920]);
  if (lvl === 10) add('Kayıt seviyesi 10, oyundaki en yüksek açılabilir kayıt seviyesi.', [10]);
  return {
    facts,
    data: {players: [], bestBrawler: null},
    angle: `Kayıt seviyesi ${lvl}'i anlat: kaç kayıt puanı gerekiyor, hangi kartı kazanıyorsun (kart ayrı bir sahnede, o gerçeğin fact_ids'i ile anlatılsın; kart hareketli görünür). Karakter başına 5 hedef ve 920 puan bilgisini de ekle. Son sahne: "Peki senin kayıt seviyen kaç?".`,
    usedKeys: [`records:${lvl}:${month}`],
  };
}

// Karakter tanitimi: sinif/nadirlik + gadget, yildiz gucu, hypercharge (Brawlify aciklamalari + resmi API adlari)
const CLASS_TR = {'Damage Dealer': 'Hasar Verici', Tank: 'Tank', Support: 'Destek', Controller: 'Kontrolcü', Assassin: 'Suikastçı', Marksman: 'Nişancı', Artillery: 'Topçu'};
const RARITY_TR = {Common: 'Başlangıç', 'Trophy Road': 'Başlangıç', Starting: 'Başlangıç', Chromatic: 'Kromatik', 'Ultra Legendary': 'Ultra Efsanevi', Rare: 'Nadir', 'Super Rare': 'Süper Nadir', Epic: 'Destansı', Mythic: 'Mitik', Legendary: 'Efsanevi'};
const CDN = 'https://cdn.brawlify.com';
const strip = (t) => String(t ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
async function grabImage(urls, dest) {
  const {mkdir, writeFile} = await import('node:fs/promises');
  await mkdir('public/img', {recursive: true});
  for (const u of urls.filter(Boolean)) {
    try {
      const r = await fetch(u);
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 400 || !buf.subarray(0, 4).equals(PNG_SIG)) continue;
      await writeFile(`public/${dest}`, buf);
      return dest;
    } catch {}
  }
  return null;
}
export async function collectBrawlerIntro() {
  const brawlers = (await brawlGet('/brawlers')).items ?? [];
  const used = usedSet();
  const hasClip = (b) => existsSync('public/clips') && readdirSync('public/clips').some((d) => d.startsWith(`${titleCase(b.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-`));
  const pool = brawlers.filter((b) => !used.has(`intro:${b.id}`)).sort(() => Math.random() - 0.5).sort((x, y) => Number(hasClip(y)) - Number(hasClip(x)));
  let meta = [];
  try {
    const r = await fetch('https://api.brawlapi.com/v1/brawlers');
    meta = r.ok ? (await r.json()).list ?? [] : [];
  } catch (e) { console.log('Brawlify verisi alinamadi:', e.message); }
  for (const b of pool.slice(0, 8)) {
    try {
      const bn = titleCase(b.name);
      const m = meta.find((x) => x.id === b.id) ?? {};
      console.log(`${bn}: Brawlify alanlari:`, Object.keys(m).join(','));
      const cls = CLASS_TR[m.class?.name], rar = RARITY_TR[m.rarity?.name];
      const facts = [];
      const add = adder(facts);
      if (cls && rar) add(`${bn}, ${rar} nadirlikte bir ${cls} karakteri.`);
      else if (cls) add(`${bn}, bir ${cls} karakteri.`);
      const abilities = [
        ['gadget', 'aksesuar (gadget)', (b.gadgets ?? []), m.gadgets ?? [], 'gadgets', 2],
        ['star', 'yıldız gücü', (b.starPowers ?? []), m.starPowers ?? [], 'star-powers', 2],
        ['hyper', 'hiper şarj (hypercharge)', (b.hyperCharges ?? []), m.hyperCharges ?? m.hypercharges ?? [], 'hypercharges', 1],
      ];
      for (const [key, label, official, extra, folder, max] of abilities) {
        for (const a of official.slice(0, max)) {
          const e = extra.find((x) => x.id === a.id) ?? extra.find((x) => String(x.name).toLowerCase() === String(a.name).toLowerCase()) ?? {};
          const desc = strip(e.description).slice(0, 300);
          if (!desc) continue; // aciklamasi olmayan yetenek anlatilamaz
          const name = titleCase(a.name);
          const f = {
            id: `f${facts.length + 1}`,
            text: `${bn} karakterinin ${label}: ${name}. İngilizce açıklaması: "${desc}". KURAL: Bu yeteneği Türkçe oyun terimleriyle (aksesuar, yıldız gücü, hiper şarj) ve yetenek adını doğal Türkçeye çevirerek anlat; ne işe yaradığını açıkça söyle. Açıklamadaki 'x' ve sayısal değerleri söyleme.`,
            numbers: [],
            caption: key === 'gadget' ? 'AKSESUAR' : key === 'star' ? 'YILDIZ GÜCÜ' : 'HİPER ŞARJ',
          };
          const img = await grabImage([e.imageUrl, `${CDN}/${folder}/borderless/${a.id}.png`, `${CDN}/${folder}/${a.id}.png`], `img/ab-${a.id}.png`);
          if (img) f.image = img;
          // Kullanicinin oyun ici klibi varsa ikonun yerine klip oynatilir (ikon kosede rozet)
          const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          const clipDir = `clips/${slug(bn)}-${slug(a.name)}`;
          if (existsSync(`public/${clipDir}`)) {
            const n = readdirSync(`public/${clipDir}`).filter((x) => x.endsWith('.jpg')).length;
            if (n > 10) { f.icon = img ?? undefined; f.image = `seq:${clipDir}:${n}`; console.log(`Klip bulundu: ${clipDir} (${n} kare)`); }
          }
          facts.push(f);
        }
      }
      if (facts.length < 4) { console.log(`${bn}: yetenek verisi yetersiz (${facts.length})`); continue; }
      return {
        facts,
        data: {players: [], bestBrawler: {name: bn, trophies: 0, id: b.id}},
        titleNames: [bn],
        angle: `${bn} karakter tanıtımı. Karakterin aksesuarlarını (gadget), yıldız güçlerini ve varsa hiper şarjını tanıt. Her yetenek için ayrı sahne: yeteneğin adı (Türkçeleştirilmiş) ve NE İŞE YARADIĞI, izleyiciye hitap eden canlı bir dille ("... ile düşmanları şaşırtırsın", "... ile takımını gizlersin" gibi nasıl kullanılacağını göster). Sadece isim söylemek YASAK. 'Gadget' yerine 'aksesuar' de. Sayı kullanma, sıralama/kupa/oyuncu bilgisi verme. Sonlara doğru bir sahnede yetenekleri bir cümlede birleştirerek kombo gibi özetle ("... ile ..., ... ile ..."). Son sahne izleyiciye soru: "Sen hangi aksesuarı kullanıyorsun?" ya da "Sen hangi yıldız gücünü seçiyorsun?".`,
        usedKeys: [`intro:${b.id}`],
      };
    } catch (e) {
      console.log(`Karakter ${b.name} atlandi:`, e.message);
    }
  }
  throw new Error('Tanitim icin uygun karakter bulunamadi');
}

// Hesap inceleme serisi: izleyicinin hesabi resmi API'den okunur, puanlar kanal sahibinin verdigi puanlardir.
// data/hesap-inceleme.json: {key, tag, scores:[{label, score}], overall, comment?}
export async function collectAccountReview() {
  const o = JSON.parse(readFileSync('data/hesap-inceleme.json', 'utf-8'));
  const key = `acc:${String(o.tag).toUpperCase()}:${o.key}`;
  if (usedSet().has(key)) throw new Error('Bu hesap incelemesi zaten yayinlandi');
  const tag = String(o.tag).startsWith('#') ? o.tag : `#${o.tag}`;
  const [p, all] = await Promise.all([brawlGet(`/players/${encodeURIComponent(tag)}`), brawlGet('/brawlers')]);
  const total = (all.items ?? []).length;
  const pn = nm(p.name);
  const mine = p.brawlers ?? [];
  const best = [...mine].sort((a, b) => b.trophies - a.trophies)[0];
  const maxed = mine.filter((b) => b.power === 11).length;
  const facts = [];
  const add = adder(facts);
  add(`${pn} oyuncusu şu anda ${formatTR(p.trophies)} kupada.`, [p.trophies]);
  add(`${pn} oyuncusunun ulaştığı en yüksek kupa ${formatTR(p.highestTrophies)}.`, [p.highestTrophies]);
  if (total) add(`${pn} oyundaki ${total} savaşçıdan ${mine.length} tanesini açmış.`, [total, mine.length]);
  if (maxed) add(`${pn} oyuncusunun ${maxed} savaşçısı en yüksek güç seviyesinde.`, [maxed]);
  if (best) add(`${pn} oyuncusunun en güçlü savaşçısı ${titleCase(best.name)}, ${formatTR(best.trophies)} kupada.`, [best.trophies]);
  if (p['3vs3Victories']) add(`${pn} oyuncusunun 3'e 3 galibiyeti ${formatTR(p['3vs3Victories'])}.`, [3, p['3vs3Victories']]);
  for (const s of o.scores ?? []) add(`Kanal sahibinin ${s.label} puanı 10 üzerinden ${s.score}.`, [s.score, 10]);
  if (o.overall != null) add(`Kanal sahibinin genel puanı 10 üzerinden ${o.overall}.`, [o.overall, 10]);
  // Ekstra bilgiler (sohret, kayit puani vb.): {text (ad yer tutucusu {ad}), numbers}
  for (const e of o.extras ?? []) add(String(e.text).replaceAll('{ad}', pn), e.numbers ?? []);
  if (o.comment) add(`Kanal sahibinin yorumu: ${o.comment}`, []);
  // Ekran goruntuleri: {file, focus:[x,y,w,h] (0-1), ar (genislik/yukseklik), text, numbers, caption}
  for (const sh of o.shots ?? []) {
    if (!existsSync(`public/${sh.file}`)) { console.log('Ekran goruntusu yok:', sh.file); continue; }
    const [x, y, w, h] = sh.focus ?? [0, 0, 1, 1];
    facts.push({id: `f${facts.length + 1}`, text: String(sh.text).replaceAll('{ad}', pn), numbers: sh.numbers ?? [], image: `shot:${sh.file}|${x}|${y}|${w}|${h}|${sh.ar ?? 0.46}`, ...(sh.caption ? {caption: sh.caption} : {})});
  }
  return {
    facts,
    data: {players: [{rank: 0, name: pn, trophies: p.trophies, iconId: p.icon?.id}], bestBrawler: best ? {name: titleCase(best.name), trophies: best.trophies, id: best.id} : null},
    angle: `HESAP İNCELEME serisi: izleyicinin hesabını puanlıyorsun. Girişte oyuncunun adını söyle ve "hesabını inceliyoruz" de. Sonra kupa yolu, aşamalı, savaşçı sayısı, prestij, şöhret ve kayıt puanı gibi öne çıkan bilgileri (en az 4 farklı bilgi), sonra kanal sahibinin puanlarını anlat; puanlar kanal sahibinindir, "puanım" diye anlat. Ekran görüntüsü olan bilgiler için o bilginin geçtiği sahneyi kullan (görsel otomatik yakınlaşır). Hesabı küçümseme, yapıcı ve eğlenceli ol. Başlık: "<oyuncu adı> hesap incelemesi! Senin hesabın kaç puan?" tarzı. Son sahnede soru sorma, kapanış ayrı eklenecek.`,
    endCta: 'Sıradaki incelemede sen olmak istersen: videoyu beğen, abone ol ve yoruma ID ni yaz!',
    titleNames: [pn],
    usedKeys: [key],
  };
}
