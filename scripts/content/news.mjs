// Resmi Supercell duyurularindan HABER icerigi: her bilgi kaynak metinden birebir alintiyla dogrulanir.
import {brawlGet} from '../lib/brawl.mjs';
import {generateJson, searchGrounded} from '../lib/gemini.mjs';
import {collectCandidates, fetchPost} from '../lib/news.mjs';
import {htmlToText, decodeEntities} from '../lib/news.mjs';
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

async function newestPost(titleRe, maxAgeDays) {
  const {links, diag} = await collectCandidates(8);
  console.log(diag.join('\n'));
  const posts = [];
  for (const u of links) {
    try {
      const p = await fetchPost(u);
      if (p.date && titleRe.test(p.title)) posts.push(p);
    } catch (e) {
      console.log('Yazi okunamadi:', u, e.message);
    }
  }
  posts.sort((a, b) => b.date - a.date);
  const p = posts[0];
  if (!p) throw new Error('Uygun resmi yazi bulunamadi');
  const age = (Date.now() - p.date.getTime()) / DAY;
  console.log(`Secilen yazi: ${p.title} (${p.date.toISOString().slice(0, 10)}, ${Math.round(age)} gun once)`);
  if (age > maxAgeDays) throw new Error(`En yeni yazi cok eski (${Math.round(age)} gun)`);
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
  const post = await newestPost(/sürüm notları/i, 75);
  const lines = post.text.split('\n');
  const start = post.text.search(/DENGELEME DEĞİŞİKLİKLERİ/i);
  const section = post.text.slice(Math.max(0, start), Math.max(0, start) + 15000);
  const brawlers = (await brawlGet('/brawlers')).items ?? [];
  const prompt = `Aşağıda Brawl Stars'ın RESMİ Türkçe sürüm notlarının dengeleme bölümü var.
Metindeki SAYISAL değişikliklerden, oyunculara en ilginç gelecek 8 tanesini seç (hepsi FARKLI savaşçılardan olsun).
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
  if (kept.length < 4) throw new Error('Yeterli dogrulanmis degisiklik yok (en az 4 gerekli)');
  const top = kept.slice(0, 6);
  const facts = buildChangeFacts(top);
  return {
    facts,
    data: {changes: top, brawlerIds: Object.fromEntries(top.map((c) => [c.brawler, c.brawlerId]))},
    angle: 'Son resmi güncellemedeki dengeleme değişiklikleri. Giriş sahnesi news_banner, ortadaki sahneler change_card (her biri FARKLI savaşçı), son sahne zoom_punch ile yorum çağrısı. Güçlenme/zayıflama ifadesini yalnızca gerçeklerde "Güçlendirmeler/Zayıflatmalar" yazıyorsa kullan.',
    source: {url: post.url, title: post.title},
    check: balanceCheck,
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

async function extractNewsFacts(post, models, angle) {
  const lines = post.text.split('\n');
  const brawlers = (await brawlGet('/brawlers')).items ?? [];
  const body = post.text.slice(0, 14000);
  const prompt = `Aşağıda Brawl Stars hakkında bir haber/duyuru yazısı var (Türkçe ya da İngilizce olabilir).
Oyuncuların en çok ilgisini çekecek 6-8 somut bilgiyi seç (yeni savaşçı, ücretsiz ödül, etkinlik tarihi, sezon yeniliği, güncelleme gibi). Söylenti/tahmin içeren cümleleri SEÇME; yalnızca yazının kesin olarak bildirdiği bilgileri seç.
Her biri için: {"fact": "tek cümlelik, en fazla 22 kelimelik TÜRKÇE bilgi cümlesi", "quote": "bilginin dayandığı cümleyi/satırı metinden AYNEN kopyala (yazının kendi dilinde)"}
KURALLAR: quote metinde BİREBİR geçmeli. fact içindeki her SAYI quote içinde de geçmeli. Metinde olmayan hiçbir şey ekleme, tahmin yürütme.
SADECE şu biçimde yanıt ver: {"items": [...]}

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
  const post = await newestPost(/./, 40);
  return extractNewsFacts(post, models);
}

// Gemini'nin Google aramasiyla EN GUNCEL haberi bul; sayfayi kendimiz okuyup alintilari dogrula.
export async function collectFresh(models) {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const q = `Today is ${today}. Find the most recent news about the mobile game Brawl Stars published in the last 3 weeks: new brawler, new season, update, free rewards, events, balance changes, Brawl Talk. Prefer official Supercell sources and well-known gaming news sites. Summarize briefly.`;
  const {sources, model} = await searchGrounded(models, q);
  console.log(`Arama (${model}): ${sources.length} kaynak`);
  const cands = [];
  for (const src of sources.slice(0, 10)) {
    try {
      const res = await fetch(src.uri, {
        redirect: 'follow',
        headers: {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36', 'Accept-Language': 'tr,en;q=0.8'},
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) { console.log(`  kaynak ${res.status}: ${src.title.slice(0, 40)}`); continue; }
      const html = await res.text();
      const text = htmlToText(html);
      const date = newestDateIn(text, now);
      const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? src.title).replace(/\s+/g, ' ').trim());
      const age = date ? Math.round((now - date) / DAY) : null;
      console.log(`  kaynak: ${new URL(res.url).hostname} | ${title.slice(0, 60)} | ${date ? date.toISOString().slice(0, 10) : 'tarih yok'} | ${text.length} karakter`);
      if (date && age <= 24 && text.length > 1500) cands.push({title, text, url: res.url, date});
    } catch (e) {
      console.log(`  kaynak okunamadi: ${String(e.message).slice(0, 60)}`);
    }
  }
  cands.sort((a, b) => b.date - a.date);
  if (!cands.length) throw new Error('Son 24 gunde tarihli, okunabilir guncel haber bulunamadi');
  for (const post of cands.slice(0, 3)) {
    try {
      console.log(`Secilen guncel yazi: ${post.title} (${post.date.toISOString().slice(0, 10)}) ${post.url}`);
      return await extractNewsFacts(post, models, `GÜNCEL haber: "${post.title}". Giriş sahnesi news_banner olsun. Haber sunucusu tadında, heyecanlı bir anlatım.`);
    } catch (e) {
      console.log('  bu yazidan haber cikmadi:', e.message);
    }
  }
  throw new Error('Guncel yazilardan dogrulanmis bilgi cikarilamadi');
}
