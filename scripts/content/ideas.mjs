// YouTube Shorts'ta konusulan bir GUNDEM konusunu fikir olarak al; videoyu kendimiz yaparız (kopya yok).
import {generateJson} from '../lib/gemini.mjs';
import {brawlGet} from '../lib/brawl.mjs';
import {getTrends} from '../lib/trends.mjs';
import {titleCase} from '../lib/facts.mjs';

const digits = (s) => (String(s ?? '').match(/\d[\d.,]*/g) ?? []).map((x) => x.replace(/[.,]/g, ''));
const clean = (s) => String(s).replace(/\s+/g, ' ').trim();

export async function collectShortsIdea(models) {
  const trends = await getTrends(models, {withTopics: false});
  const titles = trends.titles;
  if (titles.length < 8) throw new Error('Shorts gundemi icin yeterli baslik bulunamadi');
  const set = new Set(titles);
  const res = await generateJson(models, `Aşağıda YouTube Shorts'ta bu hafta dolaşan Brawl Stars videolarının başlıkları var.
Topluluğun şu an konuştuğu EN ilginç TEK bir GÜNDEM konusunu seç (yeni savaşçı, bedava ödül/hediye, oyundan bir olay ya da söylenti, bir oyun içeriği üreticisinin oyunla ilgili hareketi, yeni bir trend). Konu en az 2 FARKLI başlıkta geçmeli.
SEÇME: kişilerin özel hayatı, ağır suçlamalar, küfür, siyaset, kumar, tehlikeli ya da yetişkin içerik, sadece komik meme/animasyon videoları.
4-6 iddia (claim) çıkar. Her claim: 20 kelimeyi geçmeyen Türkçe tek cümle; YALNIZCA kaynak başlıkta yazanı söylesin, başlıkta olmayan hiçbir detay/sayı ekleme. source_title: listedeki başlığı AYNEN kopyala.
Önce kendi içinde şunu da yaz: "topic": 2-6 kelimelik Türkçe konu adı.
SADECE şu JSON: {"topic":"...","claims":[{"claim":"...","source_title":"..."}]}
BAŞLIKLAR:
${titles.slice(0, 70).join('\n')}`);
  const topic = clean(res.json.topic ?? '');
  const claims = [];
  for (const c of res.json.claims ?? []) {
    const src = clean(c.source_title ?? '');
    if (!set.has(src)) { console.log('  elendi (baslik listede yok):', clean(c.claim).slice(0, 60)); continue; }
    const srcNums = new Set(digits(src));
    if (digits(c.claim).some((n) => !srcNums.has(n))) { console.log('  elendi (sayi basliktan degil):', clean(c.claim).slice(0, 60)); continue; }
    claims.push({claim: clean(c.claim), src});
  }
  const distinct = new Set(claims.map((c) => c.src));
  console.log(`Gundem konusu: ${topic} | dogrulanan iddia: ${claims.length}, farkli baslik: ${distinct.size}`);
  if (!topic || claims.length < 3 || distinct.size < 2) throw new Error('Gundem konusu en az 2 farkli basliga dayanmiyor');

  const facts = [{id: 'f1', text: `"${topic}" konusu şu sıralar YouTube Shorts'ta çok konuşuluyor.`, numbers: []}];
  for (const c of claims) facts.push({id: `f${facts.length + 1}`, text: c.claim, numbers: digits(c.claim).map(Number), source_quote: c.src});

  // Konuda gecen savascilar (gorsel icin)
  const list = (await brawlGet('/brawlers')).items ?? [];
  const low = (s) => s.toLowerCase().replace(/ı/g, 'i');
  const text = low(`${topic} ${claims.map((c) => c.claim).join(' ')}`);
  const ids = {};
  for (const b of list) {
    const re = new RegExp(`(^|[^\\p{L}])${low(b.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[^\\p{L}]|$)`, 'u');
    if (re.test(text)) ids[titleCase(b.name)] = b.id;
  }
  const channels = [...new Set([...distinct].map((t) => trends.meta.get(t)?.channel).filter(Boolean))];
  return {
    facts,
    data: {brawlerIds: ids},
    angle: `YouTube Shorts gündemi: "${topic}". Bu KESİNLEŞMİŞ resmi haber değil, topluluğun konuştuğu bir konu: 'Shorts'ta bu konuşuluyor', 'iddiaya göre', 'bazı videolarda' gibi ifadelerle anlat, kesin bilgi gibi sunma. Giriş sahnesi news_banner olsun.`,
    source: {
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(topic + ' brawl stars')}`,
      title: `YouTube Shorts gündemi: ${topic}${channels.length ? ` (konuyu işleyen kanallardan bazıları: ${channels.slice(0, 4).join(', ')})` : ''}`,
    },
  };
}
