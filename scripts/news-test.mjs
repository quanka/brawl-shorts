import {mkdir, writeFile} from 'node:fs/promises';
import {collectCandidates, fetchPost} from './lib/news.mjs';

const {links, diag} = await collectCandidates(5);
console.log(diag.join('\n'));
console.log(`Aday yazi: ${links.length}`);
const posts = [];
for (const u of links.slice(0, 8)) {
  try {
    const p = await fetchPost(u);
    posts.push(p);
    console.log(`- ${p.date?.toISOString().slice(0, 10) ?? 'tarih yok'} | ${p.title || '(baslik yok)'} | ${p.text.length} karakter | ${u}`);
  } catch (e) {
    console.log(`- HATA ${u}: ${e.message}`);
  }
}
posts.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
const best = posts[0];
if (!best) {
  console.error('SONUC: Hic yazi okunamadi.');
  process.exit(1);
}
await mkdir('out', {recursive: true});
await writeFile('out/news.txt', `${best.url}\n\n${best.text}`);
console.log(`\nEn yeni: ${best.title} (${best.date?.toISOString().slice(0, 10)})`);
console.log('--- metnin ilk 1200 karakteri ---\n' + best.text.slice(0, 1200));
console.log('SONUC: Haber kaynagi okunabiliyor.');
