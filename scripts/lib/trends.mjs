// YouTube Shorts'ta su an konusulan Brawl Stars konularini bul.
import {searchShorts} from './youtube.mjs';
import {generateJson} from './gemini.mjs';
import {brawlGet} from './brawl.mjs';

const k = (s) => String(s).toLowerCase().replace(/ı/g, 'i').replace(/İ/g, 'i');

export async function getTrends(models, {withTopics = true} = {}) {
  const queries = ['brawl stars shorts', 'brawl stars gündem', 'brawl stars olay', 'brawl stars herkes bunu konuşuyor', 'brawl stars youtuber', 'brawl stars yeni güncelleme shorts', 'brawl stars haber shorts', 'brawl stars yeni savaşçı shorts', 'brawl stars brawlidays', 'brawl stars ücretsiz ödül'];
  const titles = [];
  const meta = new Map();
  for (const q of queries) {
    try {
      for (const v of await searchShorts(q)) {
        if (!/brawl/i.test(v.title + ' ' + q)) continue;
        const t = v.title.replace(/#\S+/g, '').replace(/\s+/g, ' ').trim();
        titles.push(t);
        if (!meta.has(t)) meta.set(t, {channel: v.channel, id: v.id});
      }
    } catch (e) {
      console.log(`  trend aramasi basarisiz (${q}): ${String(e.message).slice(0, 80)}`);
    }
  }
  const uniq = [...new Set(titles)].filter((t) => t.length > 8);
  console.log(`YouTube Shorts gundemi: ${uniq.length} baslik`);
  for (const t of uniq.slice(0, 25)) console.log(`   • ${t.slice(0, 90)}`);

  // Hangi savaşçılar konuşuluyor?
  let brawlers = [];
  try {
    const list = (await brawlGet('/brawlers')).items ?? [];
    const newest = new Set([...list].sort((a, b) => b.id - a.id).slice(0, 6).map((b) => b.id));
    const text = k(uniq.join(' | '));
    brawlers = list
      .map((b) => {
        const re = new RegExp(`(^|[^\\p{L}])${k(b.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[^\\p{L}]|$)`, 'gu');
        const count = (text.match(re) ?? []).length;
        return {name: b.name, id: b.id, count, score: count + (count && newest.has(b.id) ? 1.5 : 0)};
      })
      .filter((b) => b.count > 0)
      .sort((a, b) => b.score - a.score);
    console.log('Konusulan savascilar:', brawlers.slice(0, 6).map((b) => `${b.name}(${b.count})`).join(', ') || '-');
  } catch (e) {
    console.log('  savasci eslesmesi yapilamadi:', e.message);
  }

  // Haber aramasi icin konu sorgulari
  let topics = [];
  if (withTopics && uniq.length >= 5) {
    try {
      const res = await generateJson(models, `Aşağıda YouTube Shorts'ta şu an popüler olan Brawl Stars video başlıkları var.
Bunlardan HABER niteliği taşıyan (yeni savaşçı, etkinlik, ücretsiz ödül, güncelleme, sezon, e-spor) en çok konuşulan 4 konuyu bul.
Her konu için haber sitelerinde aranacak kısa bir arama sorgusu yaz (2-5 kelime). JSON: {"topics":[{"topic":"kısa Türkçe konu","query_tr":"...","query_en":"..."}]}
BAŞLIKLAR:
${uniq.slice(0, 40).join('\n')}`);
      topics = (res.json.topics ?? []).slice(0, 4);
      console.log('Gundem konulari:', topics.map((t) => t.topic).join(' | '));
    } catch (e) {
      console.log('  konu cikarimi basarisiz:', String(e.message).slice(0, 100));
    }
  }
  return {titles: uniq, brawlers, topics, meta};
}
