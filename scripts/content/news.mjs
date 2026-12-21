// Resmi Supercell duyurularindan HABER icerigi: her bilgi kaynak metinden birebir alintiyla dogrulanir.
import {brawlGet} from '../lib/brawl.mjs';
import {generateJson} from '../lib/gemini.mjs';
import {collectCandidates, fetchPost} from '../lib/news.mjs';
import {htmlToText, decodeEntities} from '../lib/news.mjs';
import {getTrends} from '../lib/trends.mjs';
import {usedSet, hash} from '../lib/used.mjs';
import {titleCase} from '../lib/facts.mjs';

const DAY = 86400000;

export const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
const key = (s) => String(s).toLowerCase().replace(/ı/g, 'i').replace(/İ/g, 'i').replace(/[^a-z0-9çğöşü]/g, '');
const stripBullet = (s) => norm(s).replace(/^[•\-*–—\s]+/, '');

// Alinti, kaynak metindeki bir satirda birebir geciyor mu? Satir indeksini dondurur (yoksa -1).
export function findQuoteLine(lines, quote) {
  const q = stripBullet(quote);
  if (q.length < 8) return -1;
  return lines.findIndex((l) => norm(l).includes(q));
}

export function sectionOf(lines, idx) {
  for (let i = idx; i >= 0 && i > idx - 80; i--) {
    const l = norm(lines[i]).replace(/[^\p{L}\s]/gu, '').trim().toLocaleLowerCase('tr-TR');
    if (l === 'güçlendirmeler') return 'buff';
    if (l === 'zayıflatmalar') return 'nerf';
    if (l === 'değişiklikler') return 'change';
  }
  return null;
}

export function directionOf(quote) {
  const q = quote.toLocaleLowerCase('tr-TR');
  if (/düşürül|azaltıl|indirildi|azaldı|kısaltıl/.test(q)) return 'down';
  if (/artırıl|çıkarıl|yükseltil|arttı|uzatıl/.test(q)) return 'up';
  return null;
}

const digits = (s) => (String(s ?? '').match(/\d[\d.,]*/g) ?? []).map((x) => x.replace(/[.,]/g, ''));

// Gemini ciktisindaki degisiklikleri kaynaga karsi dogrular. Dondurur: {kept, dropped}
export function verifyChanges(raw, lines, brawlerList) {
  const kept = [];
  const dropped = [];
  const used = new Set();
  const byKey = new Map(brawlerList.map((b) => [key(b.name), b]));
  for (const c of raw ?? []) {
    const why = (m) => dropped.push(`${c.brawler}: ${m}`);
    const idx = findQuoteLine(lines, c.quote ?? '');
    if (idx < 0) { why('alinti kaynakta yok'); continue; }
    const quote = stripBullet(c.quote);
    const b = byKey.get(key(c.brawler ?? ''));
    if (!b) { why('savasci listede yok'); continue; }
    if (used.has(b.id)) { why('ayni savasci tekrar'); continue; }
    const from = c.from == null ? null : String(c.from).trim();
    const to = c.to == null ? null : String(c.to).trim();
    const value = c.value == null ? null : String(c.value).trim();
    if ((from && !quote.includes(from)) || (to && !quote.includes(to)) || (value && !quote.includes(value))) {
      why('deger alintida yok'); continue;
    }
    if (!(from && to) && !value) { why('sayisal deger yok'); continue; }
    const direction = directionOf(quote);
    if (!direction) { why('yon belirlenemedi'); continue; }
    used.add(b.id);
    kept.push({
      brawler: titleCase(b.name), brawlerId: b.id, label: norm(c.what ?? '').slice(0, 60),
      from, to, value, direction, section: sectionOf(lines, idx), quote,
    });
  }
  return {kept, dropped};
}

export function buildChangeFacts(kept) {
  const facts = [];
  const add = (text, numbers, extra = {}) => facts.push({id: `f${facts.length + 1}`, text, numbers, ...extra});
  add('Supercell yeni sürüm notlarında dengeleme değişiklikleri duyurdu.', []);
  for (const c of kept) {
    const verb = c.direction === 'up' ? 'artırıldı' : 'azaltıldı';
    const sec = c.section === 'buff' ? ' Resmi notlarda bu değişiklik "Güçlendirmeler" başlığı altında.' : c.section === 'nerf' ? ' Resmi notlarda bu değişiklik "Zayıflatmalar" başlığı altında.' : '';
    const body = c.from && c.to ? `${c.from} değerinden ${c.to} değerine ${verb}` : `${c.value} ${verb}`;
    const nums = [...digits(c.from), ...digits(c.to), ...digits(c.value)].map(Number);
    add(`${c.brawler} için "${c.label}" ${body}.${sec}`, nums, {change: c, source_quote: c.quote});
  }
  return facts;
}

// Eski haber anlatmamak icin: dengeleme notlari en fazla 21, resmi duyuru en fazla 14 gunluk olabilir.
const BALANCE_MAX_DAYS = 21;
const NEWS_MAX_DAYS = 14;

async function recentPosts(titleRe, maxAgeDays) {
  const {links, diag} = await collectCandidates(8);
  console.log(diag.join('\n'));
  const posts = [];
  for (const u of links) {
    try {
      const p = await fetchPost(u);
      if (p.date && titleRe.test(p.title) && (Date.now() - p.date.getTime()) / DAY <= maxAgeDays) posts.push(p);
    } catch (e) {
      console.log('Yazi okunamadi:', u, e.message);
    }
  }
  posts.sort((a, b) => b.date - a.date);
  if (!posts.length) throw new Error('Uygun resmi yazi bulunamadi');
  return posts;
}

async function newestPost(titleRe, maxAgeDays) {
  const p = (await recentPosts(titleRe, maxAgeDays))[0];
  console.log(`Secilen yazi: ${p.title} (${p.date.toISOString().slice(0, 10)})`);
  return p;
}

export const balanceCheck = (script, facts) => {
  const errs = [];
  const cc = script.scenes.filter((s) => s.visual === 'change_card');
  if (cc.length < 2) errs.push('en az 2 change_card sahnesi olmali');
  const seen = new Set();
  for (const s of cc) {
    const f = facts.find((x) => (s.fact_ids ?? []).includes(x.id) && x.change);
    if (!f) errs.push("change_card sahnesi bir degisiklik gerceginin id'sini fact_ids icinde icermeli");
    else if (seen.has(f.change.brawler)) errs.push(`change_card'larda ${f.change.brawler} tekrar ediyor`);
    else seen.add(f.change.brawler);
  }
  return errs;
};

export async function collectBalance(models) {
  const used = usedSet();
  for (const post of await recentPosts(/sürüm notları/i, BALANCE_MAX_DAYS)) {
    try {
      console.log(`Denenen yazi: ${post.title} (${post.date.toISOString().slice(0, 10)})`);
      return await balanceFromPost(post, models, used);
    } catch (e) {
      console.log(`  bu yazidan dengeleme videosu cikmadi: ${e.message}`);
    }
  }
  throw new Error('Yeni (daha once anlatilmamis) dengeleme degisikligi yok');
}

async function balanceFromPost(post, models, used) {
  const lines = post.text.split('\n');
  const start = post.text.search(/DENGELEME DEĞİŞİKLİKLERİ/i);
  const section = post.text.slice(Math.max(0, start), Math.max(0, start) + 15000);
  const brawlers = (await brawlGet('/brawlers')).items ?? [];
  const prompt = `Aşağıda Brawl Stars'ın RESMİ Türkçe sürüm notlarının dengeleme bölümü var.
Metindeki SAYISAL değişikliklerden, oyunculara en ilginç gelecek 12 tanesini seç (hepsi FARKLI savaşçılardan olsun).
Her biri için şu JSON nesnesini üret:
{"brawler": "savaşçı adı (metindeki başlıktaki gibi)", "what": "neyin değiştiği, 2-6 kelime Türkçe", "from": "eski değer (metindeki gibi) ya da null", "to": "yeni değer ya da null", "value": "yalnızca tek değer varsa (örn. %30), yoksa null", "quote": "değişikliğin geçtiği satırı metinden AYNEN kopyala"}
KURALLAR: quote metinde BİREBİR geçmeli. from/to/value quote içinde aynen geçmeli. Metinde olmayan hiçbir şey uydurma.
SADECE şu biçimde yanıt ver: {"changes": [...]}

METİN:
${section}`;
  const res = await generateJson(models, prompt);
  const {kept, dropped} = verifyChanges(res.json.changes, lines, brawlers);
  console.log(`Dogrulanan degisiklik: ${kept.length}, elenen: ${dropped.length}`);
  for (const d of dropped) console.log('  elendi -', d);
  const fresh = kept.filter((c) => !used.has(`bal:${c.brawlerId}:${hash(c.quote)}`));
  console.log(`Daha once anlatilmamis: ${fresh.length}`);
  if (fresh.length < 4) throw new Error('Yeterli yeni dogrulanmis degisiklik yok (en az 4 gerekli)');
  const top = fresh.slice(0, 6);
  const facts = buildChangeFacts(top);
  return {
    facts,
    data: {changes: top, brawlerIds: Object.fromEntries(top.map((c) => [c.brawler, c.brawlerId]))},
    angle: 'Son resmi güncellemedeki dengeleme değişiklikleri. Giriş sahnesi news_banner, ortadaki sahneler change_card (her biri FARKLI savaşçı), son sahne zoom_punch ile yorum çağrısı. Güçlenme/zayıflama ifadesini yalnızca gerçeklerde "Güçlendirmeler/Zayıflatmalar" yazıyorsa kullan.',
    source: {url: post.url, title: post.title},
    check: balanceCheck,
    usedKeys: top.map((c) => `bal:${c.brawlerId}:${hash(c.quote)}`),
  };
}

const MON = {
  ocak: 1, şubat: 2, mart: 3, nisan: 4, mayıs: 5, haziran: 6, temmuz: 7, ağustos: 8, eylül: 9, ekim: 10, kasım: 11, aralık: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

// Metindeki tarihlerden bugune en yakin (gelecek olmayan) olanini dondurur.
export function newestDateIn(text, now = new Date()) {
  const found = [];
  const push = (y, m, d) => {
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (y >= 2024 && m >= 1 && m <= 12 && d >= 1 && d <= 31 && dt.getTime() <= now.getTime() + DAY) found.push(dt);
  };
  const t = text.slice(0, 8000).toLocaleLowerCase('tr-TR');
  for (const m of t.matchAll(/\b(20\d\d)-(\d\d)-(\d\d)\b/g)) push(+m[1], +m[2], +m[3]);
  for (const m of t.matchAll(/\b(\d{1,2})[.\/](\d{1,2})[.\/](20\d\d)\b/g)) push(+m[3], +m[2], +m[1]);
  for (const m of t.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-zçğıöşü]+)\.?,?\s+(20\d\d)\b/g)) if (MON[m[2]]) push(+m[3], MON[m[2]], +m[1]);
  for (const m of t.matchAll(/\b([a-zçğıöşü]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)\b/g)) if (MON[m[1]]) push(+m[3], MON[m[1]], +m[2]);
  return found.sort((a, b) => b - a)[0] ?? null;
}

async function extractNewsFacts(post, models, angle, trendTitles = []) {
  const lines = post.text.split('\n');
  const brawlers = (await brawlGet('/brawlers')).items ?? [];
  const body = post.text.slice(0, 14000);
  const prompt = `Aşağıda Brawl Stars hakkında bir haber/duyuru yazısı var (Türkçe ya da İngilizce olabilir).
Oyuncuların en çok ilgisini çekecek 6-8 somut bilgiyi seç (yeni savaşçı, ücretsiz ödül, etkinlik tarihi, sezon yeniliği, güncelleme gibi). Söylenti/tahmin içeren cümleleri SEÇME; yalnızca yazının kesin olarak bildirdiği bilgileri seç.
Her biri için: {"fact": "tek cümlelik, en fazla 22 kelimelik TÜRKÇE bilgi cümlesi", "quote": "bilginin dayandığı cümleyi/satırı metinden AYNEN kopyala (yazının kendi dilinde)"}
KURALLAR: quote metinde BİREBİR geçmeli. fact içindeki her SAYI quote içinde de geçmeli. Metinde olmayan hiçbir şey ekleme, tahmin yürütme.
Bugünün tarihi ${new Date().toISOString().slice(0, 10)}. Yalnızca son 10 gün içinde olan ya da duyurulan şeyleri seç; geçmişte kalmış olayları (eski turnuvalar, eski güncellemeler) SEÇME.\nÖNEMLİ: SADECE Brawl Stars oyunuyla ilgili bilgileri seç. Yazıda başka oyunlar, filmler veya konular varsa onları tamamen YOK SAY.
SADECE şu biçimde yanıt ver: {"items": [...]}

${trendTitles.length ? `Şu an YouTube Shorts'ta popüler konular (bunlarla ilgili bilgileri ÖNCELİKLE seç): ${trendTitles.join(' / ')}\n` : ''}
BAŞLIK: ${post.title}
METİN:
${body}`;
  const res = await generateJson(models, prompt);
  const facts = [];
  const mentioned = new Map();
  for (const it of res.json.items ?? []) {
    const idx = findQuoteLine(lines, it.quote ?? '');
    const q = stripBullet(it.quote ?? '');
    const fnums = digits(it.fact);
    const qnums = new Set(digits(q));
    if (idx < 0 || !it.fact || fnums.some((n) => !qnums.has(n))) {
      console.log('  elendi -', String(it.fact).slice(0, 70));
      continue;
    }
    for (const b of brawlers) if (new RegExp(`(^|[^\\p{L}])${b.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}]|$)`, 'iu').test(it.fact)) mentioned.set(titleCase(b.name), b.id);
    facts.push({id: `f${facts.length + 1}`, text: norm(it.fact), numbers: fnums.map(Number), source_quote: q});
  }
  console.log(`Dogrulanan bilgi: ${facts.length}`);
  if (facts.length < 3) throw new Error('Yeterli dogrulanmis haber bilgisi yok (en az 3 gerekli)');
  return {
    facts,
    data: {brawlerIds: Object.fromEntries(mentioned)},
    angle: angle ?? `Duyuru: "${post.title}". Giriş sahnesi news_banner olsun. Dikkat çekici, haber sunucusu tadında bir anlatım.`,
    source: {url: post.url, title: post.title},
  };
}

export async function collectNews(models) {
  const used = usedSet();
  const posts = (await recentPosts(/./, NEWS_MAX_DAYS)).filter((p) => !used.has(`news:${p.url}`));
  if (!posts.length) throw new Error('Anlatilmamis yeni resmi duyuru yok');
  const post = posts[0];
  console.log(`Secilen duyuru: ${post.title} (${post.date.toISOString().slice(0, 10)})`);
  const res = await extractNewsFacts(post, models);
  return {...res, usedKeys: [`news:${post.url}`]};
}

const UA_BROWSER = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decodeEntities(m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim()) : '';
}

// Haber akislari (RSS): Bing Haber (son 1 hafta) ve Google Haber. Anahtar gerekmez.
export function parseFeed(xml) {
  const out = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const b = m[1];
    let link = tag(b, 'link');
    const real = link.match(/[?&]url=([^&]+)/);
    if (real && /bing\.com/.test(link)) link = decodeURIComponent(real[1]);
    const date = new Date(tag(b, 'pubDate'));
    out.push({title: tag(b, 'title'), link, date: isNaN(date) ? null : date, source: tag(b, 'source') || tag(b, 'News:Source')});
  }
  return out;
}

async function feedItems(now, maxDays, extra = [], trendRe = null) {
  const feeds = [
    ...['%22Brawl+Stars%22', 'Brawl+Stars+g%C3%BCncelleme', 'Brawl+Stars+yeni+sava%C5%9F%C3%A7%C4%B1', 'Brawl+Stars+hediye', 'Brawl+Stars+sezon']
      .map((q) => `https://www.bing.com/news/search?q=${q}&format=rss&setlang=tr&cc=TR&qft=interval%3d%229%22`),
    ...['%22Brawl+Stars%22+update', 'Brawl+Stars+new+brawler', 'Brawl+Stars+esports', 'Brawl+Stars+season']
      .map((q) => `https://www.bing.com/news/search?q=${q}&format=rss&setlang=en&cc=US&qft=interval%3d%229%22`),
  ];
  const enc = (q) => encodeURIComponent(q).replace(/%20/g, '+');
  for (const q of extra) {
    feeds.unshift(`https://www.bing.com/news/search?q=${enc(q)}&format=rss&setlang=tr&cc=TR&qft=interval%3d%229%22`);
  }
  const all = [];
  for (const url of feeds) {
    try {
      const res = await fetch(url, {headers: {'User-Agent': UA_BROWSER, Accept: 'application/rss+xml,text/xml,*/*'}, signal: AbortSignal.timeout(20000)});
      const xml = await res.text();
      const items = parseFeed(xml);
      console.log(`Haber akisi ${new URL(url).hostname}: HTTP ${res.status}, ${items.length} haber`);
      all.push(...items);
    } catch (e) {
      console.log(`Haber akisi okunamadi (${new URL(url).hostname}): ${String(e.message).slice(0, 80)}`);
    }
  }
  const seen = new Set();
  return all
    .filter((i) => i.date && (now - i.date) / DAY <= maxDays && /brawl/i.test(i.title) && (!/(guide|rehber|tier list|best gadgets|can you play)/i.test(i.title) || (trendRe && trendRe.test(i.title))) && !/news\.google\.com/.test(i.link))
    .filter((i) => (seen.has(i.title) ? false : seen.add(i.title)))
    .sort((a, b) => b.date - a.date);
}

// Haber gercekten Brawl Stars hakkinda mi? (coklu-konu ozetleri, baska oyun haberleri elenir)
export function isOnTopic(title, text) {
  if (/(digest|roundup|round-up|weekly|this week|haftalık|haftanın|özet|news recap|\bvs\.?\b.*\bvs\b)/i.test(title)) return false;
  if ((title.match(/—|–| \| /g) ?? []).length >= 2) return false;
  const mentions = (text.match(/brawl stars/gi) ?? []).length;
  const density = mentions / Math.max(1, text.length / 1000);
  return mentions >= 6 && density >= 1.2;
}

// Son 1 haftanin haberlerini RSS'ten bul; sayfayi kendimiz okuyup alintilari dogrula.
export async function collectFresh(models) {
  const now = new Date();
  let trends = {titles: [], brawlers: [], topics: []};
  try {
    trends = await getTrends(models);
  } catch (e) {
    console.log('Gundem alinamadi:', String(e.message).slice(0, 100));
  }
  const extra = trends.topics.flatMap((t) => [t.query_tr, t.query_en]).filter(Boolean).map((q) => (/brawl/i.test(q) ? q : `Brawl Stars ${q}`));
  const trendRe = trends.brawlers.length ? new RegExp(trends.brawlers.slice(0, 6).map((b) => b.name).join('|'), 'i') : null;
  let items = await feedItems(now, 8, extra, trendRe);
  const week = items.length;
  // Hafta sessizse pencereyi 15 gune kadar genislet (yine de en yeni olandan baslanir)
  if (week < 3) items = await feedItems(now, 15, extra, trendRe);
  const hot = new RegExp(`${trendRe ? trendRe.source + '|' : ''}brawlid|brawl talk|sezon|season|yeni sava|new brawler`, 'i');
  items.sort((a, b) => Number(hot.test(b.title)) - Number(hot.test(a.title)) || b.date - a.date);
  if (false) items.sort((a, b) => Number(trendRe.test(b.title)) - Number(trendRe.test(a.title)) || b.date - a.date);
  console.log(`Son ${week < 3 ? 15 : 8} gunde ${items.length} haber basligi:`);
  for (const i of items.slice(0, 12)) console.log(`  ${i.date.toISOString().slice(0, 10)} | ${new URL(i.link).hostname} | ${i.title.slice(0, 70)}`);
  let tried = 0;
  for (const it of items) {
    if (tried >= 4) break;
    try {
      const res = await fetch(it.link, {redirect: 'follow', headers: {'User-Agent': UA_BROWSER, 'Accept-Language': 'tr,en;q=0.8'}, signal: AbortSignal.timeout(20000)});
      if (!res.ok) { console.log(`  sayfa ${res.status}: ${new URL(it.link).hostname}`); continue; }
      const text = htmlToText(await res.text());
      const letters = text.match(/\p{L}/gu) ?? [];
      const latin = letters.filter((c) => /[a-zA-ZçğıöşüÇĞİÖŞÜ]/.test(c)).length;
      if (letters.length && latin / letters.length < 0.9) { console.log(`  sayfa TR/EN degil: ${new URL(it.link).hostname}`); continue; }
      const pageDate = newestDateIn(text, now);
      if (!pageDate || (now - pageDate) / DAY > 10) {
        console.log(`  sayfada guncel tarih yok (${pageDate ? pageDate.toISOString().slice(0, 10) : 'tarih yok'}): ${new URL(it.link).hostname}`);
        continue;
      }
      const mentions = (text.match(/brawl stars/gi) ?? []).length;
      if (text.length < 1500 || !isOnTopic(it.title, text)) { console.log(`  sayfa yetersiz/konu disi: ${new URL(it.link).hostname} (${text.length} karakter, ${mentions} Brawl Stars anisi)`); continue; }
      tried++;
      const post = {title: it.title.replace(/\s+-\s+[^-]+$/, ''), text, url: res.url, date: pageDate};
      console.log(`Secilen guncel yazi: ${post.title} (sayfa tarihi ${pageDate.toISOString().slice(0, 10)}) ${post.url}`);
      return await extractNewsFacts(post, models, `GÜNCEL haber: "${post.title}". Giriş sahnesi news_banner olsun. Haber sunucusu tadında, heyecanlı bir anlatım.`, trends.titles.slice(0, 12));
    } catch (e) {
      console.log('  yazi kullanilamadi:', String(e.message).slice(0, 100));
    }
  }
  throw new Error('Son 1 haftada okunabilir ve dogrulanabilir guncel haber bulunamadi');
}

// Su an YouTube Shorts'ta en cok konusulan savasci: resmi siralama verisiyle dogrulanmis video.
export async function collectTrendBrawler(models, buildBrawlerLeaderFacts) {
  const trends = await getTrends(models, {withTopics: false});
  for (const b of trends.brawlers.slice(0, 4)) {
    try {
      const ranking = await brawlGet(`/rankings/global/brawlers/${b.id}?limit=3`);
      if ((ranking.items ?? []).length < 3) continue;
      const brawler = ((await brawlGet('/brawlers')).items ?? []).find((x) => x.id === b.id);
      const res = buildBrawlerLeaderFacts({brawler, ranking});
      res.angle = `${titleCase(b.name)} şu an YouTube Shorts'ta çok konuşuluyor. Giriş: "${titleCase(b.name)} şu sıralar gündemde" gibi merak uyandır, sonra dünya sıralamasının ilk 3 oyuncusunu ve kupa farklarını anlat.`;
      console.log(`Gundem savascisi: ${b.name}`);
      return res;
    } catch (e) {
      console.log(`  ${b.name} atlandi: ${String(e.message).slice(0, 80)}`);
    }
  }
  throw new Error('Gundemde siralamasi alinabilen savasci yok');
}
