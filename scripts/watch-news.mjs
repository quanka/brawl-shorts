// Yeni Brawl Stars haberi var mi bakar. Varsa GITHUB_OUTPUT'a yeni=true yazar (is akisi video taslagi uretir).
import {readFile, writeFile, appendFile} from 'node:fs/promises';
import {collectCandidates, fetchPost} from './lib/news.mjs';

const FILE = 'data/haber-gorulen.json';
const DAY = 86400000;
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const now = Date.now();
let seen = {urls: [], dispatches: []};
try { seen = JSON.parse(await readFile(FILE, 'utf-8')); } catch {}
const fresh = [];

// 1) Resmi Supercell duyurulari (son 2 gun)
try {
  const {links} = await collectCandidates(5);
  for (const u of links) {
    if (seen.urls.includes(u)) continue;
    try {
      const p = await fetchPost(u);
      if (p.date && now - p.date.getTime() <= 2 * DAY) fresh.push({url: u, title: p.title || u, src: 'Supercell'});
      else seen.urls.push(u); // eski: bir daha bakma
    } catch (e) { console.log('Yazi okunamadi:', u, String(e.message).slice(0, 80)); }
  }
} catch (e) { console.log('Resmi duyurular okunamadi:', String(e.message).slice(0, 80)); }

// 2) Haber akisi (etkinlik, bedava odul, yeni karakter vb.; son 18 saat)
const hot = /(free|bedava|ücretsiz|new brawler|yeni sava|update|güncelleme|season|sezon|event|etkinlik|brawl talk|leak|sızıntı|skin)/i;
for (const q of ['%22Brawl+Stars%22+free', '%22Brawl+Stars%22+update', 'Brawl+Stars+yeni+etkinlik']) {
  try {
    const res = await fetch(`https://www.bing.com/news/search?q=${q}&format=rss&setlang=en&cc=US&qft=interval%3d%224%22`, {headers: {'User-Agent': UA}, signal: AbortSignal.timeout(20000)});
    const xml = await res.text();
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const t = (m[1].match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
      const l = (m[1].match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? '').trim();
      const d = new Date(m[1].match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? '');
      if (!l || !/brawl/i.test(t) || !hot.test(t) || isNaN(d) || now - d.getTime() > 18 * 3600000) continue;
      if (seen.urls.includes(l) || fresh.some((f) => f.title === t)) continue;
      fresh.push({url: l, title: t, src: 'Haber'});
    }
  } catch (e) { console.log('Haber akisi okunamadi:', String(e.message).slice(0, 80)); }
}

// Gunde en fazla 3 taslak
seen.dispatches = (seen.dispatches ?? []).filter((t) => now - t < DAY);
const room = 3 - seen.dispatches.length;
const go = fresh.length > 0 && room > 0;
for (const f of fresh) seen.urls.push(f.url);
if (go) seen.dispatches.push(now);
seen.urls = seen.urls.slice(-300);
await writeFile(FILE, JSON.stringify(seen, null, 1));
console.log(go ? `YENI HABER (${fresh.length}): ${fresh.map((f) => `[${f.src}] ${f.title}`).join(' | ')}` : fresh.length ? 'Yeni haber var ama gunluk taslak siniri doldu.' : 'Yeni haber yok.');
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `yeni=${go}\nbaslik=${(fresh[0]?.title ?? '').replace(/[\r\n]/g, ' ').slice(0, 120)}\n`);
