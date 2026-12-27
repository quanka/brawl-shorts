// Ham API verisinden "dogrulanmis gercekler" listesi uretir.
// Senaryo SADECE bu listedeki bilgileri kullanabilir.

const SMALL_CAPS = {
  'ᴀ': 'a', 'ʙ': 'b', 'ᴄ': 'c', 'ᴅ': 'd', 'ᴇ': 'e', 'ꜰ': 'f', 'ɢ': 'g', 'ʜ': 'h', 'ɪ': 'i',
  'ᴊ': 'j', 'ᴋ': 'k', 'ʟ': 'l', 'ᴍ': 'm', 'ɴ': 'n', 'ᴏ': 'o', 'ᴘ': 'p', 'ʀ': 'r', 'ꜱ': 's',
  'ᴛ': 't', 'ᴜ': 'u', 'ᴠ': 'v', 'ᴡ': 'w', 'ʏ': 'y', 'ᴢ': 'z',
};

// Oyuncu adini seslendirilebilir hale getirir (emoji, CJK, ozel karakterleri atar).
export function spokenName(raw) {
  let s = [...String(raw)].map((c) => SMALL_CAPS[c] ?? c).join('');
  s = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const raw0 = String(raw);
  // Kiril -> Latin (Rusca/Ukraynaca isimler okunabilsin)
  const CYR = {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'j',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ç',ш:'ş',щ:'ş',ы:'ı',э:'e',ю:'yu',я:'ya',ь:'',ъ:'',і:'i',ї:'yi',є:'ye',ґ:'g'};
  s = [...s.normalize('NFC')].map((c) => (CYR[c.toLowerCase()] !== undefined ? (c === c.toLowerCase() ? CYR[c] : CYR[c.toLowerCase()].toUpperCase()) : c)).join('');
  s = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  s = s.replace(/[^A-Za-z0-9çğıöşüÇĞİÖŞÜ ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (s && /[A-Za-zçğıöşüÇĞİÖŞÜ]/.test(s)) return s;
  // Latin harf yok: isim yazi sistemine gore adlandirilir (seslendirmede okunabilsin)
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(raw0)) return 'Korece İsimli Oyuncu';
  if (/[\u3040-\u30FF]/.test(raw0)) return 'Japonca İsimli Oyuncu';
  if (/[\u4E00-\u9FFF]/.test(raw0)) return 'Çince İsimli Oyuncu';
  if (/[\u0600-\u06FF]/.test(raw0)) return 'Arapça İsimli Oyuncu';
  if (/[\u0E00-\u0E7F]/.test(raw0)) return 'Taylandca İsimli Oyuncu';
  return 'Gizemli Oyuncu';
}

export function titleCase(s) {
  return String(s)
    .toLowerCase()
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export function formatTR(n) {
  return new Intl.NumberFormat('tr-TR').format(n);
}

// ranking: /rankings/global/players ciktisi, profile: /players/{tag} ciktisi, brawlers: /brawlers
export function buildPlayerRecordFacts({ranking, profile, brawlers}) {
  const items = ranking.items ?? [];
  const p1 = items[0];
  const p2 = items[1];
  if (!p1 || !profile) throw new Error('Siralama veya profil verisi eksik');

  const name = spokenName(p1.name);
  const trophies = profile.trophies;
  const highest = profile.highestTrophies;
  const wins = profile['3vs3Victories'];
  const owned = profile.brawlers?.length ?? 0;
  const total = (brawlers.items ?? []).length;
  const goal = 350000;

  const facts = [];
  const add = (text, numbers) => facts.push({id: `f${facts.length + 1}`, text, numbers});

  add(`Küresel sıralamada 1. sıradaki oyuncu ${name}.`, [1]);
  add(`${name} şu an ${formatTR(trophies)} kupada (yaklaşık ${Math.round(trophies / 1000)} bin).`, [trophies]);
  if (highest) add(`${name} oyuncusunun şimdiye kadarki en yüksek kupa sayısı ${formatTR(highest)}.`, [highest]);
  if (p2) {
    const diff = p1.trophies - p2.trophies;
    add(
      `Küresel sıralamada 2. sıradaki ${spokenName(p2.name)} ${formatTR(p2.trophies)} kupada; 1. ile aradaki fark ${formatTR(diff)} kupa.`,
      [2, p2.trophies, diff],
    );
  }
  if (wins) add(`${name} toplam ${formatTR(wins)} adet 3v3 galibiyeti almış.`, [wins]);
  if (trophies < goal) {
    add(`350 bin kupa hedefine ${name} için ${formatTR(goal - trophies)} kupa kaldı.`, [350000, goal - trophies]);
  }
  const best = [...(profile.brawlers ?? [])].sort((a, b) => b.trophies - a.trophies)[0];
  if (best) {
    add(`${name} oyuncusunun en çok kupası olan karakteri ${titleCase(best.name)} (${formatTR(best.trophies)} kupa).`, [best.trophies]);
  }
  return {playerName: name, facts};
}

// Metinde gecmesine izin verilen sayilar
export function allowedNumbers(facts) {
  const set = new Set(['1', '2', '3']);
  for (const f of facts) {
    for (const n of f.numbers ?? []) {
      set.add(String(n));
      if (n >= 1000) {
        set.add(String(Math.floor(n / 1000)));
        set.add(String(Math.round(n / 1000)));
      }
    }
  }
  return set;
}
