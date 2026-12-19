// Supercell'in resmi Turkce Brawl Stars duyuru sayfalarini okur.
const SITE = 'https://supercell.com';
const INDEXES = [
  `${SITE}/brawlstars/tr/blog/game-updates/`,
  `${SITE}/brawlstars/tr/blog/release-notes/`,
  `${SITE}/brawlstars/tr/blog/news/`,
];
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const MONTHS = {ocak: 1, şubat: 2, mart: 3, nisan: 4, mayıs: 5, haziran: 6, temmuz: 7, ağustos: 8, eylül: 9, ekim: 10, kasım: 11, aralık: 12};

export async function getHtml(url) {
  const res = await fetch(url, {headers: {'User-Agent': UA, 'Accept-Language': 'tr,en;q=0.8', Accept: 'text/html'}});
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.text();
}

export function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&rsquo;/g, "'").replace(/&lsquo;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)));
}

export function htmlToText(html) {
  let h = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  h = h.replace(/<(br|\/p|\/li|\/h[1-6]|\/div|\/tr|\/ul|\/ol)\b[^>]*>/gi, '\n').replace(/<li\b[^>]*>/gi, '\n- ');
  h = h.replace(/<[^>]+>/g, ' ');
  h = decodeEntities(h);
  return h
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export function listPostLinks(html) {
  const re = /href="((?:https:\/\/supercell\.com)?\/(?:en\/games\/)?brawlstars\/tr\/blog\/(?:game-updates|release-notes|news)\/[^"#?]+?)\/?"/gi;
  const out = [];
  for (const m of html.matchAll(re)) {
    let u = decodeEntities(m[1]);
    if (u.startsWith('/')) u = SITE + u;
    u = u.replace(/\/$/, '') + '/';
    if (/\/(game-updates|release-notes|news)\/$/.test(u)) continue; // dizin sayfasi
    if (!out.includes(u)) out.push(u);
  }
  return out;
}

export function parseTrDate(text) {
  const m = text.match(/(\d{1,2})\s+(Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)\s+(20\d\d)/i);
  if (!m) return null;
  const mon = MONTHS[m[2].toLocaleLowerCase('tr-TR')];
  return new Date(Date.UTC(+m[3], mon - 1, +m[1]));
}

export async function collectCandidates(limitPerIndex = 4) {
  const links = [];
  const diag = [];
  for (const idx of INDEXES) {
    try {
      const html = await getHtml(idx);
      const found = listPostLinks(html);
      diag.push(`${idx} -> ${found.length} baglanti`);
      for (const u of found.slice(0, limitPerIndex)) if (!links.includes(u)) links.push(u);
    } catch (e) {
      diag.push(`${idx} -> HATA ${e.message}`);
    }
  }
  return {links, diag};
}

export async function fetchPost(url) {
  const html = await getHtml(url);
  const text = htmlToText(html);
  const title = decodeEntities((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '').replace(/<[^>]+>/g, '')).trim();
  return {url, title, text, date: parseTrDate(text.slice(0, 1500))};
}
