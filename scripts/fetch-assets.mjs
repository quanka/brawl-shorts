// timeline.json icindeki karakter/oyuncu kimliklerine gore gorselleri indirir.
// Basarisiz olursa sessizce yer tutucuya duser (video yine uretilir).
import {mkdir, readFile, writeFile} from 'node:fs/promises';

const CDN = 'https://cdn.brawlify.com';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function download(urls, dest) {
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        console.log(`  ${res.status} ${url}`);
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 500 || !buf.subarray(0, 8).equals(PNG)) {
        console.log(`  gecersiz PNG ${url}`);
        continue;
      }
      await writeFile(`public/${dest}`, buf);
      console.log(`  OK ${url} (${buf.length} bayt)`);
      return dest;
    } catch (e) {
      console.log(`  hata ${url}: ${e.message}`);
    }
  }
  return null;
}

const tl = JSON.parse(await readFile('out/timeline.json', 'utf-8'));
await mkdir('public/img', {recursive: true});
const data = tl.data ?? {};
let got = 0;
let want = 0;

if (data.bestBrawler?.id) {
  want++;
  const id = data.bestBrawler.id;
  console.log(`Karakter gorseli: ${data.bestBrawler.name} (${id})`);
  const img = await download([`${CDN}/brawlers/model/${id}.png`, `${CDN}/brawlers/borders/${id}.png`], `img/brawler-${id}.png`);
  if (img) {
    data.bestBrawler.image = img;
    got++;
  }
}
data.brawlerImages = {};
for (const [name, id] of Object.entries(data.brawlerIds ?? {}).slice(0, 6)) {
  if (data.bestBrawler?.id === id && data.bestBrawler.image) {
    data.brawlerImages[name] = data.bestBrawler.image;
    continue;
  }
  want++;
  console.log(`Karakter gorseli: ${name} (${id})`);
  const img = await download([`${CDN}/brawlers/model/${id}.png`, `${CDN}/brawlers/borders/${id}.png`], `img/brawler-${id}.png`);
  if (img) {
    data.brawlerImages[name] = img;
    got++;
  }
}
import {existsSync, copyFileSync} from 'node:fs';
for (const p of data.players ?? []) {
  if (p.badge && p.badgeId) {
    want++;
    console.log(`Kulup rozeti: ${p.name} (${p.badgeId})`);
    let img = await download([`${CDN}/club-badges/regular/${p.badgeId}.png`], `img/club-${p.badgeId}.png`);
    if (!img) {
      // yedek: projedeki hazir rozetlerden biri (rozet numarasina gore sabit secim)
      const n = String((Number(p.badgeId) % 60) + 1).padStart(3, '0');
      const src = `public/icons/clubs/badge-${n}.png`;
      if (existsSync(src)) { copyFileSync(src, `public/img/club-${p.badgeId}.png`); img = `img/club-${p.badgeId}.png`; console.log('  yedek rozet kullanildi'); }
    }
    if (img) { p.image = img; got++; }
    continue;
  }
  if (!p.iconId) continue;
  want++;
  console.log(`Oyuncu ikonu: ${p.name} (${p.iconId})`);
  const img = await download([`${CDN}/profile-icons/regular/${p.iconId}.png`], `img/icon-${p.iconId}.png`);
  if (img) {
    p.image = img;
    got++;
  }
}

await writeFile('out/timeline.json', JSON.stringify(tl, null, 2));
console.log(`\nGorseller: ${got}/${want} indirildi.` + (got < want ? ' (eksikler yer tutucu ile gosterilecek)' : ''));
