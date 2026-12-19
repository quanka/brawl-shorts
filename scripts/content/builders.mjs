// Saf (internetsiz) gercek-uretici fonksiyonlari: her icerik turu icin API verisinden gercekler cikarir.
import {spokenName, titleCase, formatTR} from '../lib/facts.mjs';

function adder(facts) {
  return (text, numbers) => facts.push({id: `f${facts.length + 1}`, text, numbers});
}

const players3 = (ranking) =>
  (ranking.items ?? []).slice(0, 3).map((p, i) => ({rank: i + 1, name: spokenName(p.name), trophies: p.trophies, iconId: p.icon?.id}));

// Belirli bir karakterde dunya siralamasi
export function buildBrawlerLeaderFacts({brawler, ranking}) {
  const items = ranking.items ?? [];
  if (items.length < 3) throw new Error('Karakter siralamasi yetersiz');
  const b = titleCase(brawler.name);
  const [p1, p2, p3] = players3(ranking);
  const facts = [];
  const add = adder(facts);
  add(`${b} karakterinde dünya sıralamasında 1. sıradaki oyuncu ${p1.name}.`, [1]);
  add(`${p1.name}, ${b} ile ${formatTR(p1.trophies)} kupada.`, [p1.trophies]);
  add(`${b} sıralamasında 2. sıradaki ${p2.name} ${formatTR(p2.trophies)} kupada; 1. ile fark ${formatTR(p1.trophies - p2.trophies)} kupa.`, [2, p2.trophies, p1.trophies - p2.trophies]);
  add(`${b} sıralamasında 3. sıradaki ${p3.name} ${formatTR(p3.trophies)} kupada.`, [3, p3.trophies]);
  add(`${b} karakterinde 1. ile 3. arasındaki fark ${formatTR(p1.trophies - p3.trophies)} kupa.`, [p1.trophies - p3.trophies]);
  const g = brawler.gadgets?.length ?? 0;
  const s = brawler.starPowers?.length ?? 0;
  if (g || s) add(`${b} karakterinin ${g} gadget'ı ve ${s} star power'ı var.`, [g, s]);
  return {
    facts,
    data: {players: players3(ranking), bestBrawler: {name: b, trophies: p1.trophies, id: brawler.id}},
    angle: `${b} karakterinin dünya sıralamasındaki ilk 3 oyuncusu ve aralarındaki kupa farkı. Karakterin adını girişte söyle.`,
  };
}

// Dunya ilk 3 kupa yarisi
export function buildTop3RaceFacts({ranking}) {
  const items = ranking.items ?? [];
  if (items.length < 3) throw new Error('Siralama yetersiz');
  const [a, b, c] = players3(ranking);
  const facts = [];
  const add = adder(facts);
  add(`Küresel sıralamada 1. sıradaki ${a.name} ${formatTR(a.trophies)} kupada.`, [1, a.trophies]);
  add(`2. sıradaki ${b.name} ${formatTR(b.trophies)} kupada; 1. ile fark ${formatTR(a.trophies - b.trophies)} kupa.`, [2, b.trophies, a.trophies - b.trophies]);
  add(`3. sıradaki ${c.name} ${formatTR(c.trophies)} kupada; 2. ile fark ${formatTR(b.trophies - c.trophies)} kupa.`, [3, c.trophies, b.trophies - c.trophies]);
  add(`1. ile 3. arasındaki fark ${formatTR(a.trophies - c.trophies)} kupa.`, [a.trophies - c.trophies]);
  if (a.trophies < 350000) add(`${a.name} için 350 bin kupa hedefine ${formatTR(350000 - a.trophies)} kupa kaldı.`, [350000, 350000 - a.trophies]);
  return {
    facts,
    data: {players: [a, b, c], bestBrawler: null},
    angle: 'Dünya sıralamasında ilk 3 oyuncu arasındaki kupa yarışı ve aradaki farklar.',
  };
}
